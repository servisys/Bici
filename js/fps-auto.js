// Prova automatica per il telefono (dal misuratore, &fps=1): da fermi in Piazza Libertà prova da
// sola carichi diversi, uno per volta, ricaricando la pagina fra l'uno e l'altro perché un crollo
// non passi al successivo, e alla fine scrive un solo resoconto da copiare. Non manda niente.

const ATTESA = 8000;            // caricamento: non si misura
const DURATA = 50000;           // il crollo finora è arrivato fra 16 e 36 secondi dall'inizio
const PAUSA = 15000;            // fra un livello e l'altro non si disegna, perché un crollo passi
const CHIAVE = 'prova-auto';

// Sempre lo stesso conto, che non dipende dal gioco: se ci mette di più, è il telefono che va piano
export function cronometro() {
  const t = performance.now();
  let x = 0;
  for (let i = 1; i < 1500000; i++) x = (x + Math.sqrt(i) * 1.0000001) % 1000;
  return x < 0 ? 0 : performance.now() - t;          // x va usato, sennò il conto viene saltato
}

/** Browser e modo di apertura, per il resoconto */
export const telefono = () => `${navigator.userAgent}${navigator.standalone || matchMedia('(display-mode: standalone)').matches ? ', aperto dalla Home' : ', aperto nel browser'}`;

// Si toglie un pezzo di città per volta (&via=, vedi nascondi): quello che, tolto, fa risalire
// i fotogrammi è quello che pesa
export const LIVELLI = [
  { nome: 'gioco normale', p: {} },
  { nome: 'senza alberi, auto e lampioni', p: { via: 'arredo' } },
  { nome: 'senza edifici', p: { via: 'edifici' } },
  { nome: 'senza terreno e strade', p: { via: 'terreno' } },
  { nome: 'senza tutti e tre', p: { via: 'arredo,edifici,terreno' } },
];

/** Spegne nella scena le parti chieste: "arredo" (le copie ripetute), "terreno", "edifici" (il resto a colori) */
export function nascondi(scene, via) {
  const moto = window.gioco?.ride?.group;
  const passa = o => {
    if (o === moto) return;
    if (o.isMesh) {
      const tipo = o.isInstancedMesh ? 'arredo' : o.material.userData?.mask ? 'terreno' : o.geometry.attributes.color ? 'edifici' : null;
      if (via.includes(tipo)) o.visible = false;
    }
    o.children.forEach(passa);
  };
  passa(scene);
}

export function indirizzo(n) {
  const L = LIVELLI[n];
  const q = new URLSearchParams({ mezzo: 'motocross', punto: 'udine', partenza: 'piazza-liberta', fps: '1', fluido: 'no', ora: '10:00', tempo: 'sole', auto: String(n), ...L.p });
  return `${location.pathname.replace(/[^/]*$/, '')}${L.pagina ?? 'friuli.html'}?${q}`;
}

export function avvia() {
  localStorage.setItem(CHIAVE, JSON.stringify([]));
  location.assign(indirizzo(0));
}

/** n: il livello di questo caricamento. Restituisce chi riceve le righe del misuratore. */
export function livello(n, renderer) {
  const L = LIVELLI[n];
  if (!L) return null;
  let fatti = [];
  try { fatti = JSON.parse(localStorage.getItem(CHIAVE)) ?? []; } catch { /* si riparte */ }
  const velo = document.createElement('div');
  velo.id = 'prova-auto';
  velo.style.cssText = 'position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 8px);z-index:40;padding:10px;border-radius:12px;background:#0b0c10ee;color:#fff;font:600 13px system-ui;text-align:center;max-height:70vh;overflow:auto';
  const scritta = document.createElement('div');
  velo.append(scritta);
  const tasto = (t, fai) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t });
    b.style.cssText = 'display:block;width:100%;margin-top:8px;padding:10px;border:0;border-radius:8px;background:#ffd34d;color:#111;font:700 15px system-ui';
    b.onclick = () => fai(b);
    velo.append(b);
    return b;
  };
  let aspetto = 0;
  const basta = tasto('Interrompi', () => { fine = true; clearTimeout(aspetto); ferma = false; mostra(); });
  document.body.append(velo);
  // lo schermo non si deve spegnere durante la prova
  const sveglio = () => navigator.wakeLock?.request('screen').catch(() => {});
  sveglio();

  let inizio = null, fine = false, ferma = false, uscite = 0;
  const serie = [];
  document.addEventListener('visibilitychange', () => { if (document.hidden) uscite++; else sveglio(); });

  // il gioco parte da solo
  // e il tempo si conta da quando la città è davvero caricata
  let partito = false;
  const parti = setInterval(() => {
    const g = window.gioco;
    if (!g?.unica) return;
    if (!partito) {
      partito = true;
      const via = document.getElementById('free');      // il tasto di avvio: rispetta la partenza
      if (via) via.click(); else g.play();
      if (L.p.nit) renderer.setPixelRatio(+L.p.nit);
    }
    if (!g.unica.dentro) return;
    clearInterval(parti);
    inizio = performance.now();
  }, 500);

  function mostra() {
    basta.remove();
    const testo = [`Xplore prova automatica, ${new Date().toLocaleString('it-IT')}`, `${screen.width}x${screen.height} @${devicePixelRatio}`, telefono(),
      ...fatti.map(riassunto)].join('\n');
    scritta.textContent = 'Prova finita. Copia il resoconto e mandalo.';
    let campo = null;
    tasto('Copia risultati', async b => {
      try { await navigator.clipboard.writeText(testo); b.textContent = 'Copiato ✓'; setTimeout(() => { b.textContent = 'Copia risultati'; }, 2500); }
      catch {
        campo?.remove();
        campo = Object.assign(document.createElement('textarea'), { value: testo, readOnly: true });
        campo.style.cssText = 'width:100%;height:140px;margin-top:8px;font:10px monospace';
        velo.append(campo);
        campo.select();
      }
    });
  }

  return {
    /** vero durante la pausa fra un livello e l'altro: non si disegna niente */
    get ferma() { return ferma; },
    /** una riga ogni due secondi: fotogrammi al secondo e conto fisso */
    campione(fps, conto) {
      if (fine || inizio === null) return;
      const t = performance.now() - inizio;
      scritta.textContent = `Prova ${n + 1} di ${LIVELLI.length}: ${L.nome}. Non toccare, mancano ${Math.max(0, Math.round((ATTESA + DURATA - t) / 1000))} s.`;
      if (t < ATTESA) return;
      serie.push([Math.round((t - ATTESA) / 1000), fps, +conto.toFixed(0)]);
      if (t < ATTESA + DURATA) return;
      fine = true;
      const { calls = 0, triangles = 0 } = renderer.info?.render ?? {};
      fatti.push({ nome: L.nome, serie, uscite, nit: renderer.getPixelRatio(), calls, triangles });
      try { localStorage.setItem(CHIAVE, JSON.stringify(fatti)); } catch { /* si perde solo il riassunto finale */ }
      if (n + 1 === LIVELLI.length) return mostra();
      ferma = true;
      scritta.textContent = `Pausa di ${PAUSA / 1000} secondi prima della prova ${n + 2} di ${LIVELLI.length}. Non toccare.`;
      aspetto = setTimeout(() => location.assign(indirizzo(n + 1)), PAUSA);
    },
  };
}

// "crollo": due campioni di fila sotto il 75% dell'andatura dei primi secondi
export function riassunto({ nome, serie, uscite, nit, calls, triangles }, i) {
  const media = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0;
  const base = media(serie.slice(0, 4).map(s => s[1]));
  const k = serie.findIndex((s, j) => s[1] < base * 0.75 && serie[j + 1]?.[1] < base * 0.75);
  const prima = k < 0 ? serie : serie.slice(0, k), dopo = k < 0 ? [] : serie.slice(k);
  const esito = k < 0 ? `stabile: ${media(prima.map(s => s[1]))} fps, conto ${media(prima.map(s => s[2]))} ms`
    : `CROLLA a ${serie[k][0]} s: da ${media(prima.map(s => s[1]))} a ${media(dopo.map(s => s[1]))} fps, conto da ${media(prima.map(s => s[2]))} a ${media(dopo.map(s => s[2]))} ms`;
  return `${i + 1}. ${nome} (nitidezza ${nit}, ${calls} disegni, ${(triangles / 1e6).toFixed(2)}M triangoli${uscite ? `, uscite ${uscite}` : ''}): ${esito}\n   ${serie.map(s => `${s[1]}/${s[2]}`).join(' ')}`;
}
