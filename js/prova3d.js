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

  const bike = { ...START, speed: 0, ground: null, rejected: 0 };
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

  // Quota del terreno fotografato nel punto di partenza
  async function home() {
    Object.assign(bike, START, { speed: 0, ground: null, rejected: 0 });
    look(250);        // prima si guarda la zona, così le tessere vengono caricate
    say('Cerco la strada…');
    const at = Cesium.Cartographic.fromDegrees(bike.lon, bike.lat);
    try {
      const [p] = await viewer.scene.sampleHeightMostDetailed([at]);
      if (Number.isFinite(p.height)) bike.ground = p.height;
    } catch {}
    say(bike.ground === null ? 'Qui non trovo superfici 3D: prova "Vista dall\'alto" per vedere se Udine è coperta.' : '');
  }

  function look(height) {
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(bike.lon, bike.lat, (bike.ground ?? 160) + height),
      orientation: { heading: bike.heading, pitch: height > 10 ? -1.2 : -0.02, roll: 0 },
    });
  }

  function step(dt) {
    const turn = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) + stick.steer;
    if (held.has('pedal')) bike.speed = Math.min(6, bike.speed + 1.6 * dt);
    else bike.speed = Math.max(0, bike.speed - 0.5 * dt);
    if (held.has('brake')) bike.speed = Math.max(0, bike.speed - 5 * dt);
    bike.heading += turn * dt * Math.min(1.4, bike.speed * 0.5 + 0.5);
    const d = bike.speed * dt;
    bike.lat += Math.cos(bike.heading) * d / 111132;
    bike.lon += Math.sin(bike.heading) * d / (111320 * Math.cos(bike.lat * Math.PI / 180));
    if (!above && bike.speed > 0) {
      const h = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(bike.lon, bike.lat));
      if (h !== undefined) {
        // tetti, portici e chiome non sono la strada: i salti bruschi si ignorano
        if (bike.ground === null) say('');
        if (bike.ground === null || Math.abs(h - bike.ground) < 0.8) { bike.ground = h; bike.rejected = 0; }
        else if (h < bike.ground && (bike.rejected += dt) > 1.5) { bike.ground = h; bike.rejected = 0; }
      }
    }
    look(above ? 250 : EYE);
    $('speed').textContent = Math.round(bike.speed * 3.6);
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
