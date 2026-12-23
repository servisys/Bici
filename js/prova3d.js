// Prova: si pedala dentro il 3D fotografico di Google, ricevuto tramite Cesium ion.
// Volutamente separata dal gioco: i dati di Google non vanno mescolati con altre mappe.
(() => {
  const $ = id => document.getElementById(id);
  const STORE = 'cesium-ion-key';
  const START = { lon: 13.23520, lat: 46.06285, heading: 0.7 };      // Piazza Libertà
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

  const bike = { ...START, speed: 0, ground: null, target: null, eye: null, missed: 0, clear: [30, 30, 30] };
  const held = new Set(), stick = { id: null, steer: 0 };
  let viewer, tileset, above = false;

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

  // Quota vista dall'alto: la più bassa fra alcuni punti vicini, per non partire da un tetto o da un albero
  async function fromAbove() {
    const points = [[0, 0]];
    for (let i = 0; i < 8; i++) points.push([Math.sin(i * Math.PI / 4) * 5, Math.cos(i * Math.PI / 4) * 5]);
    try {
      const found = await viewer.scene.sampleHeightMostDetailed(points.map(([x, y]) =>
        Cesium.Cartographic.fromDegrees(bike.lon + x / metresLon(), bike.lat + y / metresLat)));
      const heights = found.map(p => p?.height).filter(Number.isFinite);
      return heights.length ? Math.min(...heights) : null;
    } catch { return null; }
  }

  async function home() {
    Object.assign(bike, START, { speed: 0, ground: null, target: null, eye: null, missed: 0, clear: [30, 30, 30] });
    look(250);        // prima si guarda la zona, così le tessere vengono caricate
    say('Cerco la strada…');
    const h = await fromAbove();
    bike.ground = bike.target = bike.eye = h;
    say(h === null ? 'Qui non trovo superfici 3D: prova "Vista dall\'alto" per vedere se Udine è coperta.' : '');
  }

  let ticks = 0, searching = false;
  function probe() {
    // un raggio ogni due fotogrammi: ognuno costa un disegno in più
    if (++ticks % 2 || above || searching) return;
    if (bike.ground === null || bike.missed > 6) {
      searching = true;
      fromAbove().then(h => {
        if (h !== null) { bike.ground = bike.target = bike.eye = h; say(''); }
        bike.missed = 0; searching = false;
      });
      return;
    }
    const kind = (ticks / 2) % 3, forward = bike.speed > 0 || held.has('pedal');
    if (kind === 0 || !forward) {
      // dal basso: chiome, portici e tetti restano sopra il punto di partenza del raggio
      const hit = ray(bike.ground + 1.3);
      if (!hit) bike.missed++;
      else { bike.missed = 0; if (hit.height - bike.ground < 0.6) bike.target = hit.height; }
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
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(bike.lon, bike.lat, (bike.eye ?? 160) + height),
      orientation: { heading: bike.heading, pitch: height > 10 ? -1.2 : -0.02, roll: 0 },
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
    bike.lat += Math.cos(bike.heading) * d / metresLat;
    bike.lon += Math.sin(bike.heading) * d / metresLon();
    if (bike.ground !== null) {
      // si scende gradualmente, e la vista smorza le gobbe del modello
      bike.ground = bike.target > bike.ground ? bike.target : Math.max(bike.target, bike.ground - 3 * dt);
      bike.eye += (bike.ground - bike.eye) * Math.min(1, dt * 6);
    }
    look(above ? 250 : EYE);
    $('speed').textContent = Math.round(Math.abs(bike.speed) * 3.6);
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
