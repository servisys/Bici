// La schermata di caricamento. Non è un modulo: parte prima di tutto il resto, così si vede
// subito. La percentuale segue l'avanzamento vero (codice e dati scaricati, poi i passi della
// costruzione) e non torna mai indietro. Se qualcosa non si scarica, lo dice e fa riprovare.
(() => {
  const carta = location.pathname.endsWith('friuli.html');
  const luogo = new URLSearchParams(location.search).get('luogo') || 'udine';
  // byte dei dati di ogni posto (solo per la percentuale: se cambiano un po’ non succede niente)
  const PESI = {
    'data/udine.json': 3457621, 'data/friuli.json': 4257904, 'data/costiera.json': 2544411, 'data/lignano.json': 1016529,
    'data/talmassons.json': 975771, 'data/tarvisio.json': 759192, 'data/gorizia.json': 602570, 'data/pordenone.json': 587776,
    'data/gemona.json': 460880, 'data/trieste.json': 411562, 'data/cividale.json': 351454, 'data/grado.json': 319152,
    'data/tolmezzo.json': 292994, 'data/lauzacco.json': 145442,
  };
  const MODULI = carta ? 58 : 92;                 // quanti file di codice ci sono, all’incirca

  // chi arriva da un’altra pagina del gioco (carta ↔ città): si conserva per poter riprovare
  let passaggio = null;
  try { passaggio = JSON.parse(sessionStorage.getItem('passaggio')); } catch { /* niente */ }

  // in preparazione dietro le quinte (js/cornice.js): niente schermata, solo dati e respiro
  let dietro = null;
  try { dietro = window.parent !== window && window.parent.xplore?.nuovo(window) || null; } catch { /* niente */ }

  const velo = document.createElement('div');
  velo.id = 'avvio';
  velo.innerHTML = `<style>
    #avvio { position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
      padding: 24px; text-align: center; background: #bcd9ee; color: #1c1e22; font-family: system-ui, sans-serif; transition: opacity .3s; touch-action: none; }
    #avvio.via { opacity: 0; pointer-events: none; }
    #avvio h2 { font-size: 30px; }
    #avvio .barra { width: min(320px, 80vw); height: 14px; border-radius: 7px; background: #fff; overflow: hidden; position: relative; box-shadow: 0 1px 6px #0003; }
    #avvio .piena { position: absolute; inset: 0; background: #c8102e; transform-origin: left; transform: scaleX(0); transition: transform .4s; }
    /* il riflesso che scorre gira anche mentre il telefono è occupato a costruire la città */
    #avvio .barra::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 35%; background: linear-gradient(90deg, #0000, #ffffffb0, #0000);
      animation: avvio-scorre 1.1s linear infinite; }
    @keyframes avvio-scorre { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
    #avvio b.num { font-size: 26px; font-variant-numeric: tabular-nums; }
    #avvio p { font-size: 15px; min-height: 20px; max-width: 320px; }
    #avvio button { font: 700 16px system-ui, sans-serif; border: 0; border-radius: 10px; padding: 12px 26px; background: #c8102e; color: #fff; }
    #avvio small { font-size: 12px; color: #333; }
  </style>
  <h2></h2>
  <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="piena"></div></div>
  <b class="num">0%</b>
  <p aria-live="polite">Avvio…</p>
  <button type="button" hidden>Riprova</button>
  <small>Xplore · sviluppato da <b>Layer 3</b></small>`;
  if (!dietro) document.body.prepend(velo);
  const $ = s => velo.querySelector(s);
  $('h2').textContent = passaggio?.titolo || 'Xplore';

  let valore = 0, finito = false, rotto = false, fermoDa = Date.now();
  const mostra = (percento, testo) => {
    if (rotto || finito) return;
    if (percento > valore) { valore = Math.min(100, percento); fermoDa = Date.now(); }
    const n = Math.floor(valore);
    $('.num').textContent = `${n}%`;
    $('.barra').setAttribute('aria-valuenow', n);
    $('.piena').style.transform = `scaleX(${n / 100})`;
    if (testo) $('p').textContent = testo;
  };
  $('button').onclick = () => {
    if (passaggio) try { sessionStorage.setItem('passaggio', JSON.stringify({ ...passaggio, t: Date.now() })); } catch { /* niente */ }
    location.reload();
  };
  const errore = dettaglio => {
    if (finito) return;
    dietro?.fallita();
    rotto = true;
    $('p').textContent = `Qualcosa non si è caricato${navigator.onLine === false ? ': manca la connessione' : ''}. Controlla la rete e riprova.`;
    $('p').title = dettaglio || '';
    $('button').hidden = false;
  };

  // scarico e costruzione: 2 → 25 il codice, 25 → 55 i dati
  let codice = 0, dati = 0;
  const scarico = testo => mostra(2 + 23 * codice + 30 * dati, testo);
  const conta = setInterval(() => {
    const js = performance.getEntriesByType('resource').filter(e => /\.js(\?|$)/.test(e.name) && e.name.startsWith(location.origin)).length;
    codice = Math.max(codice, Math.min(1, js / MODULI));
    if (valore < 55) scarico(dati < 1 ? undefined : 'Preparo il gioco…');
    if (!rotto && Date.now() - fermoDa > 25000) {       // non è un errore: si aspetta ancora, ma si può ricominciare
      $('p').textContent = 'Ci sta mettendo più del solito (rete lenta?). Puoi aspettare o riprovare.';
      $('button').hidden = false;
    }
  }, 200);

  // i dati del posto: si cominciano a scaricare subito, insieme al codice, contando i byte
  const scaricati = new Map();
  function prendi(url) {
    if (scaricati.has(url)) return scaricati.get(url);
    const p = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Impossibile caricare ${url} (${res.status})`);
      const peso = PESI[url] || 1e6, testo = carta || url !== 'data/friuli.json';
      if (!res.body?.getReader) { const j = await res.json(); if (testo) dati = 1; return j; }
      const lettore = res.body.getReader(), pezzi = [];
      for (let letti = 0; ;) {
        const { done, value } = await lettore.read();
        if (done) break;
        pezzi.push(value);
        letti += value.length;
        if (testo && valore < 55) {
          dati = Math.max(dati, Math.min(0.99, letti / peso));
          fermoDa = Date.now();
          scarico(`Scarico ${carta ? 'la carta' : 'la mappa'}: ${(letti / 1e6).toFixed(1).replace('.', ',')} MB`);
        }
      }
      const j = await new Response(new Blob(pezzi)).json();
      if (testo) dati = 1;
      return j;
    })();
    scaricati.set(url, p);
    return p;
  }

  // una riga e la percentuale, poi si lascia il tempo di disegnarle
  const passo = (testo, percento) => {
    mostra(percento, testo);
    return new Promise(fatto => { requestAnimationFrame(() => setTimeout(fatto, 0)); setTimeout(fatto, 200); });
  };
  // tutto pronto: si toglie quando la scena è stata disegnata
  const fine = () => {
    if (finito || rotto) return;
    mostra(96, 'Disegno la prima immagine…');
    let tolto = false;
    const via = () => {
      if (tolto) return;
      tolto = true;
      mostra(100);
      finito = true;
      clearInterval(conta);
      velo.classList.add('via');
      setTimeout(() => velo.remove(), 400);
    };
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(via, 0)));
    setTimeout(via, 4000);
  };

  // un file di codice che non arriva, o che si rompe partendo
  addEventListener('error', e => {
    const t = e.target;
    if (t && t.tagName === 'SCRIPT') { if (t.src.startsWith(location.origin)) errore(t.src); }
    else if (e.filename?.startsWith(location.origin)) errore(e.message);
  }, true);

  window.avvio = { dati: prendi, passo, mostra, fine, errore };
  scarico('Scarico il gioco…');
  const nomi = Object.keys(PESI);
  const miei = carta ? 'data/friuli.json' : `data/${luogo}.json`;
  if (nomi.includes(miei)) prendi(miei).catch(() => {});      // l’errore lo mostra chi li usa
})();
