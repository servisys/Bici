// L'aggancio della modalità gioco. Qui c'è solo la domanda al server "questo account può?": il gioco
// vero non sta nel repo pubblico e si scarica da /riservato/, solo per chi è abilitato e solo
// quando lo chiede.
export async function modalita(ganci) {
  try {
    const r = await fetch('api/io', { cache: 'no-store' });
    if (!r.ok || !(await r.json()).gioco) return;
  } catch { return; }       // senza server (o senza rete) c'è solo l'esplorazione
  const bottone = Object.assign(document.createElement('button'), { type: 'button', id: 'gioco-btn', textContent: '🎯 Modalità gioco' });
  bottone.style.cssText = 'background:#14181f;color:#ffd34d;font-weight:700;font-size:18px';
  let modulo = null;
  bottone.onclick = async () => {
    bottone.disabled = true;
    try {
      modulo ||= await import('/riservato/gioco.js');
      await modulo.avvia(ganci);
    } catch (e) {
      console.warn(e);
      ganci.avviso('La modalità gioco non si è caricata. Riprova.');
    } finally { bottone.disabled = false; }
  };
  document.getElementById('free').after(bottone);
}
