// Contatore anonimo di Xplore: Cloudflare Worker con database D1 (binding "DB").
// Fa anche da tramite per il meteo (/xplore/meteo), così MET Norway non vede gli indirizzi dei giocatori.
// Salva solo somme per giorno, città e mezzo. Niente IP, cookie o identificativi nel database.
// Istruzioni per metterlo online: statistiche/README.md
const SITO = 'https://xplore.layertre.it';
const LUOGHI = ['udine', 'lauzacco', 'talmassons', 'lignano', 'cividale', 'gemona', 'grado', 'trieste', 'costiera', 'pordenone', 'gorizia', 'tolmezzo', 'tarvisio', 'palmanova', 'aquileia', 'friuli'];
// metri al secondo oltre i quali un invio è falso (sulla carta del Friuli il tempo va anche x8)
const MAX_MS = { bici: 30, piedi: 10, auto: 60, aereo: 100, elicottero: 80, frecce: 260, babbo: 30, motostrada: 80, motocross: 60, corriera: 40, treno: 80, navicella: 300, corvo: 300, deltaplano: 60, parapendio: 40, paracadute: 90, offshore: 65, vela: 20, motoscafo: 40, acquascooter: 45, remi: 10, battello: 20 };
const MAX_SECONDI = 120;          // il gioco invia circa una volta al minuto
const MAX_AL_MINUTO = 90;         // per indirizzo: basta per una classe dietro lo stesso IP

// Freno agli abusi: conta le richieste per indirizzo, solo in memoria e per un minuto.
let finestra = 0;
const visti = new Map();
function troppe(ip) {
  const ora = Math.floor(Date.now() / 60000);
  if (ora !== finestra) { finestra = ora; visti.clear(); }
  const n = (visti.get(ip) || 0) + 1;
  visti.set(ip, n);
  return n > MAX_AL_MINUTO;
}

const TABELLA = `CREATE TABLE IF NOT EXISTS uso (
  giorno TEXT NOT NULL, luogo TEXT NOT NULL, mezzo TEXT NOT NULL,
  partite INTEGER NOT NULL DEFAULT 0, secondi INTEGER NOT NULL DEFAULT 0, metri INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (giorno, luogo, mezzo))`;

// crea la tabella al primo uso, così non serve eseguire SQL a mano
async function conTabella(db, lavoro) {
  try {
    return await lavoro();
  } catch (e) {
    if (!String(e.message).includes('no such table')) throw e;
    await db.prepare(TABELLA).run();
    return lavoro();
  }
}

const intero = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const risposta = (status, body = null, headers = {}) => new Response(body, { status, headers });

async function evento(request, env) {
  // il controllo dell'origine ferma altri siti, non chi scrive richieste a mano: per quello ci sono i limiti
  if (request.headers.get('Origin') !== SITO) return risposta(403);
  if (troppe(request.headers.get('CF-Connecting-IP') || '')) return risposta(429);
  const testo = await request.text();
  if (testo.length > 200) return risposta(413);
  let d;
  try { d = JSON.parse(testo); } catch { return risposta(400); }
  const { l: luogo, m: mezzo, p: partita, s: secondi, d: metri } = d || {};
  if (!LUOGHI.includes(luogo) || !Object.hasOwn(MAX_MS, mezzo)) return risposta(400);
  if (!intero(partita, 1) || !intero(secondi, MAX_SECONDI)) return risposta(400);
  const tetto = MAX_MS[mezzo] * (luogo === 'friuli' ? 8 : 1) * (secondi + 2);
  if (!intero(metri, tetto)) return risposta(400);
  const giorno = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  await conTabella(env.DB, () => env.DB.prepare(
    `INSERT INTO uso (giorno, luogo, mezzo, partite, secondi, metri) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (giorno, luogo, mezzo) DO UPDATE SET partite = partite + ?4, secondi = secondi + ?5, metri = metri + ?6`,
  ).bind(giorno, luogo, mezzo, partita, secondi, metri).run());
  return risposta(204);
}

async function totali(request, env, ctx) {
  // la risposta resta in cache 5 minuti: la pagina pubblica non consuma letture del database
  const chiave = new Request(new URL('/xplore/totali', request.url));
  const pronta = await caches.default.match(chiave);
  if (pronta) return pronta;
  const [uso, giorni, primo] = await conTabella(env.DB, () => env.DB.batch([
    env.DB.prepare('SELECT luogo, mezzo, SUM(partite) partite, SUM(secondi) secondi, SUM(metri) metri FROM uso GROUP BY luogo, mezzo'),
    env.DB.prepare("SELECT giorno, SUM(partite) partite, SUM(secondi) secondi FROM uso WHERE giorno >= date('now', '-29 days') GROUP BY giorno ORDER BY giorno"),
    env.DB.prepare('SELECT MIN(giorno) dal FROM uso'),
  ]));
  const r = risposta(200, JSON.stringify({ dal: primo.results[0]?.dal || null, uso: uso.results, giorni: giorni.results }), {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=300',
    'Access-Control-Allow-Origin': SITO,
  });
  ctx.waitUntil(caches.default.put(chiave, r.clone()));
  return r;
}

// Meteo: solo per le città del gioco (mai coordinate scelte da fuori), con risposta in cache
const CITTA = {
  udine: [46.0631, 13.2355], lauzacco: [45.9778, 13.2813], talmassons: [45.9294, 13.116], costiera: [45.703, 13.7125], cividale: [46.0934, 13.4309], gemona: [46.277, 13.139],
  lignano: [45.68, 13.135], grado: [45.6785, 13.395], trieste: [45.6505, 13.7685], pordenone: [45.956, 12.6605], gorizia: [45.944, 13.623],
  tolmezzo: [46.4, 13.019], tarvisio: [46.505, 13.582], palmanova: [45.9054, 13.31], aquileia: [45.7697, 13.369],
};

async function meteo(request, ctx) {
  const url = new URL(request.url), citta = url.searchParams.get('l');
  if (!Object.hasOwn(CITTA, citta)) return risposta(400);
  const chiave = new Request(new URL(`/xplore/meteo?l=${citta}`, request.url));
  const pronta = await caches.default.match(chiave);
  if (pronta) return pronta;
  const [lat, lon] = CITTA[citta];
  const met = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat}&lon=${lon}`,
    { headers: { 'User-Agent': `Xplore ${SITO}` } });
  if (!met.ok) return risposta(502, null, { 'Access-Control-Allow-Origin': SITO });
  const json = await met.json();
  const r = risposta(200, JSON.stringify({ properties: { timeseries: json.properties.timeseries.slice(0, 12) } }), {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=1800',
    'Access-Control-Allow-Origin': SITO,
  });
  ctx.waitUntil(caches.default.put(chiave, r.clone()));
  return r;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/xplore/evento' && request.method === 'POST') return await evento(request, env);
      if (pathname === '/xplore/totali' && request.method === 'GET') return await totali(request, env, ctx);
      if (pathname === '/xplore/meteo' && request.method === 'GET') return await meteo(request, ctx);
      return risposta(404);
    } catch (e) {
      console.error(e.message);
      return risposta(503);
    }
  },
};
