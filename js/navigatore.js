// Il navigatore (in prova: friuli.html?prova=navigatore): si sceglie una meta, per nome o
// toccando la carta, e la si raggiunge seguendo la linea sulla strada, con le svolte, i
// chilometri che mancano e il ricalcolo quando si sbaglia. Il calcolo sta in js/percorso.js.
// Tutto qui è nelle coordinate della carta.
import * as THREE from '../vendor/three.module.min.js';
import { creaGrafo, svolte } from './percorso.js';
import { LUOGHI, STAZIONI } from './luogo.js';

const BLU = '#1668ff';
const FUORI = 45;                 // metri dal percorso oltre i quali si è sbagliato strada
const ARRIVATO = 30;
// km/h di un'andatura normale, per il tempo quando si è fermi
const ANDATURA = { bici: 18, piedi: 5, auto: 45, motostrada: 50, motocross: 30, corriera: 35, babbo: 30, treno: 70 };

const senzaAccenti = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const km = m => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0).replace('.', ',')} km`;
const tempo = min => min < 60 ? `${Math.max(1, Math.round(min))} min` : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
const el = (tag, proprieta, ...figli) => {
  const e = Object.assign(document.createElement(tag), proprieta);
  e.append(...figli);
  return e;
};

// mete, posto: solo per la base nuova (js/prova-mappa.js), che ha le sue mete e non ha la carta del Friuli
export function creaNavigatore({ scene, R, xy, unica, unpack, stato, avviso, apriCarta, mete, posto }) {
  document.head.append(el('style', { textContent: `
    #nav { position: fixed; left: max(10px, var(--bordo-left, env(safe-area-inset-left))); top: 214px; z-index: 2; display: flex; gap: 10px; align-items: center; max-width: min(330px, 64vw); padding: 7px 10px; }
    #tools #btn-nav { display: block !important; }
    /* gli avvisi (urti, arrivo…) stanno sotto il pannello, non sopra */
    body:has(#nav:not([hidden])) #toast { top: var(--sotto-nav, 340px); }
    #nav b { font-size: 30px; color: ${BLU}; line-height: 1; }
    #nav div { font-size: 14px; font-weight: 700; line-height: 1.25; }
    #nav small { display: block; font-weight: 400; color: #555; }
    #nav button { padding: 4px 9px; background: #eef0f3; }
    /* di traverso sta in alto, accanto al contachilometri: sotto c'è la leva */
    @media (orientation: landscape) and (max-height: 500px) { #nav { left: calc(max(10px, var(--bordo-left, env(safe-area-inset-left))) + 182px); top: max(10px, var(--bordo-top, env(safe-area-inset-top))); max-width: 270px; } }
    #cerca { position: fixed; inset: 0; background: #0007; z-index: 6; display: flex; justify-content: center; align-items: flex-start; padding: max(14px, env(safe-area-inset-top)) 14px 14px; }
    #cerca .card { max-height: 80%; gap: 8px; }
    #cerca input { font: inherit; font-size: 17px; border: 0; border-radius: 10px; padding: 10px 12px; background: #eef0f3; user-select: text; -webkit-user-select: text; }
    #cerca ul { list-style: none; padding: 0; overflow-y: auto; touch-action: pan-y; min-height: 0; flex: 1 1 auto; -webkit-overflow-scrolling: touch; }
    #cerca li button { display: block; width: 100%; text-align: left; border-bottom: 1px solid #eee; border-radius: 0; padding: 9px 6px; }
    #cerca li small { display: block; color: #777; }
    #scelta { position: fixed; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 6; display: flex; gap: 8px; white-space: nowrap; }
  ` }));

  // ---- a schermo
  const freccia = el('b', {}), riga = el('span', {}), sotto = el('small', {}), stop = el('button', { type: 'button', textContent: '✕', title: 'Chiudi il navigatore' });
  const pannello = el('div', { id: 'nav', className: 'panel', hidden: true }, freccia, el('div', {}, riga, sotto), stop);
  const campo = el('input', { type: 'search', placeholder: 'Via, piazza, paese…', autocomplete: 'off', enterKeyHint: 'search' });
  const lista = el('ul', {});
  const sullaCarta = el('button', { type: 'button', textContent: '🗺️ Scegli sulla carta' }), chiudi = el('button', { type: 'button', className: 'primary', textContent: 'Chiudi' });
  sullaCarta.style.background = '#eef0f3';
  const cerca = el('div', { id: 'cerca', hidden: true }, el('div', { className: 'card' }, el('strong', { textContent: 'Dove vuoi andare?' }), campo, lista, sullaCarta, chiudi));
  const vaiLi = el('button', { type: 'button', className: 'primary', textContent: '🧭 Portami lì' });
  const saltaLi = el('button', { type: 'button', textContent: 'Vai subito' }), no = el('button', { type: 'button', textContent: '✕' });
  const scelta = el('div', { id: 'scelta', className: 'panel', hidden: true }, vaiLi, saltaLi, no);
  const bottone = el('button', { type: 'button', id: 'btn-nav', textContent: '🧭 Naviga' });
  if (posto) posto.append(bottone);
  else document.getElementById('btn-menu').before(bottone);
  document.body.append(pannello, cerca, scelta);
  // il pannello cambia altezza con la lunghezza delle vie: gli avvisi lo seguono
  new ResizeObserver(() => {
    if (!pannello.hidden) document.body.style.setProperty('--sotto-nav', `${Math.ceil(pannello.getBoundingClientRect().bottom) + 8}px`);
  }).observe(pannello);
  // scrivendo non si guida
  for (const tipo of ['keydown', 'keyup']) cerca.addEventListener(tipo, e => { e.stopPropagation(); if (e.code === 'Escape') cerca.hidden = true; });

  // ---- le mete
  const lonLat = (lon, lat) => { const [x, z] = xy(lon, lat); return { x, z }; };
  const fisse = mete || [
    ...Object.entries(LUOGHI).flatMap(([id, l]) => [
      { nome: l.nome, dove: 'Città', ...lonLat(l.lon, l.lat) },
      ...l.luoghi.map(([nome, lon, lat]) => ({ nome, dove: l.nome, ...lonLat(lon, lat) })),
      ...(STAZIONI[id] || []).map(([nome, lon, lat]) => ({ nome, dove: `${l.nome} · treno`, ...lonLat(lon, lat) })),
    ]),
    ...R.places.map(([nome, x, z]) => ({ nome, dove: 'Paese', x, z })),
  ];
  // le vie ci sono solo per la città caricata
  let vie = [], vieDi = null;
  function vieCitta() {
    const citta = unica?.stato.citta || null;
    if (citta === vieDi) return vie;
    vieDi = citta;
    if (!citta) return vie = [];
    const per = new Map();
    for (const r of citta.roads) {
      const nome = citta.names[r.name];
      if (!nome) continue;
      if (!per.has(nome)) per.set(nome, []);
      for (let i = 0; i < r.pts.length; i += 2) per.get(nome).push([r.pts[i], r.pts[i + 1]]);
    }
    const { gruppo } = unica.stato, dove = LUOGHI[unica.id].nome;
    return vie = [...per].map(([nome, punti]) => {
      // il punto della via più vicino al suo centro
      const cx = punti.reduce((s, p) => s + p[0], 0) / punti.length, cz = punti.reduce((s, p) => s + p[1], 0) / punti.length;
      const [x, z] = punti.reduce((a, b) => Math.hypot(b[0] - cx, b[1] - cz) < Math.hypot(a[0] - cx, a[1] - cz) ? b : a);
      return { nome, dove, x: gruppo.position.x + x * gruppo.scale.x, z: gruppo.position.z + z };
    });
  }
  function elenca() {
    const parole = senzaAccenti(campo.value.trim()).split(/\s+/).filter(Boolean), qui = stato();
    const va = m => { const t = senzaAccenti(`${m.nome} ${m.dove}`); return parole.every(p => t.includes(p)); };
    let trovate = [...vieCitta(), ...fisse];
    trovate = parole.length ? trovate.filter(va) : mete || fisse.filter(m => m.dove === 'Città');
    const lontano = m => Math.hypot(m.x - qui.x, m.z - qui.z);
    trovate.sort((a, b) => lontano(a) - lontano(b));
    lista.replaceChildren(...trovate.slice(0, 40).map(m => {
      const b = el('button', { type: 'button' }, m.nome, el('small', { textContent: `${m.dove} · ${km(lontano(m))}` }));
      b.onclick = () => { cerca.hidden = true; campo.blur(); vai(m.x, m.z, m.nome); };
      return el('li', {}, b);
    }));
    if (!trovate.length) lista.append(el('li', { textContent: 'Niente con questo nome. Le vie si trovano quando sei nella loro città.' }));
  }
  campo.oninput = elenca;
  bottone.onclick = () => { bottone.blur(); cerca.hidden = false; campo.value = ''; elenca(); lista.scrollTop = 0; };
  chiudi.onclick = () => { cerca.hidden = true; campo.blur(); };
  sullaCarta.onclick = () => { cerca.hidden = true; apriCarta(); };

  // ---- il grafo: si costruisce alla prima meta, e la città si cambia quando cambia
  let grafo = null, cittaNelGrafo;
  // le strade in galleria la carta non le ha (tools/build_gallerie.py): per il calcolo servono
  let gallerie = mete ? [] : null;
  if (!mete) fetch('data/gallerie.json').then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(j => { gallerie = j.roads; }).catch(e => { console.warn(e); gallerie = []; });
  function prepara() {
    if (!grafo) {
      grafo = creaGrafo();
      grafo.carta([...R.roads.map(([tipo, nome, a]) => ({ p: unpack(a), tipo, nome: R.names[nome] || '', citta: false })),
        ...gallerie.map(([tipo, nome, a]) => ({ p: unpack(a), tipo, nome, citta: false, piano: true }))]);
      cittaNelGrafo = null;
    }
    const citta = unica?.stato.citta || null;
    if (citta === cittaNelGrafo) return false;
    cittaNelGrafo = citta;
    let linee = null;
    if (citta) {
      const { gruppo } = unica.stato, ox = gruppo.position.x, oz = gruppo.position.z, k = gruppo.scale.x;
      linee = citta.roads.map(r => {
        const p = new Float64Array(r.pts.length);
        for (let i = 0; i < p.length; i += 2) { p[i] = ox + r.pts[i] * k; p[i + 1] = oz + r.pts[i + 1]; }
        return { p, tipo: r.type, nome: citta.names[r.name] || '', citta: true, piano: !!r.bridge || r.type === 0 };
      });
    }
    grafo.citta(linee);
    return true;
  }

  // ---- la linea sulla strada e il segno sulla meta
  const materiale = new THREE.MeshBasicMaterial({ color: BLU, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
  const linea = new THREE.Mesh(new THREE.BufferGeometry(), materiale);
  linea.frustumCulled = false;
  linea.renderOrder = 2;
  const segno = new THREE.Group();
  const paloMat = new THREE.MeshBasicMaterial({ color: '#e0103a', fog: false });
  segno.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 60, 6).translate(0, 30, 0), paloMat),
    new THREE.Mesh(new THREE.ConeGeometry(5, 11, 12).rotateX(Math.PI).translate(0, 66, 0), paloMat));
  linea.visible = segno.visible = false;
  scene.add(linea, segno);
  // quota della strada in un punto della carta
  function quota(x, z) {
    if (unica?.sopra(x, z)) {
      const { citta, gruppo } = unica.stato;
      return gruppo.position.y + citta.height((x - gruppo.position.x) / gruppo.scale.x, z - gruppo.position.z) + 0.45;
    }
    return R.ground(x, z) + 1.05;
  }

  let meta = null, punti = null, strada = null, curve = [], qui = 0, lungoQui = 0;
  let disegnatoDa = null, daFare = 0, fuoriDa = 0, ricalcolato = 0;

  function disegna(s) {
    disegnatoDa = s;
    const v = [];
    let i = 1;
    while (i < punti.length - 1 && strada[i] < s - 40) i++;
    for (; i < punti.length && strada[i - 1] < s + 1400; i++) {
      const a = punti[i - 1], b = punti[i], L = strada[i] - strada[i - 1];
      if (L < 0.2) continue;
      const sx = -(b.z - a.z) / L * 0.6, sz = (b.x - a.x) / L * 0.6, n = Math.ceil(L / 8);
      for (let j = 0; j < n; j++) {
        const x = a.x + (b.x - a.x) * j / n, z = a.z + (b.z - a.z) * j / n, X = a.x + (b.x - a.x) * (j + 1) / n, Z = a.z + (b.z - a.z) * (j + 1) / n;
        const y = quota(x, z), Y = quota(X, Z);
        v.push(x - sx, y, z - sz, X - sx, Y, Z - sz, X + sx, Y, Z + sz, x - sx, y, z - sz, X + sx, Y, Z + sz, x + sx, y, z + sz);
      }
    }
    // i punti si scrivono rispetto al primo: lontano dall'origine sennò la linea tremerebbe
    const [ox, oz] = v.length ? [v[0], v[2]] : [0, 0];
    for (let j = 0; j < v.length; j += 3) { v[j] -= ox; v[j + 2] -= oz; }
    linea.geometry.dispose();
    linea.geometry = new THREE.BufferGeometry();
    linea.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    linea.position.set(ox, 0, oz);
  }

  function calcola() {
    const me = stato();
    prepara();
    punti = grafo.cerca(me.x, me.z, meta.x, meta.z, me.mezzo);
    profiloDi = me.mezzo;
    ricalcolato = performance.now();
    fuoriDa = 0;
    disegnatoDa = null;
    qui = 1; lungoQui = 0;
    if (!punti) return;
    strada = [0];
    for (let i = 1; i < punti.length; i++) strada.push(strada[i - 1] + Math.hypot(punti[i].x - punti[i - 1].x, punti[i].z - punti[i - 1].z));
    curve = svolte(punti, strada);
  }
  let profiloDi = null;

  function vai(x, z, nome = 'Meta') {
    meta = { x, z, nome };
    bottone.setAttribute('aria-pressed', 'true');
    pannello.hidden = false;
    freccia.textContent = '🧭';
    riga.textContent = 'Calcolo il percorso…';
    sotto.textContent = nome;
    punti = null;
    daFare = 0.05;                      // un fotogramma per scriverlo a schermo
  }
  function fine() {
    meta = punti = null;
    pannello.hidden = true;
    linea.visible = segno.visible = false;
    bottone.removeAttribute('aria-pressed');
  }
  stop.onclick = fine;

  // il punto del percorso più vicino: cercato avanti a dove si era, o dappertutto
  function segui(x, z, tutto) {
    let meglio = Infinity, dove = qui, s = lungoQui;
    for (let i = Math.max(1, tutto ? 1 : qui - 3); i < punti.length; i++) {
      if (!tutto && strada[i - 1] > lungoQui + 300) break;
      const a = punti[i - 1], b = punti[i], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L));
      const d = Math.hypot(a.x + t * dx - x, a.z + t * dz - z);
      if (d < meglio) { meglio = d; dove = i; s = strada[i - 1] + t * (strada[i] - strada[i - 1]); }
    }
    return { d: meglio, i: dove, s };
  }

  let passo = 0;
  function aggiorna(dt) {
    if (!meta) return;
    if (daFare > 0 && (daFare -= dt) <= 0) {
      if (!gallerie) daFare = 0.1; else calcola();
    }
    if (daFare > 0 || (passo += dt) < 0.2) return;
    passo = 0;
    const me = stato(), dritto = Math.hypot(meta.x - me.x, meta.z - me.z);
    const velocita = me.speed > 1.5 ? me.speed : (ANDATURA[me.mezzo] || 45) / 3.6;
    segno.visible = true;
    segno.position.set(meta.x, quota(meta.x, meta.z), meta.z);
    segno.scale.setScalar(Math.max(0.35, Math.min(6, dritto / 600)));
    if (dritto < ARRIVATO && (!me.flies || me.agl < 120)) {
      avviso(`Sei arrivato: ${meta.nome}`, 4000);
      return fine();
    }
    // in volo e in treno le strade non servono: si indica la direzione
    if (me.flies || me.binario) {
      linea.visible = false;
      punti = null;
      const g = Math.atan2(meta.x - me.x, meta.z - me.z) - me.heading;
      const a = Math.atan2(Math.sin(g), Math.cos(g));        // positivo: a sinistra
      freccia.textContent = ['⬇', '➡', '↗', '⬆', '↖', '⬅', '⬇'][Math.round(a / (Math.PI / 3)) + 3];
      riga.textContent = `${km(dritto)} in linea d'aria`;
      sotto.textContent = `${meta.nome}${me.speed > 1.5 ? ` · ${tempo(dritto / me.speed / 60)}` : ''}`;
      return;
    }
    // la città è arrivata (o se n'è andata), si è cambiato mezzo, o non c'è ancora il percorso
    if (!punti || profiloDi !== me.mezzo || (unica?.stato.citta || null) !== cittaNelGrafo) {
      if (performance.now() - ricalcolato > 2000) calcola();
      if (!punti) { freccia.textContent = '❔'; riga.textContent = 'Nessuna strada da qui'; sotto.textContent = `${meta.nome} · ${km(dritto)}`; linea.visible = false; return; }
    }
    let p = segui(me.x, me.z);
    if (p.d > FUORI) p = segui(me.x, me.z, true);
    if (p.d > FUORI) {
      // lontani dalla strada: se si sta andando, dopo un attimo si ricalcola
      fuoriDa ||= performance.now();
      const inizio = p.s < 5 && me.speed < 1;
      if (!inizio && performance.now() - fuoriDa > 1500 && performance.now() - ricalcolato > 4000) { calcola(); return; }
    } else fuoriDa = 0;
    qui = p.i; lungoQui = p.s;
    linea.visible = true;
    if (disegnatoDa === null || Math.abs(p.s - disegnatoDa) > 60) disegna(p.s);

    const totale = strada[strada.length - 1], fino = punti[punti.length - 1];
    const coda = Math.hypot(meta.x - fino.x, meta.z - fino.z);       // dalla strada alla meta
    const resta = totale - p.s + coda;
    if (totale - p.s < ARRIVATO && coda > ARRIVATO) {
      freccia.textContent = '📍';
      riga.textContent = `La meta è a ${km(dritto)}`;
      sotto.textContent = `${meta.nome} · fuori strada`;
      return;
    }
    if (resta < ARRIVATO) { avviso(`Sei arrivato: ${meta.nome}`, 4000); return fine(); }
    // il percorso comincia alle spalle
    const k = punti.findIndex((_, i) => strada[i] > p.s + 25), davanti = punti[k < 0 ? punti.length - 1 : k];
    const giro = Math.atan2(davanti.x - me.x, davanti.z - me.z) - me.heading;
    const c = curve.find(c => c.s > p.s + 8);
    if (Math.cos(giro) < -0.6 && Math.hypot(davanti.x - me.x, davanti.z - me.z) > 8) {
      freccia.textContent = '↩';
      riga.textContent = 'Voltati: la strada è dietro di te';
    } else if (c) {
      const d = c.s - p.s;
      freccia.textContent = d > 600 ? '⬆' : c.freccia;
      riga.textContent = d > 600 ? `Vai avanti per ${km(d)}` : `Fra ${km(d)} ${c.testo}${c.via ? ` in ${c.via}` : ''}`;
    } else {
      freccia.textContent = '⬆';
      riga.textContent = `Arrivo fra ${km(resta)}`;
    }
    sotto.textContent = `${meta.nome} · ${km(resta)} · ${tempo(resta / velocita / 60)}`;
  }

  // ---- sulle mappe: "in" porta un punto della carta sulla tela
  function sullaMappa(g, inTela, largo) {
    if (!meta) return;
    g.save();
    g.lineCap = g.lineJoin = 'round';
    if (punti) {
      g.strokeStyle = BLU; g.lineWidth = largo;
      g.beginPath();
      g.moveTo(...inTela(punti[0].x, punti[0].z));
      for (const p of punti) g.lineTo(...inTela(p.x, p.z));
      g.stroke();
    }
    const [x, y] = inTela(meta.x, meta.z);
    g.fillStyle = '#e0103a'; g.strokeStyle = '#fff'; g.lineWidth = largo / 2;
    g.beginPath(); g.arc(x, y, largo * 1.3, 0, 7); g.fill(); g.stroke();
    g.restore();
  }

  // ---- toccando la carta grande: ci si fa portare, o ci si va subito come prima
  function tocco(x, z, subito) {
    const vicino = fisse.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a);
    const nome = Math.hypot(vicino.x - x, vicino.z - z) < 1500 ? vicino.nome : 'Punto sulla carta';
    scelta.hidden = false;
    vaiLi.onclick = () => { scelta.hidden = true; apriCarta(); vai(x, z, nome); };
    saltaLi.onclick = () => { scelta.hidden = true; subito(); };
    no.onclick = () => { scelta.hidden = true; };
  }

  return {
    vai, fine, aggiorna, sullaMappa, tocco,
    chiudiScelta: () => { scelta.hidden = true; },
    get aperto() { return !cerca.hidden; },
    get stato() { return { meta, punti, curve, testo: riga.textContent, sotto: sotto.textContent }; },
  };
}
