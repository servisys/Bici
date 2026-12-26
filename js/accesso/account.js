// La pagina dell'account: chiede al server chi sei. Da visitatore non contatta mai Entra.
const $ = id => document.getElementById(id);
const guasto = testo => { $('errore').textContent = testo; $('errore').hidden = false; };

async function mostra() {
  $('fuori').hidden = $('dentro').hidden = true;
  const r = await fetch('/api/io', { cache: 'no-store' });
  $('attesa').hidden = true;
  if (r.status === 401) return void ($('fuori').hidden = false);
  if (!r.ok) return guasto('Il servizio degli account non risponde. Si può giocare lo stesso.');
  const io = await r.json();
  $('chi').textContent = io.email || 'utente registrato';
  $('dentro').hidden = false;
}

async function esci(ancheLayer3) {
  const r = await fetch('/auth/esci', { method: 'POST' });
  if (!r.ok && r.status !== 401) return guasto('Non sono riuscito a uscire. Riprova.');
  if (!ancheLayer3) return mostra();
  const { suggerimento } = r.ok ? await r.json() : {};
  const c = await (await fetch('/auth/config')).json();
  const q = new URLSearchParams({ client_id: c.clientId, post_logout_redirect_uri: `${location.origin}/accesso/` });
  if (suggerimento) q.set('logout_hint', suggerimento);
  location.assign(`${c.authority}/oauth2/v2.0/logout?${q}`);
}

$('esci').onclick = () => esci(false);
$('esci-tutto').onclick = () => esci(true);
// col tasto Indietro il telefono può ripresentare la pagina com'era: si richiede al server
addEventListener('pageshow', e => { if (e.persisted) mostra(); });
mostra().catch(() => guasto('Il servizio degli account non risponde. Si può giocare lo stesso.'));
