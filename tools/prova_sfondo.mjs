// Dove il terreno vero è caricato non deve vedersi quello visto da lontano (grigio, a maglie larghe):
// sui pendii sbucava in grandi macchie piatte. Lo si colora di magenta e si guarda dall'alto.
//   python3 -m http.server 8765 &   node tools/prova_sfondo.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

// colle del Castello, piazza Libertà, giardini, periferia
const ZONE = [[60, -90], [0, 0], [500, 350], [-700, -500]];
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 260 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto((process.argv[2] || 'http://localhost:8765') + '/prova-osm.html?effetti=no', { waitUntil: 'commit', timeout: 300000 });
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
let male = 0;
for (const zona of ZONE) {
  const quanti = await p.evaluate(async ([x, z]) => {
    const Z = window.zona, { THREE } = Z;
    await Z.aspetta(x, z, 500);
    const sfondo = Z.scene.getObjectByName('sfondo');
    sfondo.material.color.set('#000');
    sfondo.material.emissive.set('#f0f');
    sfondo.material.fog = false;
    sfondo.material.needsUpdate = true;
    const camera = new THREE.PerspectiveCamera(50, 400 / 260, 1, 3000);
    camera.position.set(x, Z.terreno(x, z) + 250, z + 150);
    camera.lookAt(x, Z.terreno(x, z), z);
    Z.renderer.setRenderTarget(null);
    Z.renderer.render(Z.scene, camera);
    const gl = Z.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 180 && px[i + 2] > 180 && px[i + 1] < 60) n++;
    return n / (w * h);
  }, zona);
  console.log('zona', zona.join(','), 'sfondo visibile', (quanti * 100).toFixed(2) + '%');
  if (quanti > 0.001) male++;
}
await b.close();
if (err.length) console.log(err);
process.exit(male || err.length ? 1 : 0);
