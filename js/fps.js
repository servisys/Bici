// Misuratore per il telefono, solo con &fps=1 nel link: fotogrammi al secondo, scatti e che cosa
// stava succedendo, con qualche interruttore per capire che cosa pesa nel punto in cui ci si trova.
// "Copia" mette negli appunti un resoconto da mandare. Non manda niente da solo.

const SCATTO = 80;      // un fotogramma più lungo di così è uno scatto che si sente

export function creaFps({ renderer, sun, scene, fluido, stato }) {
  const query = new URLSearchParams(location.search);
  if (query.get('fps') !== '1') return null;
  const prof = query.get('prof') === '1';
  const box = document.createElement('div');
  box.id = 'fps';
  box.style.cssText = 'position:fixed;left:10px;top:178px;z-index:30;width:190px;padding:6px 8px;border-radius:10px;background:#0b0c10d9;color:#fff;font:11px/1.35 ui-monospace,monospace';
  const testo = document.createElement('div');
  testo.style.whiteSpace = 'pre';
  box.append(testo);
  const tasto = (scritta, fai) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = scritta;
    b.style.cssText = 'display:inline-block;margin:4px 4px 0 0;padding:5px 7px;border:0;border-radius:7px;background:#fff;color:#111;font:600 11px system-ui';
    b.onclick = () => fai(b);
    box.append(b);
    return b;
  };

  let ombre = true, semplici = false;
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
  tasto(prof ? 'Profondità: semplice' : 'Profondità: normale', () => {
    const u = new URL(location.href);
    if (prof) u.searchParams.delete('prof'); else u.searchParams.set('prof', '1');
    location.replace(u);
  });
  tasto('Copia', async b => {
    const r = resoconto();
    try { await navigator.clipboard.writeText(r); b.textContent = 'Copiato'; }
    catch {
      const t = Object.assign(document.createElement('textarea'), { value: r, readOnly: true });
      t.style.cssText = 'display:block;width:100%;height:110px;margin-top:4px;font:10px monospace';
      box.append(t);
      t.select();
    }
  });
  document.body.append(box);

  let fotogrammi = [], cpu = 0, tempo = 0, prima = null, avvio = 3000;
  const righe = [], scatti = [];
  const conta = () => ({ programmi: renderer.info.programs?.length ?? 0, immagini: renderer.info.memory.textures, forme: renderer.info.memory.geometries });
  const ora = () => Math.round(performance.now() / 1000);

  // le condizioni di adesso, in una riga
  const come = () => `ombre ${ombre && sun.castShadow ? 'sì' : 'no'}, facciate ${semplici ? 'spente' : 'piene'}, nitidezza ${renderer.getPixelRatio()}${prof ? ', profondità semplice' : ''}`;

  function resoconto() {
    return [`Xplore fps, ${new Date().toLocaleString('it-IT')}`, location.search, `${screen.width}x${screen.height} @${devicePixelRatio}`,
      '-- scatti (secondo, ms, dove, che cosa è arrivato)', ...scatti.slice(-25),
      '-- ogni 2 secondi (secondo, fps, ms del gioco, disegni, triangoli, dove, condizioni)', ...righe.slice(-90)].join('\n');
  }

  return {
    /** ms: dall'ultimo fotogramma; gioco: quanto ne ha usato il codice del gioco */
    fotogramma(ms, gioco) {
      if (semplici && stato().world?.mats.facciata) {      // anche le case dei tasselli appena arrivati
        const { world } = stato();
        scene.traverse(o => { if (o.material === world.mats.facciata) { scambiati.set(o, o.material); o.material = world.mats.plain; o.visible = !o.userData.dettaglio; } });
      }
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
      if ((tempo += ms) < 2000) return;
      const n = fotogrammi.length, ordinati = fotogrammi.sort((a, b) => a - b);
      const fps = Math.round(1000 * n / tempo), mediana = Math.round(ordinati[n >> 1]), peggio = Math.round(ordinati[n - 1]);
      const { calls, triangles } = renderer.info.render, dove = stato().dove;
      testo.textContent = `${fps} fps   ${mediana} ms\npeggiore ${peggio} ms\ngioco ${Math.round(cpu / n)} ms\n${calls} disegni ${(triangles / 1e6).toFixed(1)}M tri\nnitidezza ${renderer.getPixelRatio()}\nscatti ${scatti.length}`;
      righe.push(`${ora()}s ${fps}fps ${mediana}/${peggio}ms gioco ${Math.round(cpu / n)} ${calls}d ${(triangles / 1e6).toFixed(1)}M ${dove}; ${come()}`);
      if (righe.length > 300) righe.shift();
      fotogrammi = []; cpu = 0; tempo = 0;
    },
  };
}
