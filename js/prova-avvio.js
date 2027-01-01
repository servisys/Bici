// L'avvio della base nuova (prova-osm.html): dice a che punto è, prepara gli shader in parallelo
// prima del primo fotogramma (su Windows la compilazione è lenta, e uno alla volta blocca tutto) e
// alla fine scrive quanto ci ha messo, fase per fase, così si vede dove sta il tempo su ogni macchina.
const tempi = [];
let prima = 0;                                   // millisecondi dall'apertura della pagina
export function segna(nome) {
  const ora = performance.now();
  tempi.push([nome, ora - prima]);
  prima = ora;
}
export async function fase(testo) {
  const e = document.getElementById('attesa');
  if (e) e.textContent = testo;
  await new Promise(ok => setTimeout(ok, 30));       // il tempo di scriverlo a schermo
}
export async function preparaShader(renderer, scene, camera) {
  await fase('Preparo la grafica: la prima volta può volerci un po’…');
  // solo quello che si vede alla partenza: gli altri mezzi si preparano quando si scelgono
  const visti = [];
  scene.traverseVisible(o => { if (o.material) visti.push(o); });
  try {
    await Promise.race([renderer.compileAsync({ traverse: f => visti.forEach(f), traverseVisible() {} }, camera, scene), new Promise(ok => setTimeout(ok, 90000))]);
  } catch (e) { console.warn('shader', e); }     // si preparano comunque disegnando
  segna('grafica');
}
export function riepilogo() {
  const s = ms => (ms / 1000).toFixed(1).replace('.', ',');
  const testo = `Avvio ${s(performance.now())} s: ${tempi.map(([n, ms]) => `${n} ${s(ms)}`).join(', ')}`;
  console.log(testo);
  const e = document.getElementById('etichetta');
  if (!e) return;
  const di = e.textContent;
  e.textContent = testo;
  setTimeout(() => { e.textContent = di; }, 60000);
}
