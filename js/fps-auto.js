// Prova automatica per il telefono (dal misuratore, &fps=1): stando fermi, nella stessa partita e
// senza ricaricare la pagina, prima aspetta che i fotogrammi crollino, poi cambia una cosa per
// volta. Quella che li fa risalire è quella che pesa. Non manda niente.

const SCALDA = 40000;           // il crollo finora è arrivato fra 12 e 36 secondi
const DURATA = 20000;           // per ogni livello
const ASSESTA = 3000;           // i primi secondi di un livello non contano
const CHIAVE = 'prova-auto';

// Gli edifici sono quello che pesa: si cambia una cosa per volta per capire quale parte di loro.
// "modo": nitidezza (meno punti), faccia (solo il davanti), semplici (un colore, senza immagini),
// grandi (via i pochi blocchi che coprono tutta la città), via (via tutti gli edifici)
export const LIVELLI = [
  { nome: 'riscaldamento, gioco intero', durata: SCALDA },
  { nome: 'gioco intero' },
  { nome: 'nitidezza 1,0', modo: 'nitidezza' },
  { nome: 'edifici disegnati solo davanti', modo: 'faccia' },
  { nome: 'edifici a colore piatto, senza immagini', modo: 'semplici' },
  { nome: 'senza i blocchi grandi di edifici', modo: 'grandi' },
  { nome: 'senza edifici', modo: 'via' },
  { nome: 'di nuovo gioco intero' },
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

export function creaProva({ renderer, scene }) {
  // tutto quello che si cambia si ricorda com'era, e si rimette a ogni passo
  const rimetti = [];
  const cambia = (o, k, v) => { const prima = o[k]; rimetti.push(() => { o[k] = prima; if (k === 'side') o.needsUpdate = true; }); o[k] = v; if (k === 'side') o.needsUpdate = true; };
  let modo = null, piatto = null, n = 0, inizio = 0, serie = [], fatti = [], uscite = 0, dove = '', entra = 0, velo = null, scritta, basta, sveglio = null;

  // gli edifici: forme colorate che non sono copie ripetute né terreno
  const edifici = fai => {
    const moto = window.gioco?.ride?.group;
    const passa = o => {
      if (o === moto) return;
      if (o.isMesh && !o.isInstancedMesh && !o.material.userData?.mask && o.geometry.attributes.color) fai(o);
      o.children.forEach(passa);
    };
    passa(scene);
  };
  function applica() {
    for (const f of rimetti.splice(0).reverse()) f();
    if (modo === 'nitidezza') {
      const prima = renderer.getPixelRatio();
      if (prima > 1) { renderer.setPixelRatio(1); rimetti.push(() => renderer.setPixelRatio(prima)); }
    } else if (modo === 'faccia') {
      const visti = new Set();
      edifici(o => { if (!visti.has(o.material)) { visti.add(o.material); if (o.material.side === 2) cambia(o.material, 'side', 0); } });
    } else if (modo === 'semplici') {
      edifici(o => {
        piatto ||= new o.material.constructor({ vertexColors: true, side: 2 });
        cambia(o, 'material', piatto);
      });
    } else if (modo === 'grandi') {
      edifici(o => { if (o.visible && o.geometry.attributes.position.count > 60000) cambia(o, 'visible', false); });
    } else if (modo === 'via') {
      edifici(o => { if (o.visible) cambia(o, 'visible', false); });
    }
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
    modo = null;
    applica();
    inizio = 0;
    sveglio?.release().catch(() => {});
    salva(come);
    const t = testo(come);
    basta.remove();
    scritta.textContent = fatti.length === LIVELLI.length ? 'Prova finita. Copia il resoconto e mandalo.' : `Prova interrotta dopo ${fatti.length} livelli.`;
    tasto('Copia risultati', b => copiaTesto(b, t, velo));
    tasto('Chiudi', () => { velo.remove(); velo = null; });
  }

  function livello(k) {
    n = k;
    modo = LIVELLI[n].modo;
    applica();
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
        chiudi(`INTERROTTA a mano durante il livello ${n + 1} di ${LIVELLI.length}`);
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
          livello(0);
        } else scritta.textContent = 'Aspetto che la città sia caricata…';
        attesa++;
      };
      entra = setInterval(pronto, 500);
      pronto();
    },
    /** una riga ogni due secondi: fotogrammi al secondo e conto fisso */
    campione(fps, conto) {
      if (!inizio) return;
      applica();                                      // anche sui pezzi appena caricati
      const L = LIVELLI[n], durata = L.durata ?? DURATA, t = performance.now() - inizio;
      const resta = LIVELLI.slice(n + 1).reduce((s, x) => s + (x.durata ?? DURATA), Math.max(0, durata - t));
      scritta.textContent = `${n + 1} di ${LIVELLI.length}: ${L.nome}. Non toccare, mancano ${Math.round(resta / 1000)} s.`;
      if (n === 0 || t > ASSESTA) serie.push([Math.round(t / 1000), fps, +conto.toFixed(0)]);
      if (t < durata) return;
      const { calls, triangles } = renderer.info.render;
      fatti.push({ nome: L.nome, serie, calls, triangles, nit: renderer.getPixelRatio() });
      if (n + 1 === LIVELLI.length) return chiudi(`completa: ${fatti.length} livelli su ${LIVELLI.length}`);
      salva(`INCOMPLETA: la pagina si è fermata dopo ${fatti.length} livelli`);   // resta se il telefono ricarica
      livello(n + 1);
    },
  };
}

export function riassunto({ nome, serie, calls, triangles, nit }, i) {
  const media = k => serie.length ? Math.round(serie.reduce((s, x) => s + x[k], 0) / serie.length) : 0;
  return `${i + 1}. ${nome}: ${media(1)} fps, conto ${media(2)} ms (${calls} disegni, ${(triangles / 1e6).toFixed(2)}M triangoli, nitidezza ${nit})\n   ${serie.map(s => `${s[1]}/${s[2]}`).join(' ')}`;
}
