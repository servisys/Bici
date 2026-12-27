// Avvia il Worker in locale con un finto Entra: chiavi generate qui, servite da un piccolo server.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportJWK, generateKeyPair, SignJWT, UnsecuredJWT } from 'jose';

export const RADICE = fileURLToPath(new URL('../../', import.meta.url));
export const PORTA = 8787;
export const ORIGINE = `http://localhost:${PORTA}`;
export const TENANT = '31a9b48d-251d-4814-9ebd-764981ec5218';
export const CLIENT = 'app-di-prova';
export const EMITTENTE = `https://${TENANT}.ciamlogin.com/${TENANT}/v2.0`; // come quello vero
const WRANGLER = join(RADICE, 'node_modules/wrangler/bin/wrangler.js');
const AMBIENTE = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };

export async function fintoEntra() {
  const vera = await generateKeyPair('RS256', { extractable: true });
  const falsa = await generateKeyPair('RS256');
  const chiave = { ...await exportJWK(vera.publicKey), kid: 'k1', alg: 'RS256', use: 'sig' };
  const server = createServer((q, r) => { r.setHeader('Content-Type', 'application/json'); r.setHeader('Access-Control-Allow-Origin', '*'); r.end(JSON.stringify({ keys: [chiave] })); });
  await new Promise(f => server.listen(0, '127.0.0.1', f));
  const gettone = async (dati, { firma = vera.privateKey, scade = '5m', nessunaFirma = false } = {}) => {
    const corpo = { iss: EMITTENTE, aud: CLIENT, tid: TENANT, oid: 'oid-1', email: 'uno@esempio.it', ...dati };
    if (nessunaFirma) return new UnsecuredJWT(corpo).setExpirationTime(scade).encode();
    return new SignJWT(corpo).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt().setExpirationTime(scade).sign(firma);
  };
  return { url: `http://127.0.0.1:${server.address().port}/keys`, gettone, falsa: falsa.privateKey, chiudi: () => server.close() };
}

export async function avviaWorker(entra, { variabili = {}, script, riservati = {} } = {}) {
  execFileSync(process.execPath, [join(RADICE, 'server/build.mjs')]);
  const stato = mkdtempSync(join(tmpdir(), 'xplore-'));
  const w = (...a) => execFileSync(process.execPath, [WRANGLER, ...a], { cwd: RADICE, env: AMBIENTE, stdio: 'pipe' });
  w('d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', stato);
  writeFileSync(join(stato, 'riservato.js'), 'export const segreto = "CONTENUTO-RISERVATO";\n');
  w('kv', 'key', 'put', 'contenuto.js', '--binding', 'RISERVATI', '--local', '--persist-to', stato, '--path', join(stato, 'riservato.js'));
  for (const [nome, testo] of Object.entries(riservati)) {
    writeFileSync(join(stato, nome), testo);
    w('kv', 'key', 'put', nome, '--binding', 'RISERVATI', '--local', '--persist-to', stato, '--path', join(stato, nome));
  }
  const vars = { ORIGINE, TENANT, CLIENT_ID: CLIENT, ISSUER: EMITTENTE, JWKS_URI: entra.url, ...variabili };
  const p = spawn(process.execPath, [WRANGLER, 'dev', ...(script ? [script] : []), '--local', '--port', String(PORTA), '--persist-to', stato,
    ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: RADICE, env: AMBIENTE, detached: true });
  let registro = '';
  p.stdout.on('data', d => registro += d);
  p.stderr.on('data', d => registro += d);
  for (let i = 0; ; i++) {
    try { await fetch(`${ORIGINE}/manifest.webmanifest`); break; }
    catch { if (i > 150) throw new Error(`Il Worker non parte:\n${registro}`); await new Promise(f => setTimeout(f, 200)); }
  }
  return {
    registro: () => registro,
    // un comando sul database locale, come si fa a mano su quello vero
    sql: comando => w('d1', 'execute', 'DB', '--local', '--persist-to', stato, '--command', comando),
    async chiudi() {
      const finito = new Promise(f => p.once('exit', f));
      try { process.kill(-p.pid, 'SIGTERM'); } catch { p.kill(); }
      await finito;
    },
  };
}

// Un browser minimo: tiene i cookie e manda l'Origin delle nostre pagine.
export function visitatore() {
  const cookie = new Map();
  const chiama = async (percorso, { method = 'GET', origine = ORIGINE, body, headers = {} } = {}) => {
    const h = { ...headers };
    if (cookie.size) h.Cookie = [...cookie].map(([k, v]) => `${k}=${v}`).join('; ');
    if (origine && method !== 'GET') h.Origin = origine;
    const r = await fetch(ORIGINE + percorso, { method, headers: h, body, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (/Max-Age=0\b/.test(c)) cookie.delete(k); else cookie.set(k, v);
    }
    return r;
  };
  const entra = async (finto, dati = {}, opzioni) => {
    const { nonce } = await (await chiama('/auth/nonce')).json();
    return chiama('/auth/entra', { method: 'POST', body: JSON.stringify({ id_token: await finto.gettone({ nonce, ...dati }, opzioni) }) });
  };
  return { cookie, chiama, entra };
}
