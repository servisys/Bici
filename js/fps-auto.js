// Prova automatica per il telefono (dal misuratore, &fps=1): stando fermi, nella stessa partita e
// senza ricaricare la pagina, prima aspetta che i fotogrammi crollino, poi cambia una cosa per
// volta. Quella che li fa risalire è quella che pesa. Non manda niente.

const SCALDA = 40000;           // il crollo finora è arrivato fra 12 e 36 secondi
const DURATA = 20000;           // per ogni livello
const ASSESTA = 3000;           // i primi secondi di un livello non contano
const CHIAVE = 'prova-auto';

// La versione leggera (&leggera=si) contro il gioco com'è, un minuto per volta e due volte, sullo
// stesso telefono nelle stesse condizioni. "leggera" la accende e la spegne senza ricaricare
export const LIVELLI = [
  { nome: 'riscaldamento, gioco intero', durata: SCALDA },
  { nome: 'versione leggera', leggera: true, durata: 60000 },
  { nome: 'gioco intero', durata: 30000 },
  { nome: 'di nuovo versione leggera', leggera: true, durata: 60000 },
  { nome: 'di nuovo gioco intero' },
];

// Con un mezzo che vola la prova è un'altra: l'aereo gira da solo sul centro. Il giro largo passa
// su più zone, come quando si vola a mano, e lo si rifà togliendo ogni volta una parte del
// caricamento. Anche il giro stretto ne carica, per questo il confronto è "senza caricare"
const GIRO = { x: 16, z: 10, velocita: 61 };                             // 220 km/h
const giro = raggio => Math.round(2 * Math.PI * raggio / GIRO.velocita * 1000);
const STRETTO = 300, LARGO = 600;
export const IN_VOLO = [
  { nome: 'riscaldamento, giro stretto', raggio: STRETTO, durata: 45000 },
  { nome: 'giro stretto', raggio: STRETTO, durata: giro(STRETTO) },
  { nome: 'giro largo', raggio: LARGO, durata: giro(LARGO) },
  { nome: 'giro largo, suolo mai ad alta risoluzione', raggio: LARGO, liscio: true, durata: giro(LARGO) },
  { nome: 'giro largo, senza caricare tasselli nuovi', raggio: LARGO, fermo: true, durata: giro(LARGO) },
  { nome: 'di nuovo giro stretto', raggio: STRETTO, durata: giro(STRETTO) },
  { nome: 'giro stretto col riquadro di misura aperto', raggio: STRETTO, riquadro: true, durata: giro(STRETTO) },
];

// Sempre lo stesso conto, che non dipende dal gioco: se ci mette di più, è il telefono che va piano
export function cronometro() {
  const t = performance.now();
  let x = 0;
  for (let i = 1; i < 1500000; i++) x = (x + Math.sqrt(i) * 1.0000001) % 1000;
  return x < 0 ? 0 : performance.now() - t;          // x va usato, sennò il conto viene saltato
}

/** Browser e modo di apertura, per il resoconto */
export const telefono = () => `${navigator.userAgent}${navigator.standalone || matchMedia('(display-mode: standalone)').matches ? ', aperto dalla Home' : ', aperto nel browser'}`;

export const ultima = () => { try { return localStorage.getItem(CHIAVE); } catch { return null; } };

/** Copia negli appunti; se il telefono non lo permette, mostra il testo da copiare a mano */
export async function copiaTesto(b, testo, dopo) {
  const etichetta = b.dataset.etichetta ||= b.textContent;
  dopo.querySelector('textarea')?.remove();
  try {
    await navigator.clipboard.writeText(testo);
    b.textContent = 'Copiato ✓';
    setTimeout(() => { b.textContent = etichetta; }, 2500);
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: testo, readOnly: true });
    t.style.cssText = 'display:block;width:100%;height:110px;margin-top:4px;font:10px monospace';
    dopo.append(t);
    t.select();
  }
}

export function creaProva({ renderer, mondo }) {
  let livelli = LIVELLI, volo = null, prima = null;
  // leggera: null = com'era prima della prova
  let leggera = null, era = null, mondoUsato = null, n = 0, inizio = 0, serie = [], fatti = [], uscite = 0, dove = '', entra = 0, velo = null, scritta, basta, sveglio = null;

  function applica() {
    const w = mondo();
    if (!w) return;
    if (w !== mondoUsato) { mondoUsato = w; era = w.leggera; }
    w.leggera = leggera ?? era;
  }

  const tasto = (t, fai) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t });
    b.style.cssText = 'display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:8px;background:#ffd34d;color:#111;font:700 15px system-ui';
    b.onclick = () => fai(b);
    velo.append(b);
    return b;
  };

  function testo(come) {
    return [`Xplore prova automatica, ${new Date().toLocaleString('it-IT')}`, `${screen.width}x${screen.height} @${devicePixelRatio}, uscite dalla pagina ${uscite}`,
      telefono(), dove, come, ...fatti.map(riassunto)].join('\n');
  }
  const salva = come => { try { localStorage.setItem(CHIAVE, testo(come)); } catch { /* resta a schermo */ } };

  function chiudi(come) {
    clearInterval(entra);
    leggera = null;
    applica();
    inizio = 0;
    const w = mondo();
    if (w) w.prova = null;
    volo = null;
    sveglio?.release().catch(() => {});
    salva(come);
    const t = testo(come);
    basta.remove();
    scritta.textContent = fatti.length === livelli.length ? 'Prova finita. Copia il resoconto e mandalo.' : `Prova interrotta dopo ${fatti.length} livelli.`;
    tasto('Copia risultati', b => copiaTesto(b, t, velo));
    tasto('Chiudi', () => { velo.remove(); velo = null; });
  }

  function livello(k) {
    n = k;
    const L = livelli[n];
    leggera = volo ? null : !!L.leggera;
    applica();
    if (volo) volo.t = performance.now();
    prima = { ...mondo()?.lavoro };
    serie = [];
    inizio = performance.now();
  }

  const chiediSveglio = () => navigator.wakeLock?.request('screen').then(s => { sveglio = s; }).catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (!inizio) return;
    if (document.hidden) uscite++; else chiediSveglio();
  });

  return {
    get attiva() { return !!velo; },
    get riquadro() { return !!(volo && inizio && livelli[n].riquadro); },
    avvia() {
      if (velo) return;
      velo = document.createElement('div');
      velo.id = 'prova-auto';
      velo.style.cssText = 'position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:40;padding:10px;border-radius:12px;background:#0b0c10ee;color:#fff;font:600 13px system-ui;text-align:center;max-height:70vh;overflow:auto';
      scritta = document.createElement('div');
      scritta.textContent = 'La prova comincia. Non toccare niente.';
      velo.append(scritta);
      // fermare la prova chiede due tocchi, ed è un tasto piccolo e spento: non va preso per "Copia"
      let sicuro = 0;
      basta = tasto('Interrompi la prova', b => {
        if (!sicuro) {
          b.textContent = 'Tocca ancora per interrompere';
          sicuro = setTimeout(() => { sicuro = 0; b.textContent = 'Interrompi la prova'; }, 4000);
          return;
        }
        clearTimeout(sicuro);
        chiudi(`INTERROTTA a mano durante il livello ${n + 1} di ${livelli.length}`);
      });
      basta.style.cssText = 'display:inline-block;margin-top:8px;padding:6px 14px;border:1px solid #666;border-radius:8px;background:none;color:#bbb;font:600 12px system-ui';
      document.body.append(velo);
      chiediSveglio();
      fatti = [];
      uscite = 0;
      // si misura il gioco, non quello che sta dietro al menu: se si è ancora lì, si entra
      const menu = document.getElementById('menu'), via = document.getElementById('free');
      let attesa = 0;
      const pronto = () => {
        const g = window.gioco;
        if (menu && !menu.hidden) {
          if (via && !via.disabled && attesa % 10 === 0) via.click();      // si riprova ogni 5 secondi
          scritta.textContent = attesa < 60 ? 'Entro nel gioco…' : 'Il gioco non parte: tocca tu il tasto di avvio nel menu.';
        } else if (g?.unica?.dentro) {
          clearInterval(entra);
          const dov = document.getElementById('where')?.innerText.replace(/\s+/g, ' ').trim();
          dove = `in gioco: ${dov}, x ${Math.round(g.ride.x)}, z ${Math.round(g.ride.z)}`;
          livelli = g.ride.flies ? IN_VOLO : LIVELLI;
          volo = g.ride.flies ? { y: g.ride.y, t: performance.now() } : null;
          if (volo) dove += ', in volo in tondo sul centro a 220 km/h\nogni 2 s: fps/conto:disegni:milioni di triangoli:rotta in gradi';
          livello(0);
        } else scritta.textContent = 'Aspetto che la città sia caricata…';
        attesa++;
      };
      entra = setInterval(pronto, 500);
      pronto();
    },
    /** a ogni fotogramma: nella prova in volo l'aereo si tiene sul suo giro */
    guida() {
      if (!volo || !inizio) return;
      const L = livelli[n], w = mondo();
      if (w) w.prova = { fermo: !!L.fermo, liscio: !!L.liscio };
      const r = window.gioco.ride, a = (performance.now() - volo.t) / 1000 * GIRO.velocita / L.raggio;
      r.x = GIRO.x + L.raggio * Math.sin(a);
      r.z = GIRO.z + L.raggio * Math.cos(a);
      r.heading = a + Math.PI / 2;
      r.object.position.y = volo.y;
      r.speed = GIRO.velocita;
      r.vy = 0;
    },
    /** una riga ogni due secondi: fotogrammi al secondo e conto fisso */
    campione(fps, conto) {
      if (!inizio) return;
      applica();                                      // anche sui pezzi appena caricati
      const L = livelli[n], durata = L.durata ?? DURATA, t = performance.now() - inizio;
      const resta = livelli.slice(n + 1).reduce((s, x) => s + (x.durata ?? DURATA), Math.max(0, durata - t));
      scritta.textContent = `${n + 1} di ${livelli.length}: ${L.nome}. Non toccare, mancano ${Math.round(resta / 1000)} s.`;
      if (n === 0 || t > ASSESTA) {
        const { calls, triangles } = renderer.info.render;
        // in volo anche cosa si disegnava e dove puntava il muso (0 = nord, 90 = est)
        const rotta = volo ? `:${calls}:${(triangles / 1e6).toFixed(1)}:${Math.round((540 - window.gioco.ride.heading * 180 / Math.PI) % 360 + 360) % 360}` : '';
        serie.push([Math.round(t / 1000), fps, +conto.toFixed(0), rotta]);
      }
      if (t < durata) return;
      const { calls, triangles } = renderer.info.render;
      const l = mondo()?.lavoro;
      fatti.push({ nome: L.nome, serie, calls, triangles, nit: renderer.getPixelRatio(), carico: volo && l && prima
        ? `caricati ${l.creati - prima.creati} tasselli, ridipinti ${l.dipinti - prima.dipinti} suoli, ${Math.round(l.ms - prima.ms)} ms` : '' });
      if (n + 1 === livelli.length) return chiudi(`completa: ${fatti.length} livelli su ${livelli.length}`);
      salva(`INCOMPLETA: la pagina si è fermata dopo ${fatti.length} livelli`);   // resta se il telefono ricarica
      livello(n + 1);
    },
  };
}

export function riassunto({ nome, serie, calls, triangles, nit, carico }, i) {
  const media = k => serie.length ? Math.round(serie.reduce((s, x) => s + x[k], 0) / serie.length) : 0;
  return `${i + 1}. ${nome}: ${media(1)} fps, conto ${media(2)} ms (${calls} disegni, ${(triangles / 1e6).toFixed(2)}M triangoli, nitidezza ${nit})${carico ? '\n   ' + carico : ''}\n   ${serie.map(s => `${s[1]}/${s[2]}${s[3] || ''}`).join(' ')}`;
}
