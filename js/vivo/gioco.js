// Il mondo vivo: lega interazioni, missioni, mezzi lasciati per strada e personaggi alla città
// in memoria. Gli oggetti a schermo si rifanno da capo ogni volta che la città torna (streaming):
// lo stato sta solo nelle missioni e nel salvataggio, non nelle mesh.
import { quotaPiedi } from '../piedi.js';
import * as THREE from '../../vendor/three.module.min.js';
import { modelloAuto } from '../auto.js';
import { saluta } from '../passanti.js';
import { Interazioni } from './interazioni.js';
import { Missioni } from './missioni.js';
import { MISSIONI } from './missioni-dati.js';
import { areaDi } from './config.js';
import { posa, portiera } from './mondo.js';
import { creaUI } from './ui.js';

// i mezzi che si possono lasciare per strada, con il loro ingombro (centri lungo il mezzo, raggio)
const LASCIABILI = { auto: [[1.1, -1.1], 0.95], motostrada: [[0.5, -0.5], 0.45], motocross: [[0.5, -0.5], 0.45], bici: [[0.4, -0.4], 0.35], babbo: [[0.4, -0.4], 0.55] };
const FERMO = 0.6;                       // m/s: sotto, si può scendere

export function creaVivo({ unica, mezzo, ride, monta, avviso = () => {}, deposito = globalThis.localStorage }) {
  const missioni = new Missioni(MISSIONI, deposito);
  const cose = new Interazioni();
  const ui = creaUI({ premuto: () => usa() });
  let area = null, citta = null, gruppo = null, radice = null, punti = null;
  let guida = null;                      // 'missione' o il tipo del mezzo proprio da cui si scende e sale
  let lasciato = null;                   // il mezzo proprio rimasto per strada: { tipo, x, z, h, obj }
  let auto = null, pacco = null, cerchio = null, faro = null, segni = {};
  let passaggio = null;                  // salita o discesa in corso
  let scelta = null, sosta = 0, ultimo = null, ultimoMezzo = null, ora = 0, debug = null;
  let acceso = true;

  const suolo = (x, z) => quotaPiedi(citta, x, z);

  // ---- oggetti a schermo
  const cartello = segno => {
    const tela = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const g = tela.getContext('2d');
    g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
    g.fillStyle = '#14181f'; g.font = '900 42px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(segno, 32, 35);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(tela), depthWrite: false }));
    s.scale.setScalar(0.45);
    radice.add(s);
    return s;
  };

  function costruisci() {
    punti = {};
    for (const [nome, p] of Object.entries(area.punti)) {
      const q = posa(citta, p);
      if (!q) { console.warn('mondo vivo: punto non percorribile', nome); punti = null; return; }
      punti[nome] = { ...q, raggio: p.raggio };
    }
    // l'auto aspetta sul bordo della sua via
    const a = punti.auto, q = citta.nearestRoad(a.x, a.z, 5);
    const lato = q ? Math.max(0, q.road.w / 2 - 1.2) : 0;
    a.x -= Math.cos(a.h) * lato; a.z += Math.sin(a.h) * lato;
    for (const nome of ['nadia', 'bruno']) punti[nome].h = Math.atan2(a.x - punti[nome].x, a.z - punti[nome].z);
    radice = new THREE.Group();
    radice.name = 'vivo';
    gruppo.add(radice);

    auto = modelloAuto().root;          // la stessa auto che poi si guida: stesso colore
    senzaGuidatore(auto);
    radice.add(auto);

    pacco = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.35), new THREE.MeshLambertMaterial({ color: '#b98a55' }));
    const nastro = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.31, 0.07), new THREE.MeshLambertMaterial({ color: '#c8102e' }));
    pacco.add(nastro);
    pacco.position.set(punti.pacco.x, suolo(punti.pacco.x, punti.pacco.z) + 0.16, punti.pacco.z);
    pacco.castShadow = true;
    radice.add(pacco);

    // l'area di sosta: un anello appoggiato al terreno
    const s = punti.sosta, anello = new THREE.RingGeometry(s.raggio - 0.45, s.raggio, 72).rotateX(-Math.PI / 2);
    const p = anello.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, s.x + p.getX(i), suolo(s.x + p.getX(i), s.z + p.getZ(i)) + 0.12, s.z + p.getZ(i));
    cerchio = new THREE.Mesh(anello, new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    radice.add(cerchio);

    faro = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 10, 1, true).translate(0, 17, 0),
      new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    radice.add(faro);
    segni = { nadia: cartello('!'), bruno: cartello('?') };
    interazioni();
  }

  function senzaGuidatore(mezzo) {
    const chi = [];
    mezzo.traverse(o => { if (o.userData.guidatore) chi.push(o); });
    for (const o of chi) o.removeFromParent();
  }

  function smonta() {
    ui.nascondi();
    cose.svuota();
    if (radice) {
      radice.removeFromParent();
      lasciato?.obj.removeFromParent();           // la copia del mezzo divide geometrie con l'originale: non si buttano
      radice.traverse(o => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
      });
    }
    radice = punti = auto = pacco = cerchio = faro = passaggio = scelta = null;
    lasciato = null;
    guida = null;
    segni = {};
  }

  // ---- dove sta l'auto della missione
  const autoQui = () => guida === 'missione' ? ride() : missioni.dati.mondo.auto || punti.auto;
  const posaAuto = () => {
    const a = autoQui();
    return { x: a.x, z: a.z, h: a.h ?? a.heading };
  };
  const inSosta = a => Math.hypot(a.x - punti.sosta.x, a.z - punti.sosta.z) <= punti.sosta.raggio;
  const passo = () => missioni.attiva ? missioni.scheda(missioni.attiva.id).passo : -1;
  const autoAperta = () => {
    const st = missioni.stato('giro-udine');
    return st === 'COMPLETED' || st === 'ACTIVE' && passo() >= 1;
  };

  // ---- salire e scendere: un passo fino alla portiera, la posa, poi si cambia mezzo
  const figura = () => ride().figura;
  function salita(tipo, dove, quale) {
    const r = ride(), da = { x: r.x, z: r.z };
    const porta = portiera(citta, dove.x, dove.z, dove.h) || da;
    const h = Math.atan2(dove.x - porta.x, dove.z - porta.z);
    let seduto = false;
    passaggio = {
      t: 0, dura: 1.5,
      muovi(t) {
        const k = Math.min(1, t / 0.55);
        if (t < 0.6) r.place(da.x + (porta.x - da.x) * k, da.z + (porta.z - da.z) * k, h);
        else if (!seduto) seduto = true, figura()?.stato?.('enterVehicle'), figura()?.finito();
        else figura()?.finito();
      },
      fine() {
        const f = figura();
        if (f?.stati) f.stati.seduto = false, f.stati.azione = null;
        monta(tipo, dove.x, dove.z, dove.h);
        guida = quale;
        if (quale !== 'missione' && lasciato) lasciato.obj.removeFromParent(), lasciato = null;
        if (quale === 'missione') missioni.evento('sali', 'auto');
      },
    };
  }

  function discesa() {
    const r = ride(), tipo = mezzo(), dove = { x: r.x, z: r.z, h: r.heading };
    const porta = portiera(citta, dove.x, dove.z, dove.h, tipo === 'auto' ? 1.75 : 0.9);
    if (!porta) return avviso('Qui non si riesce a scendere: spostati un poco');
    const quale = guida === 'missione' ? 'missione' : tipo;
    if (quale === 'missione') {
      missioni.dati.mondo.auto = dove;
    } else {
      lasciato?.obj.removeFromParent();
      const obj = r.object.clone(true);
      obj.traverse(o => { o.visible = true; });
      senzaGuidatore(obj);                    // si è scesi: il mezzo resta vuoto
      gruppo.add(obj);
      lasciato = { tipo, ...dove, obj };
    }
    guida = null;
    const verso = Math.atan2(porta.x - dove.x, porta.z - dove.z);
    monta('piedi', dove.x, dove.z, verso);
    let alzato = false;
    passaggio = {
      t: 0, dura: 1.2,
      muovi(t) {
        const f = figura();
        if (!alzato && f?.stati) alzato = true, f.stati.seduto = true, f.stato('exitVehicle');
        const k = Math.max(0, Math.min(1, (t - 0.45) / 0.6));
        ride().place(dove.x + (porta.x - dove.x) * k, dove.z + (porta.z - dove.z) * k, verso);
      },
      fine() {
        const f = figura();
        if (f?.stati) f.stati.seduto = false, f.stati.azione = null;
        ride().place(porta.x, porta.z, verso);
        if (quale === 'missione') {
          if (inSosta(dove)) missioni.evento('parcheggia', 'sosta'), missioni.evento('scendi', 'sosta');
          else if (missioni.obiettivo()?.id === 'scendi') missioni.torna('parcheggia');
        }
        missioni.salva();
      },
    };
  }

  // ---- le cose con cui si interagisce
  function interazioni() {
    const aPiedi = () => mezzo() === 'piedi';
    const da = MISSIONI[0];
    cose.aggiungi({
      id: 'nadia', tipo: 'personaggio', dove: () => punti.nadia, raggio: 2.6, priorita: 2, disponibile: aPiedi,
      etichetta: () => `Parla con ${da.personaggi.nadia.nome}`, missione: da.id,
      azione: () => {
        const nome = da.personaggi.nadia.nome, st = missioni.stato(da.id);
        if (st === 'AVAILABLE' || st === 'FAILED')
          ui.dialogo(nome, da.dialogo, [{ testo: 'Non ora' }, { testo: 'Accetto', si: true, fai: () => missioni.avvia(da.id) }]);
        else if (st === 'ACTIVE')
          ui.dialogo(nome, `Ti aspetta Bruno. ${missioni.obiettivo().testo}.`, [{ testo: 'Vado', si: true },
            { testo: 'Lascio perdere', fai: () => missioni.fallisci('abbandonata') }]);
        else ui.dialogo(nome, 'Grazie ancora per la consegna. Goditi Udine.', [{ testo: 'Mandi', si: true }]);
      },
    });
    cose.aggiungi({
      id: 'pacco', tipo: 'oggetto', dove: () => punti.pacco, raggio: 1.8, priorita: 3, missione: da.id,
      disponibile: () => aPiedi() && missioni.obiettivo()?.id === 'pacco',
      etichetta: () => 'Raccogli il pacco', animazione: 'pickup',
      azione: () => {
        figura()?.stato?.('pickup', 'tavolo');
        passaggio = { t: 0, dura: 1, muovi: () => figura()?.finito(), fine: () => missioni.evento('raccogli', 'pacco') };
      },
    });
    cose.aggiungi({
      id: 'auto', tipo: 'veicolo', dove: posaAuto, raggio: 3.2, priorita: 1, missione: da.id,
      disponibile: () => aPiedi() && autoAperta(), etichetta: () => 'Sali in auto', animazione: 'enterVehicle',
      azione: () => salita('auto', posaAuto(), 'missione'),
    });
    cose.aggiungi({
      id: 'mio', tipo: 'veicolo', dove: () => lasciato, raggio: 2.8, priorita: 1,
      disponibile: () => aPiedi() && !!lasciato, etichetta: () => lasciato.tipo === 'bici' ? 'Risali in bici' : 'Risali sul tuo mezzo',
      azione: () => salita(lasciato.tipo, { x: lasciato.x, z: lasciato.z, h: lasciato.h }, lasciato.tipo),
    });
    cose.aggiungi({
      id: 'scendi', tipo: 'veicolo', dove: ride, raggio: 1, priorita: 0, animazione: 'exitVehicle',
      disponibile: () => !!LASCIABILI[mezzo()] && Math.abs(ride().speed) < FERMO && !ride().air && inArea(),
      etichetta: () => mezzo() === 'bici' ? 'Scendi dalla bici' : 'Scendi', azione: discesa,
    });
    cose.aggiungi({
      id: 'bruno', tipo: 'missione', dove: () => punti.bruno, raggio: 2.6, priorita: 3, missione: da.id,
      disponibile: () => aPiedi() && missioni.obiettivo()?.id === 'consegna', etichetta: () => 'Consegna il pacco', animazione: 'interact',
      azione: () => {
        figura()?.stato?.('interact', 'parla');
        ui.dialogo(da.personaggi.bruno.nome, da.grazie, [{ testo: 'Consegna il pacco', si: true, fai: () => missioni.evento('consegna', 'bruno') }]);
      },
    });
    // i passanti: ci si può salutare
    cose.fornitore(function* (ctx) {
      const t = unica.traffico;
      if (!t?.acceso || mezzo() !== 'piedi') return;
      for (const [i, o] of t.pedoni.entries()) {
        if (!o.vivo || o.coperto || Math.abs(o.x - ctx.x) > 2 || Math.abs(o.z - ctx.z) > 2) continue;
        yield { id: `passante-${i}`, tipo: 'passante', x: o.x, z: o.z, raggio: 1.8, priorita: -1,
          disponibile: () => o.att?.tipo !== 'ascolta', etichetta: () => 'Saluta',
          azione: () => { saluta(o, ride()); figura()?.stato?.('interact', 'saluto'); } };
      }
    });
  }

  const inArea = () => {
    const [x, z] = citta.fromLonLat(...area.centro);
    return Math.hypot(ride().x - x, ride().z - z) < area.raggio;
  };

  missioni.ascolta = (cosa, m) => {
    if (cosa === 'avviata') ui.premio('Missione accettata', m.titolo, 2500);
    else if (cosa === 'completata') ui.premio('Missione completata', `+${m.premio.xp} punti esperienza · +${m.premio.crediti} crediti · in tutto ${missioni.dati.xp} punti e ${missioni.dati.crediti} crediti`, 7000);
    else if (cosa === 'fallita') ui.premio('Missione interrotta', 'Torna da Nadia in Piazza Libertà per riprovare', 4000);
    if (cosa === 'fallita' || cosa === 'avviata') delete missioni.dati.mondo.auto, missioni.salva();
  };

  function usa() {
    if (!scelta || passaggio || ui.aperto) return;
    const c = scelta;
    scelta = null;
    ui.azione(null);
    c.azione();
  }
  const tasto = e => {
    if (e.code === 'KeyE' && !e.repeat && scelta) usa();
  };
  globalThis.addEventListener('keydown', tasto);

  // ---- chi non si attraversa: personaggi e mezzi fermi
  function ostacoli() {
    const out = [];
    const veicolo = (p, tipo) => {
      const [capi, r] = LASCIABILI[tipo];
      for (const k of capi) out.push({ x: p.x + Math.sin(p.h) * k, z: p.z + Math.cos(p.h) * k, r, mezzo: true });
    };
    if (guida !== 'missione') veicolo(posaAuto(), 'auto');
    if (lasciato) veicolo(lasciato, lasciato.tipo);
    for (const nome of ['nadia', 'bruno']) out.push({ ...punti[nome], r: 0.35 });
    return out;
  }

  function urta(r, elenco) {
    const capi = mezzo() === 'piedi' ? [[0], 0.32] : LASCIABILI[mezzo()] || (mezzo() === 'corriera' ? [[4, 0, -4], 1.2] : null);
    if (!capi || r.flies) return;
    let spinto = false;
    for (const o of elenco)
      for (const k of capi[0]) {
        const px = r.x + Math.sin(r.heading) * k, pz = r.z + Math.cos(r.heading) * k;
        const d = Math.hypot(px - o.x, pz - o.z), dentro = capi[1] + o.r - d;
        if (dentro <= 0 || d < 1e-4) continue;
        r.x += (px - o.x) / d * dentro; r.z += (pz - o.z) / d * dentro;
        if (mezzo() !== 'piedi') r.speed *= 0.6;
        spinto = true;
      }
    if (!spinto) return;
    r.collide?.();                                   // mai spinti dentro i muri
    r.object.position.x = r.x; r.object.position.z = r.z;
  }

  const vivo = {
    missioni, cose,
    get blocca() { return !!passaggio || ui.aperto; },
    get acceso() { return acceso; },
    get area() { return area; },
    get punti() { return punti; },
    get guida() { return guida; },
    get lasciato() { return lasciato; },
    get azione() { return scelta; },
    set debug(d) { debug = d; },
    usa,
    attiva(si) { acceso = si; if (!si) { smonta(); citta = gruppo = null; if (unica.traffico) unica.traffico.ospiti = []; if (unica.traffico) unica.traffico.fermi = []; } },
    ricomincia() {
      missioni.ricomincia();
      if (radice) smonta();
      citta = gruppo = null;
    },

    // a ogni fotogramma, dopo che la città si è aggiornata
    aggiorna(dt, { gioco = true } = {}) {
      if (!acceso) return;
      const stato = unica.dentro ? unica.stato : null;
      const nuova = unica.pronta ? unica.stato.citta : null;
      // la città è stata buttata (o ne è arrivata un'altra): si tolgono oggetti e interazioni
      if (citta && citta !== nuova) smonta(), citta = gruppo = null;
      if (!nuova) return ui.nascondi();
      if (!citta) {
        area = areaDi(unica.id);
        if (!area) return ui.nascondi();
        citta = nuova; gruppo = unica.stato.gruppo;
      }
      if (!stato || !gioco) return ui.nascondi();    // fuori città, menu aperto o giro a tempo
      if (!radice) { costruisci(); if (!punti) return; ultimo = null; }
      const r = ride(), tipo = mezzo();
      ora += dt;

      // chi è stato spostato (mappa, menu, "torna in strada") o ha cambiato mezzo dal menu lascia
      // l'auto dove l'aveva parcheggiata
      const saltato = ultimo && Math.hypot(r.x - ultimo.x, r.z - ultimo.z) > 60;
      if (tipo !== ultimoMezzo || saltato) {
        if (passaggio && saltato) passaggio = null;
        if (!passaggio) {
          if (guida === 'missione' && (tipo !== 'auto' || saltato)) guida = null;
          if (lasciato?.tipo === tipo) lasciato.obj.removeFromParent(), lasciato = null;      // è di nuovo sotto: niente doppioni
        }
      }
      if (passaggio) {
        passaggio.t += dt;
        passaggio.muovi(passaggio.t);
        if (passaggio.t >= passaggio.dura) { const p = passaggio; passaggio = null; p.fine(); }
      }
      ultimo = { x: ride().x, z: ride().z };
      ultimoMezzo = mezzo();

      missioni.passa(dt);
      const elenco = ostacoli();
      if (!passaggio) urta(ride(), elenco);

      // parcheggio: fermi nel cerchio con l'auto di Nadia
      const ob = missioni.obiettivo();
      sosta = ob?.id === 'parcheggia' && guida === 'missione' && inSosta(ride()) && Math.abs(ride().speed) < 0.3 ? sosta + dt : 0;
      if (sosta > 0.5) missioni.evento('parcheggia', 'sosta'), missioni.dati.mondo.auto = { x: ride().x, z: ride().z, h: ride().heading }, missioni.salva();

      // oggetti a schermo, secondo lo stato
      const st = missioni.stato('giro-udine');
      auto.visible = guida !== 'missione';
      if (auto.visible) {
        const a = posaAuto();
        auto.position.set(a.x, citta.height(a.x, a.z), a.z);
        auto.rotation.y = a.h;
      }
      pacco.visible = st !== 'COMPLETED' && !(st === 'ACTIVE' && passo() > 0);
      pacco.rotation.y += dt;
      cerchio.visible = st === 'ACTIVE' && ['parcheggia', 'scendi'].includes(missioni.obiettivo().id);
      const dest = st === 'ACTIVE' ? (o => o.punto === 'auto' || o.id === 'scendi' ? null : punti[o.punto])(missioni.obiettivo()) || posaAuto()
        : st === 'AVAILABLE' || st === 'FAILED' ? punti.nadia : null;
      faro.visible = !!dest && st === 'ACTIVE' && missioni.obiettivo().id !== 'scendi' && Math.hypot(dest.x - ride().x, dest.z - ride().z) > 6;
      if (dest) faro.position.set(dest.x, citta.height(dest.x, dest.z), dest.z);
      for (const [nome, s] of Object.entries(segni)) {
        const p = punti[nome];
        s.visible = nome === 'nadia' ? st === 'AVAILABLE' || st === 'FAILED' : missioni.obiettivo()?.id === 'consegna';
        s.position.set(p.x, suolo(p.x, p.z) + 2.25 + Math.sin(ora * 3) * 0.05, p.z);
      }

      // personaggi e mezzi fermi li disegna e li evita il traffico
      const t = unica.traffico;
      if (t) {
        t.fermi = elenco;
        t.ospiti = ['nadia', 'bruno'].map(nome => {
          const p = punti[nome], vicino = Math.hypot(p.x - ride().x, p.z - ride().z) < 5;
          if (vicino) p.h = Math.atan2(ride().x - p.x, ride().z - p.z);
          return { x: p.x, y: suolo(p.x, p.z), z: p.z, h: p.h, figura: MISSIONI[0].personaggi[nome].figura, parla: vicino && ui.aperto };
        });
        if (!t.acceso) t.soloOspiti(unica.camera);
      }

      // il pulsante e il pannello
      scelta = passaggio || ui.aperto ? null : cose.migliore({ x: ride().x, z: ride().z });
      ui.azione(scelta ? scelta.etichetta() : null);
      const qui = ride(), o = missioni.obiettivo();
      let testo = o?.testo;
      if (o?.id === 'parcheggia') testo = guida !== 'missione' ? 'Risali sull’auto di Nadia e va’ in Piazza Primo Maggio' : inSosta(qui) ? 'Fermati dentro il cerchio' : o.testo;
      const titolo = missioni.attiva?.titolo ?? (st === 'COMPLETED' ? null : 'Nuova missione');
      const mostra = titolo && dest && (st === 'ACTIVE' || inArea() && !qui.flies);
      const d = mostra ? Math.hypot(dest.x - qui.x, dest.z - qui.z) : 0;
      ui.pannello(mostra ? {
        titolo, testo: testo ?? 'Parla con Nadia in Piazza Libertà', distanza: Math.round(d / (d > 100 ? 10 : 1)) * (d > 100 ? 10 : 1),
        // freccia rispetto a dove si va: in su = dritto davanti
        angolo: Math.round((qui.heading - Math.atan2(dest.x - qui.x, dest.z - qui.z)) * 10) / 10,
      } : null);
      debug?.disegna({ vivo, citta, ride: qui, traffico: t });
    },

    // i segni sulla minimappa e sulla carta: "dove" porta dalle coordinate della città a quelle della mappa
    sullaMappa(g, dove, r = 6) {
      if (!acceso || !punti) return;
      const st = missioni.stato('giro-udine'), o = missioni.obiettivo();
      const p = st === 'ACTIVE' ? o.punto === 'auto' || o.id === 'scendi' ? posaAuto() : punti[o.punto] : st === 'AVAILABLE' || st === 'FAILED' ? punti.nadia : null;
      if (!p) return;
      let [x, y] = dove(p.x, p.z);
      // fuori dal tondo della minimappa resta sul bordo, nella sua direzione
      if (g.canvas.width === g.canvas.height && g.canvas.width < 400) {
        const c = g.canvas.width / 2, k = Math.min(1, (c - r - 4) / (Math.hypot(x - c, y - c) || 1));
        x = c + (x - c) * k; y = c + (y - c) * k;
      }
      g.save();
      g.fillStyle = '#ffb300'; g.strokeStyle = '#14181f'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, r + 1, 0, 7); g.fill(); g.stroke();
      g.restore();
    },

    distruggi() { globalThis.removeEventListener('keydown', tasto); smonta(); },
  };
  return vivo;
}
