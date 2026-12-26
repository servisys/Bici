// Il Worker di Xplore: controlla chi chiama e passa il resto ai file del gioco.
import { errore, sessione } from './accesso.js';
import { ROTTE } from './rotte.js';

const PROTETTI = ['/api/', '/auth/', '/riservato/'];
const PAGINE = { '/': '/index.html', '/accesso/': '/accesso/index.html', '/account/': '/account/index.html' };
const MAX_AL_MINUTO = 120; // chiamate di accesso per indirizzo: basta per una classe dietro lo stesso IP

// Freno: solo in memoria, per un minuto (come nel contatore delle statistiche).
let finestra = 0;
const visti = new Map();
function troppe(ip) {
  const ora = Math.floor(Date.now() / 60000);
  if (ora !== finestra) { finestra = ora; visti.clear(); }
  const n = (visti.get(ip) || 0) + 1;
  visti.set(ip, n);
  return n > MAX_AL_MINUTO;
}

const trova = (metodo, percorso) => ROTTE.find(r => r.metodo === metodo
  && (r.percorso.endsWith('*') ? percorso.startsWith(r.percorso.slice(0, -1)) : r.percorso === percorso));

async function chiamata(request, env, url) {
  // ogni chiamata che scrive deve venire dalle nostre pagine, con o senza sessione
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== env.ORIGINE) return errore(403, 'origine');
  if (url.pathname.startsWith('/auth/') && troppe(request.headers.get('CF-Connecting-IP') || '')) return errore(429, 'troppe_richieste');
  const rotta = trova(request.method, url.pathname);
  const chi = rotta?.aperta ? null : await sessione(request, env);
  if (!rotta?.aperta && !chi) return errore(401, 'non_entrato');
  if (!rotta) return errore(404, 'non_trovato');
  const risposta = await rotta.fa({ request, env, url, chi });
  if (chi?.rinnovo) risposta.headers.append('Set-Cookie', chi.rinnovo);
  return risposta;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (PROTETTI.some(p => url.pathname.startsWith(p))) {
      let r;
      try { r = await chiamata(request, env, url); } catch (e) { console.error(e.message); r = errore(503, 'errore'); }
      r.headers.set('Cache-Control', 'private, no-store');
      return r;
    }
    const pagina = PAGINE[url.pathname];
    const r = await env.ASSETS.fetch(pagina ? new Request(new URL(pagina + url.search, url), request) : request);
    if (url.pathname === '/') return r;
    const copia = new Response(r.body, r);
    copia.headers.set('Cache-Control', 'no-store');
    copia.headers.set('X-Robots-Tag', 'noindex');
    copia.headers.set('Referrer-Policy', 'no-referrer');
    copia.headers.set('X-Frame-Options', 'DENY');
    return copia;
  },
};
