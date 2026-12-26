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
  $('errore').hidden = true;
  $('esci').disabled = $('esci-tutto').disabled = true;
  try {
    const r = await fetch('/auth/esci', { method: 'POST', cache: 'no-store' });
    const corpo = await r.json().catch(() => ({}));
    // 401: la sessione non c'era già più
    if (!r.ok && r.status !== 401) throw new Error(`${r.status} ${corpo.errore || ''}`);
    if (ancheLayer3) {
      const c = await (await fetch('/auth/config')).json();
      const q = new URLSearchParams({ client_id: c.clientId, post_logout_redirect_uri: `${location.origin}/accesso/` });
      if (corpo.suggerimento) q.set('logout_hint', corpo.suggerimento);
      return location.assign(`${c.authority}/oauth2/v2.0/logout?${q}`);
    }
    await mostra();
    $('uscito').hidden = false;
  } catch (e) {
    guasto(`Non sono riuscito a uscire. Riprova. (${e.message})`);
  } finally {
    $('esci').disabled = $('esci-tutto').disabled = false;
  }
}

$('esci').onclick = () => esci(false);
$('esci-tutto').onclick = () => esci(true);
// col tasto Indietro il telefono può ripresentare la pagina com'era: si richiede al server
addEventListener('pageshow', e => { if (e.persisted) mostra(); });
mostra().catch(() => guasto('Il servizio degli account non risponde. Si può giocare lo stesso.'));
