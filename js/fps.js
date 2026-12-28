// Misuratore per il telefono, solo con &fps=1 nel link: fotogrammi al secondo, scatti e che cosa
// stava succedendo, con qualche interruttore per capire che cosa pesa nel punto in cui ci si trova.
// "Copia" mette negli appunti un resoconto da mandare. Non manda niente da solo.

import { LEGGERA } from './leggera.js';
import { creaProva, cronometro, telefono, ultima, copiaTesto } from './fps-auto.js';

const SCATTO = 80;      // un fotogramma più lungo di così è uno scatto che si sente

export function creaFps({ renderer, sun, scene, fluido, stato }) {
  const query = new URLSearchParams(location.search);
  if (query.get('fps') !== '1') return null;
  // il numero di versione sta in main.js, che qui non si carica: si legge dal file, per distinguere le prove
  let versione = '';
  fetch('js/main.js').then(r => r.text()).then(t => { versione = ` v${t.match(/const VERSION = (\d+)/)[1]}`; }).catch(() => {});
  const prova = creaProva({ renderer, mondo: () => stato().world });
  const prof = query.get('prof') === '1';
  const box = document.createElement('div');
  box.id = 'fps';
  // sotto il riquadro della velocità; coricato, accanto. Le misure seguono i bordi dell'iPhone
  // (tacca, barra in basso), anche quando si gioca dall'icona sulla Home
  const stile = document.createElement('style');
  stile.textContent = `#fps { position: fixed; z-index: 30; box-sizing: border-box; width: 190px; padding: 6px 8px; border-radius: 10px;
      background: #0b0c10d9; color: #fff; font: 11px/1.35 ui-monospace, monospace; overflow-y: auto;
      left: max(10px, var(--bordo-left, env(safe-area-inset-left)));
      top: calc(max(10px, var(--bordo-top, env(safe-area-inset-top))) + 168px);
      max-height: calc(100vh - max(10px, var(--bordo-top, env(safe-area-inset-top))) - 168px - 230px); }
    #fps button { display: inline-block; margin: 4px 4px 0 0; padding: 5px 7px; border: 0; border-radius: 7px; background: #fff; color: #111; font: 600 11px system-ui; }
    #fps button.copia { display: block; width: 100%; margin: 0 0 6px; padding: 9px 7px; background: #ffd34d; font-size: 14px; }
    @media (orientation: landscape) and (max-height: 500px) {
      #fps { left: calc(max(10px, var(--bordo-left, env(safe-area-inset-left))) + 185px);
        top: max(8px, var(--bordo-top, env(safe-area-inset-top))); max-height: calc(100vh - 110px); } }`;
  document.head.append(stile);
  const testo = document.createElement('div');
  testo.style.whiteSpace = 'pre';
  box.append(testo);
  const tasto = (scritta, fai) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = scritta;
    b.onclick = () => fai(b);
    box.append(b);
    return b;
  };

  let ombre = true, semplici = false, limite = false, conto = 0, disegni = 0, pausaFino = 0;
  let traffico = true, mappa = true, scritte = true, caricati = null;
  const scambiati = new Map();
  tasto('Ombre: sì', b => {
    if (ombre && !sun.castShadow) return;           // non erano accese
    ombre = !ombre;
    sun.castShadow = ombre;
    b.textContent = `Ombre: ${ombre ? 'sì' : 'no'}`;
  });
  tasto('Facciate: piene', b => {
    semplici = !semplici;
    b.textContent = `Facciate: ${semplici ? 'spente' : 'piene'}`;
    if (!semplici) { for (const [o, m] of scambiati) o.material = m; scambiati.clear(); }
  });
  if (fluido) tasto('Nitidezza: auto', b => { fluido.scegli(); b.textContent = `Nitidezza: ${fluido.gradino}`; });
  tasto('Limite: no', b => {
    limite = !limite;
    b.textContent = `Limite: ${limite ? '30 fps' : 'no'}`;
  });
  // interruttori per cercare che cosa fa crollare gli fps: uno alla volta
  tasto('Traffico: sì', b => {
    const { unica } = stato();
    if (!unica) return;
    traffico = !traffico;
    unica.conTraffico = traffico;
    b.textContent = `Traffico: ${traffico ? 'sì' : 'no'}`;
  });
  tasto('Carica mappa: sì', b => {
    mappa = !mappa;
    b.textContent = `Carica mappa: ${mappa ? 'sì' : 'no'}`;
    if (mappa && caricati) { delete caricati.update; caricati = null; }     // torna quello della classe
  });
  const nascondi = document.createElement('style');
  nascondi.textContent = '#hud, #minimap, #where, #brand, #tools { display: none !important; }';
  tasto('Scritte: sì', b => {
    scritte = !scritte;
    b.textContent = `Scritte: ${scritte ? 'sì' : 'no'}`;
    if (scritte) nascondi.remove(); else document.head.append(nascondi);
  });
  // cinque secondi senza disegnare niente, restando nella pagina: se dopo riparte fluido,
  // basta far riposare la scheda grafica
  tasto('Pausa 5 s', () => { pausaFino = performance.now() + 5000; segna('pausa di 5 s'); });
  tasto(prof ? 'Profondità: semplice' : 'Profondità: normale', () => {
    const u = new URL(location.href);
    if (prof) u.searchParams.delete('prof'); else u.searchParams.set('prof', '1');
    location.replace(u);
  });
  let campo = null, rimetti = 0;
  const copia = tasto('Copia', async b => {
    const r = resoconto();
    campo?.remove();
    try {
      await navigator.clipboard.writeText(r);
      b.textContent = 'Copiato ✓';
      clearTimeout(rimetti);
      rimetti = setTimeout(() => { b.textContent = 'Copia'; }, 2500);      // si può rifare
    } catch {
      const t = campo = Object.assign(document.createElement('textarea'), { value: r, readOnly: true });
      t.style.cssText = 'display:block;width:100%;height:110px;margin-top:4px;font:10px monospace';
      copia.after(t);
      t.select();
    }
  });
  copia.className = 'copia';
  box.prepend(copia);               // in cima: resta in vista qualunque sia l'altezza del pannello
  tasto('Prova automatica', () => prova.avvia());
  // se la pagina si è ricaricata a metà, quello che era stato misurato non va perso
  const prima_prova = ultima();
  if (prima_prova) tasto('Copia ultima prova', b => copiaTesto(b, prima_prova, box));
  document.body.append(box);
  // pagina messa da parte e ripresa: anche questo va nel resoconto
  const segna = che => righe.push(`${ora()}s ${che}`);
  document.addEventListener('visibilitychange', () => segna(`pagina ${document.hidden ? 'nascosta' : 'di nuovo visibile'}`));
  addEventListener('blur', () => segna('pagina senza fuoco'));
  addEventListener('focus', () => segna('pagina col fuoco'));
  // quante dita sono sullo schermo: adesso e il massimo negli ultimi due secondi
  let dita = 0, ditaMax = 0;
  for (const tipo of ['touchstart', 'touchend', 'touchcancel'])
    addEventListener(tipo, e => { dita = e.touches.length; ditaMax = Math.max(ditaMax, dita); }, { capture: true, passive: true });

  let fotogrammi = [], cpu = 0, tempo = 0, prima = null, avvio = 3000;
  const righe = [], scatti = [];
  const conta = () => ({ programmi: renderer.info.programs?.length ?? 0, immagini: renderer.info.memory.textures, forme: renderer.info.memory.geometries });
  const ora = () => Math.round(performance.now() / 1000);

  // le condizioni di adesso, in una riga
  const come = () => `ombre ${ombre && sun.castShadow ? 'sì' : 'no'}, facciate ${semplici ? 'spente' : 'piene'}, nitidezza ${renderer.getPixelRatio()}${limite || (stato().world?.leggera ?? LEGGERA) ? ', limite 30' : ''}${traffico ? '' : ', senza traffico'}${mappa ? '' : ', mappa ferma'}${scritte ? '' : ', senza scritte'}${prof ? ', profondità semplice' : ''}`;

  function resoconto() {
    return [`Xplore fps${versione}, ${new Date().toLocaleString('it-IT')}`, location.search, `${screen.width}x${screen.height} @${devicePixelRatio}`, telefono(),
      '-- scatti (secondo, ms, dove, che cosa è arrivato)', ...scatti.slice(-25),
      '-- ogni 2 secondi (secondo, fps, ms mediana/peggiore, ms del gioco di cui disegno, conto fisso, dita adesso/massimo, forme e immagini in memoria, disegni, triangoli, dove, condizioni)', ...righe.slice(-150)].join('\n');
  }

  return {
    /** vero: questo fotogramma si salta (limite a 30) */
    salta: ms => performance.now() < pausaFino || limite && ms < 30,
    get limite() { return limite; },
    /** ms: dall'ultimo fotogramma; gioco: quanto ne ha usato il codice del gioco; disegno: la parte
     *  di quello passata a mandare i disegni alla scheda grafica (se è indietro, lì si aspetta) */
    fotogramma(ms, gioco, disegno) {
      prova.guida();
      if (semplici && stato().world?.mats.facciata) {      // anche le case dei tasselli appena arrivati
        const { world } = stato();
        scene.traverse(o => { if (o.material === world.mats.facciata) { scambiati.set(o, o.material); o.material = world.mats.plain; o.visible = !o.userData.dettaglio; } });
      }
      const { world } = stato();                 // anche la città caricata dopo aver premuto
      if (!mappa && world && world !== caricati) { if (caricati) delete caricati.update; caricati = world; world.update = () => true; }
      if (document.hidden || ms > 2000) { prima = null; return; }
      if (avvio > 0) { avvio -= ms; return; }
      const adesso = conta();
      if (ms > SCATTO) {
        const nuovi = prima ? Object.entries(adesso).filter(([k, v]) => v > prima[k]).map(([k, v]) => `${k} +${v - prima[k]}`).join(', ') : '';
        scatti.push(`${ora()}s ${Math.round(ms)}ms (gioco ${Math.round(gioco)}) ${stato().dove}; ${nuovi || 'niente di nuovo'}`);
        if (scatti.length > 200) scatti.shift();
      }
      prima = adesso;
      fotogrammi.push(ms);
      cpu += gioco;
      disegni += disegno;
      if ((tempo += ms) < 2000) return;
      const n = fotogrammi.length, ordinati = fotogrammi.sort((a, b) => a - b);
      const fps = Math.round(1000 * n / tempo), mediana = Math.round(ordinati[n >> 1]), peggio = Math.round(ordinati[n - 1]);
      const { calls, triangles } = renderer.info.render, dove = stato().dove;
      conto = cronometro();
      prova.campione(fps, conto);
      box.style.visibility = prova.attiva && !prova.riquadro ? 'hidden' : '';    // durante la prova parla solo il suo riquadro
      testo.textContent = `${fps} fps   ${mediana} ms\npeggiore ${peggio} ms\ngioco ${Math.round(cpu / n)} ms (disegno ${Math.round(disegni / n)})\nconto fisso ${conto.toFixed(1)} ms\n${calls} disegni ${(triangles / 1e6).toFixed(1)}M tri\nnitidezza ${renderer.getPixelRatio()}\nscatti ${scatti.length}`;
      righe.push(`${ora()}s ${fps}fps ${mediana}/${peggio}ms gioco ${Math.round(cpu / n)}/${Math.round(disegni / n)} conto ${conto.toFixed(1)} dita ${dita}/${ditaMax} forme ${renderer.info.memory.geometries} immagini ${renderer.info.memory.textures} ${calls}d ${(triangles / 1e6).toFixed(1)}M ${dove}; ${come()}`);
      if (righe.length > 300) righe.shift();
      fotogrammi = []; cpu = 0; disegni = 0; tempo = 0; ditaMax = dita;
    },
  };
}
