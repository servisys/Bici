// Modalità gioco: missioni, soldi e garage. Solo per gli account abilitati, e i conti li fa il
// server: il browser dice che cosa è successo, mai quanto vale. Missioni e prezzi non stanno nel
// repo pubblico: il server li legge dallo spazio riservato (gioco-dati.json).
import { errore, json } from './accesso.js';

const MAX_AL_MINUTO = 60;            // chiamate di gioco per utente
const PAUSA_MULTA = 20000;           // ms fra due multe
const PAUSA_INCASSO = 4000;          // ms fra due mazzette raccolte da terra
let finestra = 0;
const visti = new Map();
function troppe(utente) {
  const ora = Math.floor(Date.now() / 60000);
  if (ora !== finestra) { finestra = ora; visti.clear(); }
  const n = (visti.get(utente) || 0) + 1;
  visti.set(utente, n);
  return n > MAX_AL_MINUTO;
}

// Abilitato: il nostro identificativo utente sta nella tabella "abilitati", che si riempie a mano
// sul database (server/README.md). L'identità è quella della sessione: il browser non la sceglie.
export async function abilitato(env, chi) {
  return !!await env.DB.prepare('SELECT 1 FROM abilitati WHERE utente = ?1').bind(chi.utente).first();
}

// il personaggio: quante scelte ha ogni voce della scheda (gioco-personaggio.js, fuori dal repo)
const SCHEDA = { figura: 8, statura: 3, fisico: 3 };
const NOME = /^\p{L}[\p{L} '’-]{1,15}$/u;

// la carriera: la reputazione sono i lavori finiti; certe cose si comprano solo da un certo livello
const LIVELLI = [0, 2, 5, 9];
const livello = fatte => LIVELLI.filter(n => Object.values(fatte).reduce((a, b) => a + b, 0) >= n).length;
const AFFARI = { casa: { prezzo: 1500, livello: 2 }, osteria: { prezzo: 3000, livello: 3 } };
const RESA_ORA = 40, ORE_MASSIME = 24;          // quanto rende l'osteria, e per quanto si accumula
const PAUSA_RAPINA = 180000;
const cassa = s => s.osteria ? Math.floor(Math.min(ORE_MASSIME, (Date.now() - s.osteria) / 3600000) * RESA_ORA) : 0;

const leggiDati = env => env.RISERVATI.get('gioco-dati.json', 'json');

async function stato(env, utente) {
  await env.DB.prepare('INSERT OR IGNORE INTO gioco (utente) VALUES (?1)').bind(utente).run();
  return env.DB.prepare('SELECT * FROM gioco WHERE utente = ?1').bind(utente).first();
}
const pubblico = (s, dati) => ({
  soldi: s.soldi,
  garage: [...new Set([...Object.keys(dati.mezzi).filter(m => dati.mezzi[m] === 0), ...JSON.parse(s.garage)])],
  fatte: JSON.parse(s.fatte),
  personaggio: s.personaggio ? JSON.parse(s.personaggio) : null,
  livello: livello(JSON.parse(s.fatte)),
  casa: !!s.casa,
  osteria: !!s.osteria,
  cassa: cassa(s),
});

// controlli comuni: abilitato, dati presenti, freno, corpo piccolo
const gioco = fa => async ({ request, env, chi }) => {
  if (!await abilitato(env, chi)) return errore(403, 'non_abilitato');
  if (troppe(chi.utente)) return errore(429, 'troppe_richieste');
  const dati = await leggiDati(env);
  if (!dati) return errore(503, 'gioco_non_caricato');
  let corpo = {};
  if (request.method === 'POST') {
    const testo = await request.text();
    if (testo.length > 1000) return errore(413, 'troppo_grande');
    try { corpo = JSON.parse(testo || '{}') || {}; } catch { return errore(400, 'richiesta'); }
  }
  return fa({ env, chi, dati, corpo, utente: chi.utente });
};

export const leggi = gioco(async ({ env, dati, utente }) => {
  const s = await stato(env, utente);
  // i percorsi si conoscono solo quando si accetta la missione
  const missioni = dati.missioni.map(({ percorsi, minimo, ...m }) => m);
  return json(200, { ...pubblico(s, dati), mezzi: dati.mezzi, multa: dati.multa, missioni, veicoli: dati.veicoli || [] });
});

export const avvia = gioco(async ({ env, dati, corpo, utente }) => {
  const m = dati.missioni.find(m => m.id === corpo.missione);
  if (!m) return errore(404, 'missione');
  const s = await stato(env, utente);
  // i capitoli della storia vanno in ordine
  const fatte = JSON.parse(s.fatte);
  if (m.richiede?.some(id => !fatte[id])) return errore(409, 'non_ancora');
  const corsa = crypto.randomUUID(), n = crypto.getRandomValues(new Uint32Array(1))[0] % m.percorsi.length;
  // una corsa per volta: quella nuova cancella la vecchia
  await env.DB.prepare('UPDATE gioco SET corsa = ?2, missione = ?3, percorso = ?4, inizio = ?5 WHERE utente = ?1')
    .bind(utente, corsa, m.id, n, Date.now()).run();
  return json(200, { corsa, percorso: m.percorsi[n] });
});

export const fine = gioco(async ({ env, dati, corpo, utente }) => {
  const s = await stato(env, utente);
  if (typeof corpo.corsa !== 'string' || !corpo.corsa || s.corsa !== corpo.corsa) return errore(409, 'corsa');
  const m = dati.missioni.find(m => m.id === s.missione);
  if (!m) return errore(409, 'corsa');
  const durata = (Date.now() - s.inizio) / 1000;
  let paga = 0;
  if (corpo.esito === 'riuscita') {
    const minimo = m.percorsi[s.percorso]?.minimo ?? m.minimo;
    // troppo presto per essere vero, o a tempo scaduto (5 s di margine per la rete)
    if (durata < minimo) return errore(422, 'troppo_presto');
    if (m.tempo && durata > m.tempo + 5) return errore(422, 'tempo_scaduto');
    paga = m.premio;
  } else if (corpo.esito === 'arrestato') paga = -dati.multa;
  else if (corpo.esito !== 'fallita') return errore(400, 'richiesta');
  const fatte = JSON.parse(s.fatte);
  if (corpo.esito === 'riuscita') fatte[m.id] = (fatte[m.id] || 0) + 1;
  // il confronto sulla corsa fa riscuotere una volta sola
  const r = await env.DB.prepare(
    `UPDATE gioco SET soldi = MAX(0, soldi + ?3), fatte = ?4, corsa = '' WHERE utente = ?1 AND corsa = ?2 RETURNING *`,
  ).bind(utente, corpo.corsa, paga, JSON.stringify(fatte)).first();
  if (!r) return errore(409, 'corsa');
  return json(200, { ...pubblico(r, dati), paga: r.soldi - s.soldi });
});

// arrestato fuori da una missione
export const multa = gioco(async ({ env, dati, utente }) => {
  const s = await stato(env, utente), ora = Date.now();
  const r = await env.DB.prepare('UPDATE gioco SET soldi = MAX(0, soldi - ?2), multa = ?3 WHERE utente = ?1 AND multa <= ?4 RETURNING *')
    .bind(utente, dati.multa, ora, ora - PAUSA_MULTA).first();
  return json(200, { ...pubblico(r || s, dati), paga: r ? r.soldi - s.soldi : 0 });
});

// soldi raccolti da terra: quanti sono lo decide il server, e non più di una volta ogni tanto
export const incasso = gioco(async ({ env, dati, utente }) => {
  const s = await stato(env, utente), ora = Date.now();
  const quanto = 5 + crypto.getRandomValues(new Uint32Array(1))[0] % 26;
  const r = await env.DB.prepare('UPDATE gioco SET soldi = soldi + ?2, incasso = ?3 WHERE utente = ?1 AND incasso <= ?4 RETURNING *')
    .bind(utente, quanto, ora, ora - PAUSA_INCASSO).first();
  return json(200, { ...pubblico(r || s, dati), paga: r ? r.soldi - s.soldi : 0 });
});

// il personaggio creato dal giocatore: si salvano solo il nome e i numeri delle scelte previste
export const personaggio = gioco(async ({ env, dati, corpo, utente }) => {
  const nome = typeof corpo.nome === 'string' ? corpo.nome.trim().replace(/\s+/g, ' ') : '';
  if (!NOME.test(nome)) return errore(400, 'nome');
  const scelto = { nome };
  for (const [voce, quante] of Object.entries(SCHEDA)) {
    if (!Number.isInteger(corpo[voce]) || corpo[voce] < 0 || corpo[voce] >= quante) return errore(400, 'richiesta');
    scelto[voce] = corpo[voce];
  }
  await stato(env, utente);
  const r = await env.DB.prepare('UPDATE gioco SET personaggio = ?2 WHERE utente = ?1 RETURNING *')
    .bind(utente, JSON.stringify(scelto)).first();
  return json(200, pubblico(r, dati));
});

// carrozzeria e vestiti: il prezzo sta qui, e senza soldi non si fa
const SERVIZI = { carrozzeria: 100, vestiti: 60, cartucce: 40, taglio: 5 };
export const servizio = gioco(async ({ env, dati, corpo, utente }) => {
  const prezzo = Object.hasOwn(SERVIZI, corpo.quale) ? SERVIZI[corpo.quale] : null;
  if (prezzo === null) return errore(404, 'servizio');
  await stato(env, utente);
  const r = await env.DB.prepare('UPDATE gioco SET soldi = soldi - ?2 WHERE utente = ?1 AND soldi >= ?2 RETURNING *').bind(utente, prezzo).first();
  if (!r) return errore(422, 'soldi');
  return json(200, pubblico(r, dati));
});

// casa e osteria: una volta sola, con i soldi e il livello che servono
export const affare = gioco(async ({ env, dati, corpo, utente }) => {
  const a = Object.hasOwn(AFFARI, corpo.quale) ? AFFARI[corpo.quale] : null;
  if (!a) return errore(404, 'affare');
  const s = await stato(env, utente);
  if (livello(JSON.parse(s.fatte)) < a.livello) return errore(409, 'livello');
  const colonna = corpo.quale === 'casa' ? 'casa' : 'osteria';
  const r = await env.DB.prepare(`UPDATE gioco SET soldi = soldi - ?2, ${colonna} = ?3 WHERE utente = ?1 AND soldi >= ?2 AND ${colonna} = 0 RETURNING *`)
    .bind(utente, a.prezzo, corpo.quale === 'casa' ? 1 : Date.now()).first();
  if (!r) return errore(422, s[colonna] ? 'gia_tuo' : 'soldi');
  return json(200, pubblico(r, dati));
});

// l'incasso dell'osteria: lo calcola il server dal tempo passato
export const riscuoti = gioco(async ({ env, dati, utente }) => {
  const s = await stato(env, utente), quanto = cassa(s);
  if (!quanto) return json(200, { ...pubblico(s, dati), paga: 0 });
  const r = await env.DB.prepare('UPDATE gioco SET soldi = soldi + ?2, osteria = ?3 WHERE utente = ?1 AND osteria = ?4 RETURNING *')
    .bind(utente, quanto, Date.now(), s.osteria).first();
  return json(200, { ...pubblico(r || s, dati), paga: r ? quanto : 0 });
});

// rapina a una bottega: quanto c'era in cassa lo decide il server, e non a raffica
export const rapina = gioco(async ({ env, dati, utente }) => {
  const s = await stato(env, utente), ora = Date.now();
  const quanto = 80 + crypto.getRandomValues(new Uint32Array(1))[0] % 171;
  const r = await env.DB.prepare('UPDATE gioco SET soldi = soldi + ?2, rapina = ?3 WHERE utente = ?1 AND rapina <= ?4 RETURNING *')
    .bind(utente, quanto, ora, ora - PAUSA_RAPINA).first();
  return json(200, { ...pubblico(r || s, dati), paga: r ? r.soldi - s.soldi : 0 });
});

export const compra = gioco(async ({ env, dati, corpo, utente }) => {
  const mezzo = corpo.mezzo, prezzo = Object.hasOwn(dati.mezzi, mezzo) ? dati.mezzi[mezzo] : null;
  if (prezzo === null) return errore(404, 'mezzo');
  const s = await stato(env, utente);
  if (pubblico(s, dati).garage.includes(mezzo)) return errore(409, 'gia_tuo');
  const r = await env.DB.prepare(
    `UPDATE gioco SET soldi = soldi - ?2, garage = json_insert(garage, '$[#]', ?3)
     WHERE utente = ?1 AND soldi >= ?2 AND NOT EXISTS (SELECT 1 FROM json_each(gioco.garage) WHERE value = ?3) RETURNING *`,
  ).bind(utente, prezzo, mezzo).first();
  if (!r) return errore(422, 'soldi');
  return json(200, pubblico(r, dati));
});
