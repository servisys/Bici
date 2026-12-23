// Prova: si pedala dentro il 3D fotografico di Google, ricevuto tramite Cesium ion.
// Volutamente separata dal gioco: i dati di Google non vanno mescolati con altre mappe.
(() => {
  const $ = id => document.getElementById(id);
  const STORE = 'cesium-ion-key';
  const START = { lon: 13.23568, lat: 46.06346, heading: 3.6 };      // Piazza Libertà, in mezzo allo slargo
  const EYE = 1.7;
  const load = () => { try { return localStorage.getItem(STORE) || ''; } catch { return ''; } };
  const save = v => { try { v ? localStorage.setItem(STORE, v) : localStorage.removeItem(STORE); } catch {} };
  const say = text => { $('status').textContent = text || ''; $('status').hidden = !text; };

  // Messaggi senza chiavi: si possono fotografare e mandare
  const clean = (text, key) => String(text).split(key || '\0').join('[chiave]')
    .replace(/\b(key|access_token|token|session)=[^&\s"']+/gi, '$1=[nascosto]')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+|AIza[\w-]{20,}/g, '[nascosto]');
  function describe(e, server, key) {
    let body = e?.response ?? e?.message ?? String(e);
    if (body instanceof ArrayBuffer) body = new TextDecoder().decode(body);
    else if (typeof body === 'object') body = JSON.stringify(body);
    return clean(`Risponde: ${server}\nCodice: ${e?.statusCode ?? 'nessuno'}\n${body || 'risposta vuota'}`, key).slice(0, 700);
  }

  const bike = { ...START, speed: 0, ground: null, target: null, eye: null, missed: 0, clear: [30, 30, 30], moved: 0, below: null };
  const held = new Set(), stick = { id: null, steer: 0 };
  let viewer, tileset, above = false, behind = false;

  async function start(key) {
    $('setup').hidden = true;
    $('error').hidden = true;
    say('Carico il 3D di Udine…');
    let server = 'la pagina';
    try {
      if (!window.Cesium) throw new Error('la libreria Cesium non si è caricata');
      Cesium.Ion.defaultAccessToken = key;
      viewer = new Cesium.Viewer('view', {
        globe: false, baseLayer: false, geocoder: false, baseLayerPicker: false, homeButton: false,
        sceneModePicker: false, navigationHelpButton: false, animation: false, timeline: false,
        fullscreenButton: false, infoBox: false, selectionIndicator: false, requestRenderMode: false,
      });
      viewer.scene.screenSpaceCameraController.enableInputs = false;
      viewer.scene.skyAtmosphere.show = true;
      server = 'api.cesium.com (Cesium ion: chiave, indirizzo consentito, asset)';
      const resource = await Cesium.IonResource.fromAssetId(2275207);     // Google Photorealistic 3D Tiles
      try { server = new URL(resource.url).host; } catch { server = 'il server delle immagini 3D'; }
      tileset = await Cesium.Cesium3DTileset.fromUrl(resource, { showCreditsOnScreen: true });
      viewer.scene.primitives.add(tileset);
      viewer.scene.postProcessStages.fxaa.enabled = true;
      // le foto di Google hanno ombre scure e azzurrine: si schiariscono e si scaldano
      viewer.scene.postProcessStages.add(new Cesium.PostProcessStage({ fragmentShader: `
        uniform sampler2D colorTexture;
        in vec2 v_textureCoordinates;
        void main() {
          vec3 c = texture(colorTexture, v_textureCoordinates).rgb;
          float l = dot(c, vec3(0.3, 0.59, 0.11)), shade = 1.0 - smoothstep(0.15, 0.65, l);
          float bluish = clamp((c.b - c.r) * 4.0, 0.0, 1.0) * shade;
          c = mix(c, vec3(l) * vec3(1.06, 1.0, 0.92), bluish * 0.75);
          out_FragColor = vec4(mix(c, pow(c, vec3(0.7)), shade), 1.0);
        }` }));
      // limite di memoria prudente per il telefono
      tileset.cacheBytes = 256e6;
      tileset.maximumCacheOverflowBytes = 128e6;
      quality();
      tileset.tileFailed.addEventListener(e => say(clean(`Alcune parti non si caricano: ${e.message}`, key)));
    } catch (e) {
      save('');
      viewer?.destroy(); viewer = null;
      $('setup').hidden = false;
      say('');
      $('error').textContent = `Non riesco ad aprire il 3D.\n${describe(e, server, key)}`;
      $('error').hidden = false;
      return;
    }
    await home();
    let last = performance.now();
    const frame = now => {
      step(Math.min(0.05, (now - last) / 1000));
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // Nitidezza: di suo Cesium disegna a un terzo dei pixel di un iPhone
  const QUALITY = 'cesium-quality';
  let sharp = (() => { try { return localStorage.getItem(QUALITY) !== 'normale'; } catch { return true; } })();
  function quality() {
    viewer.useBrowserRecommendedResolution = false;
    viewer.resolutionScale = Math.min(devicePixelRatio, sharp ? 2 : 1.25) / devicePixelRatio;
    tileset.maximumScreenSpaceError = sharp ? 12 : 16;
    $('btn-quality').textContent = `Nitidezza: ${sharp ? 'alta' : 'normale'}`;
  }

  // ---- la bici "sente" il 3D con raggi corti. Si usano solo i dati di Google,
  // che non possono essere mescolati con altre mappe.
  const metresLat = 111132, metresLon = () => 111320 * Math.cos(bike.lat * Math.PI / 180);
  function ray(height, heading) {        // heading assente = raggio verso il basso
    const origin = Cesium.Cartesian3.fromDegrees(bike.lon, bike.lat, height);
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
    const local = heading === undefined ? new Cesium.Cartesian3(0, 0, -1) : new Cesium.Cartesian3(Math.sin(heading), Math.cos(heading), 0);
    const direction = Cesium.Matrix4.multiplyByPointAsVector(frame, local, new Cesium.Cartesian3());
    const hit = viewer.scene.pickFromRay(new Cesium.Ray(origin, direction));
    return hit?.position ? { distance: Cesium.Cartesian3.distance(origin, hit.position), height: Cesium.Cartographic.fromCartesian(hit.position).height } : null;
  }

  // Punto di partenza sicuro: si misurano molti punti attorno, si prende la quota
  // della strada (le più basse) e il punto in piano più vicino a quello voluto.
  async function findStreet() {
    const STEP = 4, N = 6, points = [];
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) points.push({ i, j, lon: START.lon + i * STEP / metresLon(), lat: START.lat + j * STEP / metresLat });
    let found;
    try { found = await viewer.scene.sampleHeightMostDetailed(points.map(p => Cesium.Cartographic.fromDegrees(p.lon, p.lat))); }
    catch { return null; }
    const height = new Map();
    points.forEach((p, k) => { if (Number.isFinite(found[k]?.height)) { p.h = found[k].height; height.set(`${p.i},${p.j}`, p.h); } });
    const sorted = [...height.values()].sort((a, b) => a - b);
    if (!sorted.length) return null;
    const street = sorted[Math.floor(sorted.length * 0.1)];
    const flat = h => h !== undefined && Math.abs(h - street) < 0.9;
    const open = points.filter(p => flat(p.h) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, y]) => flat(height.get(`${p.i + x},${p.j + y}`))));
    const list = open.length ? open : points.filter(p => flat(p.h));
    return list.sort((a, b) => Math.hypot(a.i, a.j) - Math.hypot(b.i, b.j))[0] || null;
  }

  // ci si gira dalla parte con più spazio libero
  function openHeading() {
    let best = START.heading, far = 0;
    for (let k = 0; k < 16; k++) {
      const h = k * Math.PI / 8, hit = ray(bike.ground + 0.9, h), d = hit ? hit.distance : 60;
      if (d > far) { far = d; best = h; }
    }
    return best;
  }

  async function home() {
    Object.assign(bike, START, { speed: 0, ground: null, target: null, eye: null, missed: 0, clear: [30, 30, 30], moved: 0, below: null });
    searching = true;
    look(250);        // prima si guarda la zona, così le tessere vengono caricate
    say('Cerco la strada…');
    const p = await findStreet();
    if (p) {
      bike.lon = p.lon; bike.lat = p.lat;
      bike.ground = bike.target = bike.eye = p.h;
      look(1.7);
      bike.heading = openHeading();
    }
    searching = false;
    say(p ? '' : 'Qui non trovo superfici 3D: prova "Vista dall\'alto" per vedere se Udine è coperta.');
  }

  let ticks = 0, searching = false;
  function probe() {
    // un raggio ogni due fotogrammi: ognuno costa un disegno in più
    if (++ticks % 2 || above || searching) return;
    if (bike.ground === null) return;
    if (bike.missed > 6) {        // sotto il modello non c'è più niente: si riparte dal punto sicuro
      bike.missed = 0;
      home();
      return;
    }
    const kind = (ticks / 2) % 3, forward = bike.speed > 0 || held.has('pedal');
    if (kind === 0 || !forward) {
      // dal basso: chiome, portici e tetti restano sopra il punto di partenza del raggio
      const hit = ray(bike.ground + 1.3);
      if (!hit) bike.missed++;
      else {
        bike.missed = 0;
        bike.below = hit.height;
        // si sale solo quanto è credibile per la strada percorsa (pendenza massima 18%):
        // così non ci si arrampica sui muri "sciolti" del modello
        if (hit.height - bike.ground < 0.12 + 0.18 * bike.moved) { bike.target = hit.height; bike.moved = 0; }
      }
      if (!forward) bike.clear = [30, 30, 30];
      return;
    }
    // davanti, e a turno un po' a sinistra o a destra, all'altezza del manubrio
    const side = kind === 1 ? 0 : (ticks % 12 < 6 ? -1 : 1);
    const hit = ray(bike.ground + 0.9, bike.heading + side * 0.35);
    const free = !hit ? 30 : side ? (hit.distance < 1.8 ? hit.distance - 1.4 : 30) : hit.distance - 1;
    bike.clear[side + 1] = Math.max(0, free);
  }

  function look(height) {
    const back = behind && height < 10 ? 6 : 0;
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(bike.lon - Math.sin(bike.heading) * back / metresLon(),
        bike.lat - Math.cos(bike.heading) * back / metresLat, (bike.eye ?? 160) + (back ? 3.8 : height)),
      orientation: { heading: bike.heading, pitch: height > 10 ? -1.2 : back ? -0.28 : -0.02, roll: 0 },
    });
  }

  function step(dt) {
    const turn = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) + stick.steer;
    if (held.has('brake')) {
      // da fermi il freno fa arretrare piano, per togliersi da un ostacolo
      bike.speed = bike.speed > 0.05 ? Math.max(0, bike.speed - 5 * dt) : -1.2;
    } else if (held.has('pedal')) bike.speed = Math.min(6, Math.max(0, bike.speed) + 1.6 * dt);
    else bike.speed = Math.max(0, bike.speed - 0.5 * dt);
    bike.heading += turn * dt * Math.min(1.4, Math.abs(bike.speed) * 0.5 + 0.8);
    probe();
    let d = bike.speed * dt;
    if (d > 0 && !above) {
      const free = Math.min(...bike.clear);
      if (d > free) { d = free; bike.speed = 0; }          // muro, auto, tronco
      bike.clear = bike.clear.map(c => Math.max(0, c - d));
    }
    bike.moved = Math.min(4, bike.moved + Math.abs(d));
    bike.lat += Math.cos(bike.heading) * d / metresLat;
    bike.lon += Math.sin(bike.heading) * d / metresLon();
    if (bike.ground !== null) {
      // si scende gradualmente, e la vista smorza le gobbe del modello
      bike.ground = bike.target > bike.ground ? bike.target : Math.max(bike.target, bike.ground - 3 * dt);
      bike.eye += (bike.ground - bike.eye) * Math.min(1, dt * 6);
    }
    look(above ? 250 : EYE);
    $('speed').textContent = Math.round(Math.abs(bike.speed) * 3.6);
    const m = v => v === null ? '?' : v.toFixed(1);
    $('heights').textContent = `bici ${m(bike.ground)} m · sotto ${m(bike.below)} m`;
    $('rider').toggleAttribute('hidden', !behind || above);
  }

  // ---- comandi
  for (const b of document.querySelectorAll('[data-key]')) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(b.dataset.key); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => held.delete(b.dataset.key));
  }
  const tilt = e => {
    if (e.pointerId !== stick.id) return;
    const r = $('stick').getBoundingClientRect();
    stick.steer = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * 0.36)));
    $('knob').style.transform = `translateX(${stick.steer * r.width * 0.3}px)`;
  };
  $('stick').addEventListener('pointerdown', e => { e.preventDefault(); stick.id = e.pointerId; $('stick').setPointerCapture(e.pointerId); tilt(e); });
  $('stick').addEventListener('pointermove', tilt);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    $('stick').addEventListener(ev, e => { if (e.pointerId === stick.id) { stick.id = null; stick.steer = 0; $('knob').style.transform = ''; } });
  const KEYS = { KeyW: 'pedal', ArrowUp: 'pedal', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  addEventListener('keydown', e => { if (KEYS[e.code] && e.target.tagName !== 'INPUT') held.add(KEYS[e.code]); });
  addEventListener('keyup', e => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());
  $('btn-top').onclick = () => { above = !above; $('btn-top').textContent = above ? 'Torna in strada' : "Vista dall'alto"; };
  $('btn-quality').onclick = () => {
    sharp = !sharp;
    try { localStorage.setItem(QUALITY, sharp ? 'alta' : 'normale'); } catch {}
    if (tileset) quality();
  };
  $('btn-view').onclick = () => {
    behind = !behind;
    $('btn-view').textContent = behind ? 'Visuale: dietro' : 'Visuale: manubrio';
  };
  $('btn-home').onclick = () => { if (viewer && tileset) home(); };
  $('btn-key').onclick = () => { save(''); location.reload(); };
  $('form').onsubmit = e => {
    e.preventDefault();
    const key = $('key').value.trim();
    if (!key) return;
    save(key);
    start(key);
  };
  if (load()) start(load());
})();
