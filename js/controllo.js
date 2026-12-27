// La scena di controllo della prova automatica (js/fps-auto.js): WebGL al minimo, niente del gioco.
// Un solo disegno a tutto schermo che tiene occupata la scheda grafica: il lavoro si regola nei
// primi secondi fino a sfiorare il limite, poi resta fisso. Se crolla anche questa, è il telefono.
import { livello, cronometro } from './fps-auto.js';

const tela = document.querySelector('canvas'), gl = tela.getContext('webgl2');
let rapporto = Math.min(devicePixelRatio, 1.75);
tela.width = Math.round(innerWidth * rapporto);
tela.height = Math.round(innerHeight * rapporto);
const compila = (tipo, testo) => { const s = gl.createShader(tipo); gl.shaderSource(s, testo); gl.compileShader(s); return s; };
const p = gl.createProgram();
gl.attachShader(p, compila(gl.VERTEX_SHADER, `#version 300 es
  void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`));
gl.attachShader(p, compila(gl.FRAGMENT_SHADER, `#version 300 es
  precision mediump float;
  uniform int giri; uniform float t; out vec4 c;
  void main() {
    float x = gl_FragCoord.x * 0.01 + t, y = gl_FragCoord.y * 0.01;
    for (int i = 0; i < giri; i++) { x = sin(x + y * 0.7); y = cos(y + x * 1.3); }
    c = vec4(0.2 + 0.2 * x, 0.3 + 0.2 * y, 0.4, 1.0);
  }`));
gl.linkProgram(p);
gl.useProgram(p);
const uGiri = gl.getUniformLocation(p, 'giri'), uT = gl.getUniformLocation(p, 't');

window.gioco = { unica: { dentro: true }, play() {} };
const prova = livello(+new URLSearchParams(location.search).get('auto'), { getPixelRatio: () => rapporto, setPixelRatio() {} });

let giri = 20, ultimo = performance.now(), da = ultimo, n = 0;
const avvio = ultimo;
function frame(ora) {
  requestAnimationFrame(frame);
  if (prova?.ferma) { ultimo = da = ora; n = 0; return; }
  gl.uniform1i(uGiri, giri);
  gl.uniform1f(uT, ora / 2000);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // nei primi 7 secondi: più lavoro finché si tengono i 60, un po' meno quando non si tengono
  if (ora - avvio < 7000) giri = Math.max(5, Math.min(600, giri + (ora - ultimo < 19 ? 2 : -4)));
  ultimo = ora;
  n++;
  if (ora - da >= 2000) { prova?.campione(Math.round(1000 * n / (ora - da)), cronometro()); da = ora; n = 0; }
}
requestAnimationFrame(frame);
