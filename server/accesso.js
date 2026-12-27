// Accesso con l'account Layer3 (Microsoft Entra External ID) e sessione di Xplore.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { abilitato } from './gioco.js';

const GIORNO = 86400;
const DURATA = 30 * GIORNO;          // la sessione si rinnova usandola
const DURATA_MASSIMA = 180 * GIORNO; // poi si rientra comunque
const DURATA_NONCE = 1800;           // il tempo di registrarsi
const COOKIE = '__Host-xplore';
const COOKIE_NONCE = '__Host-xplore-nonce';

const adesso = () => Math.floor(Date.now() / 1000);
const base64url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const caso = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const impronta = async s => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

export const json = (status, corpo, altre = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...altre } });
export const errore = (status, codice, altre) => json(status, { errore: codice }, altre);

const biscotto = (nome, valore, durata) => `${nome}=${valore}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${durata}`;
function leggiBiscotto(request, nome) {
  for (const pezzo of (request.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = pezzo.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return '';
}

// Le chiavi di Entra restano in memoria; jose le rilegge se compare un kid nuovo.
let chiavi, chiaviDi;
const jwks = url => chiaviDi === url ? chiavi : (chiaviDi = url, chiavi = createRemoteJWKSet(new URL(url)));

// La sessione del richiedente, o null. Rinnova quella vicina alla scadenza.
export async function sessione(request, env) {
  const valore = leggiBiscotto(request, COOKIE);
  if (!valore) return null;
  const chiave = await impronta(valore), ora = adesso();
  const s = await env.DB.prepare(
    `SELECT s.utente, s.tid, s.oid, s.suggerimento, s.creata, s.scade FROM sessioni s
     JOIN utenti u ON u.id = s.utente WHERE s.impronta = ?1 AND s.scade > ?2 AND u.bloccato = 0`,
  ).bind(chiave, ora).first();
  if (!s) return null;
  s.impronta = chiave;
  const nuova = Math.min(ora + DURATA, s.creata + DURATA_MASSIMA);
  if (s.scade - ora < DURATA / 2 && nuova > s.scade) {
    await env.DB.prepare('UPDATE sessioni SET scade = ?2 WHERE impronta = ?1').bind(chiave, nuova).run();
    s.rinnovo = biscotto(COOKIE, valore, nuova - ora);
  }
  return s;
}

export function config({ env }) {
  // l'emittente ha un host diverso dall'indirizzo di accesso: MSAL deve conoscerli entrambi
  const host = [...new Set([env.AUTHORITY, env.ISSUER].map(u => new URL(u).host))];
  return json(200, { clientId: env.CLIENT_ID, authority: env.AUTHORITY, host });
}

export async function nuovoNonce({ env }) {
  const valore = caso(), ora = adesso();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM nonce WHERE scade <= ?1').bind(ora),
    env.DB.prepare('DELETE FROM sessioni WHERE scade <= ?1').bind(ora),
    env.DB.prepare('INSERT INTO nonce (valore, scade) VALUES (?1, ?2)').bind(valore, ora + DURATA_NONCE),
  ]);
  return json(200, { nonce: valore }, { 'Set-Cookie': biscotto(COOKIE_NONCE, valore, DURATA_NONCE) });
}

export async function entra({ request, env }) {
  const testo = await request.text();
  if (testo.length > 10000) return errore(413, 'troppo_grande');
  let gettone;
  try { gettone = JSON.parse(testo).id_token; } catch { return errore(400, 'richiesta'); }
  if (typeof gettone !== 'string') return errore(400, 'richiesta');

  let dati;
  try {
    ({ payload: dati } = await jwtVerify(gettone, jwks(env.JWKS_URI), {
      algorithms: ['RS256'], issuer: env.ISSUER, audience: env.CLIENT_ID,
      requiredClaims: ['exp', 'tid', 'oid', 'nonce'],
    }));
  } catch (e) {
    // chiavi non raggiungibili: non è colpa del gettone
    if (e.code === 'ERR_JWKS_TIMEOUT' || !e.code) { console.error('chiavi:', e.message); return errore(503, 'accesso_non_disponibile'); }
    console.warn('gettone rifiutato:', e.code, e.claim || '');
    return errore(401, 'gettone');
  }
  const { tid, oid, nonce } = dati;
  if (tid !== env.TENANT || typeof oid !== 'string' || !oid) return errore(401, 'gettone');
  // il nonce deve essere quello chiesto da questo browser, e si consuma
  if (nonce !== leggiBiscotto(request, COOKIE_NONCE)) return errore(401, 'nonce');
  const speso = await env.DB.prepare('DELETE FROM nonce WHERE valore = ?1 AND scade > ?2 RETURNING valore').bind(nonce, adesso()).first();
  if (!speso) return errore(401, 'nonce');

  const posta = [dati.email, dati.preferred_username].find(v => typeof v === 'string' && v.includes('@'));
  const email = (posta || '').toLowerCase().slice(0, 320);
  const modo = typeof dati.idp === 'string' ? dati.idp.slice(0, 100) : '';
  const cerca = env.DB.prepare('SELECT utente FROM accessi WHERE tid = ?1 AND oid = ?2').bind(tid, oid);
  let riga = await cerca.first(), nuovo = false;
  if (!riga) {
    // oid nuovo con un'email già nota: non si unisce da soli
    if (email && await env.DB.prepare('SELECT 1 FROM accessi WHERE email = ?1 AND NOT (tid = ?2 AND oid = ?3)').bind(email, tid, oid).first())
      return errore(409, 'email_gia_usata');
    // due ingressi insieme: l'utente in più si toglie nella stessa transazione
    const id = crypto.randomUUID(), ora = adesso();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO utenti (id, creato) VALUES (?1, ?2)').bind(id, ora),
      env.DB.prepare('INSERT OR IGNORE INTO accessi (tid, oid, utente, email, modo, creato) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(tid, oid, id, email, modo, ora),
      env.DB.prepare('DELETE FROM utenti WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM accessi WHERE utente = ?1)').bind(id),
    ]);
    riga = await cerca.first();
    nuovo = riga.utente === id;
  }
  const u = await env.DB.prepare('SELECT bloccato FROM utenti WHERE id = ?1').bind(riga.utente).first();
  if (u.bloccato) return errore(403, 'bloccato');

  const valore = caso(), ora = adesso(), vecchio = leggiBiscotto(request, COOKIE);
  const suggerimento = typeof dati.login_hint === 'string' ? dati.login_hint.slice(0, 2000) : '';
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessioni WHERE impronta = ?1').bind(vecchio ? await impronta(vecchio) : ''),
    env.DB.prepare('INSERT INTO sessioni (impronta, utente, tid, oid, suggerimento, creata, scade) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(await impronta(valore), riga.utente, tid, oid, suggerimento, ora, ora + DURATA),
  ]);
  const r = json(200, { nuovo });
  r.headers.append('Set-Cookie', biscotto(COOKIE, valore, DURATA));
  r.headers.append('Set-Cookie', biscotto(COOKIE_NONCE, '', 0));
  return r;
}

export async function esci({ env, chi }) {
  await env.DB.prepare('DELETE FROM sessioni WHERE impronta = ?1').bind(chi.impronta).run();
  chi.rinnovo = null;
  // il suggerimento serve solo se si vuole uscire anche dall'account Layer3
  return json(200, { suggerimento: chi.suggerimento }, { 'Set-Cookie': biscotto(COOKIE, '', 0) });
}

export async function chiHaEntrato({ env, chi }) {
  const a = await env.DB.prepare('SELECT email, modo, creato FROM accessi WHERE tid = ?1 AND oid = ?2').bind(chi.tid, chi.oid).first();
  return json(200, { email: a?.email || '', modo: a?.modo || '', ...await abilitato(env, chi) && { gioco: true } });
}

export async function riservato({ env, url, chi }) {
  const nome = url.pathname.slice('/riservato/'.length);
  if (!/^[a-z0-9][a-z0-9._-]{0,100}$/.test(nome)) return errore(404, 'non_trovato');
  // i file del gioco solo agli abilitati: per gli altri non ci sono
  if (nome.startsWith('gioco') && !await abilitato(env, chi)) return errore(404, 'non_trovato');
  const corpo = await env.RISERVATI.get(nome, 'arrayBuffer');
  if (corpo === null) return errore(404, 'non_trovato');
  const tipi = { js: 'text/javascript', json: 'application/json', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  return new Response(corpo, { headers: {
    'Content-Type': tipi[nome.split('.').pop()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
  } });
}
