// Il mondo vivo: lega interazioni, missioni, mezzi lasciati per strada e personaggi alla città
// in memoria. Gli oggetti a schermo si rifanno da capo ogni volta che la città torna (streaming):
// lo stato sta solo nelle missioni e nel salvataggio, non nelle mesh.
import { quotaPiedi } from '../piedi.js';
import * as THREE from '../../vendor/three.module.min.js';
import { modelloAuto } from '../auto.js';
import { PROVA_VIVO } from './prova.js';
import { daRubare, prendi, vesti, NOMI } from '../furto.js';
import { verniceTraffico } from '../traffico-modelli.js';
import { salitaInizia, salitaFase, salitaRiuscita, salitaInterrotta } from './scatola-nera.js';
import { saluta } from '../passanti.js';
import { fondo } from '../guida.js';
import { oggi } from '../meteo.js';
import { Oggetti } from './oggetti.js';
import { fondoIn, aderenza } from './superfici.js';
import { Interazioni } from './interazioni.js';
import { Missioni } from './missioni.js';
import { MISSIONI } from './missioni-dati.js';
import { areaDi } from './config.js';
import { posa, portiera } from './mondo.js';
import { creaUI } from './ui.js';

// i mezzi che si possono lasciare per strada, con il loro ingombro (centri lungo il mezzo, raggio)
const LASCIABILI = { corriera: [[4, 0, -4], 1.2], auto: [[1.1, -1.1], 0.95], motostrada: [[0.5, -0.5], 0.45], motocross: [[0.5, -0.5], 0.45], bici: [[0.4, -0.4], 0.35], babbo: [[0.4, -0.4], 0.55] };
const FERMO = 0.6;                       // m/s: sotto, si può scendere
const MASSE = { piedi: 75, bici: 90, babbo: 190, motocross: 190, motostrada: 260, auto: 1300, corriera: 11000 };

export function creaVivo({ unica, mezzo, ride, monta, avviso = () => {}, deposito = globalThis.localStorage }) {
  const missioni = new Missioni(MISSIONI, deposito);
  const cose = new Interazioni();
  const ui = creaUI({ aiuto: () => aiuto(), premuto: () => usa(), secondo: () => lascia() });
  let area = null, citta = null, gruppo = null, radice = null, punti = null;
  let guida = null;                      // 'missione' o il tipo del mezzo proprio da cui si scende e sale
  let lasciato = null;                   // il mezzo proprio rimasto per strada: { tipo, x, z, h, obj }
  let auto = null, oggetti = null, botta = 0, cerchio = null, faro = null, segni = {};
  let passaggio = null;                  // salita o discesa in corso
  let addosso = null;                    // l'aspetto del mezzo rubato: { ride, vestito, togli }
  const spoglia = () => { addosso?.togli(); addosso = null; };
  const indossa = vestito => { spoglia(); if (vestito) addosso = { ride: ride(), vestito, togli: vesti(ride(), vestito) }; };
  let scelta = null, sosta = 0, ultimo = null, ultimoMezzo = null, ora = 0, debug = null;
  let acceso = true, saliti = null, interrotta = PROVA_VIVO ? salitaInterrotta() : null;

  const suolo = (x, z) => quotaPiedi(citta, x, z);

  // ---- oggetti a schermo
  // il cartello sopra la testa: il nome e il segno, per riconoscerli in mezzo ai passanti
  const cartello = (nome, segno) => {
    const tela = Object.assign(document.createElement('canvas'), { width: 256, height: 80 });
    const g = tela.getContext('2d');
    g.fillStyle = '#ffd34d'; g.beginPath(); g.roundRect(4, 8, 248, 64, 32); g.fill();
    g.fillStyle = '#14181f'; g.font = '900 40px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${nome} ${segno}`, 128, 43);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(tela), depthWrite: false }));
    s.scale.set(1.3, 0.41, 1);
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

    oggetti = new Oggetti(citta, radice, punti, missioni.dati.mondo);
    // il pacco già tirato fuori resta dove era stato lasciato
    const p0 = missioni.dati.mondo.pacco;
    if (p0 && missioni.obiettivo()?.id === 'consegna') oggetti.crea('pacco', 'pacco', { x: p0[0], y: p0[1], z: p0[2] });

    // l'area di sosta: un anello appoggiato al terreno
    const s = punti.sosta, anello = new THREE.RingGeometry(s.raggio - 0.45, s.raggio, 72).rotateX(-Math.PI / 2);
    const p = anello.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, s.x + p.getX(i), suolo(s.x + p.getX(i), s.z + p.getZ(i)) + 0.12, s.z + p.getZ(i));
    cerchio = new THREE.Mesh(anello, new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    radice.add(cerchio);

    faro = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 10, 1, true).translate(0, 17, 0),
      new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    radice.add(faro);
    segni = { nadia: cartello('Nadia', '!'), bruno: cartello('Bruno', '?') };
    interazioniMezzi();
    interazioni();
    oggettiInterazioni();
  }

  // salire, scendere e rubare: ovunque, anche nelle città senza missioni
  function interazioniMezzi() {
    const aPiedi = () => mezzo() === 'piedi';
    cose.aggiungi({
      id: 'mio', tipo: 'veicolo', dove: () => lasciato, raggio: 2.8, priorita: 1,
      disponibile: () => aPiedi() && !!lasciato,
      etichetta: () => lasciato.tipo === 'bici' ? 'Risali in bici' : lasciato.tipo === 'corriera' ? 'Risali sulla corriera' : 'Risali sul tuo mezzo',
      azione: () => salita(lasciato.tipo, { x: lasciato.x, z: lasciato.z, h: lasciato.h }, lasciato.tipo, lasciato.vestito),
    });
    cose.aggiungi({
      id: 'scendi', tipo: 'veicolo', dove: ride, raggio: 1, priorita: 0, animazione: 'exitVehicle',
      disponibile: () => !!LASCIABILI[mezzo()] && Math.abs(ride().speed) < FERMO && !ride().air,
      etichetta: () => mezzo() === 'bici' ? 'Scendi dalla bici' : 'Scendi', azione: discesa,
    });
    cose.fornitore(function* (ctx) {
      if (!aPiedi()) return;
      const p = daRubare(unica.traffico, unica.stato?.world, ctx.x, ctx.z);
      if (!p) return;
      yield { id: 'ruba', tipo: 'veicolo', x: ctx.x, z: ctx.z, raggio: 1, priorita: 0.5,
        etichetta: () => `Ruba ${NOMI[p.tipo]}`, animazione: 'enterVehicle', azione: () => ruba(p) };
    });
  }

  function ruba(preda) {
    if (oggetti?.portato) return avviso('Con le mani occupate non si ruba: prima posa quello che hai');
    const t = unica.traffico, via = prendi(preda, t, citta);
    if (!via) return;
    // fino alla presa il mezzo resta lì, fermo, con il suo aspetto
    const sagoma = via.vestito ? carrozzeriaFerma(via) : null;
    if (sagoma) gruppo.add(sagoma.obj);
    salita(via.come, via, 'rubato', via.vestito, () => {
      sagoma?.via();
      if (via.chi) t?.scende(via.chi);
      avviso(via.chi ? 'Ehi! Il mio mezzo!' : 'Auto presa dalla sosta');
    });
  }

  function carrozzeriaFerma(via) {
    const obj = new THREE.Group(), finto = { model: { root: obj } };
    const togli = vesti(finto, via.vestito);
    obj.position.set(via.x, citta.height(via.x, via.z), via.z);
    obj.rotation.y = via.h;
    return { obj, via: () => { togli(); obj.removeFromParent(); } };
  }

  function senzaGuidatore(mezzo) {
    const chi = [];
    mezzo.traverse(o => { if (o.userData.guidatore) chi.push(o); });
    for (const o of chi) o.removeFromParent();
  }

  function smonta() {
    ui.nascondi();
    if (unica.traffico) unica.traffico.urtabili = false;
    cose.svuota();
    spoglia();
    base = false;
    fondo.k = 1;
    ride()?.figura?.afferra?.('sinistra', null);
    ride()?.figura?.afferra?.('destra', null);
    if (oggetti) oggetti.lascia(), salvaOggetti();
    lasciato?.obj.removeFromParent();             // la copia del mezzo divide geometrie con l'originale: non si buttano
    if (radice) {
      radice.removeFromParent();
      radice.traverse(o => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
      });
    }
    radice = punti = auto = oggetti = cerchio = faro = passaggio = scelta = null;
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
    return st === 'COMPLETED' || st === 'ACTIVE';
  };

  // ---- salire e scendere: un passo fino alla portiera, la posa, poi si cambia mezzo
  const figura = () => ride().figura;
  function salita(tipo, dove, quale, vestito = null, poi = null) {
    if (oggetti?.portato && tipo !== 'auto') return avviso('Qui sopra non si porta niente: prima posa quello che hai in mano');
    const r = ride(), da = { x: r.x, z: r.z };
    const porta = portiera(citta, dove.x, dove.z, dove.h) || da;
    const h = Math.atan2(dove.x - porta.x, dove.z - porta.z);
    let seduto = false;
    salitaInizia();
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
        salitaFase('cambio mezzo');
        spoglia();
        monta(tipo, dove.x, dove.z, dove.h);
        indossa(vestito);
        poi?.();
        guida = quale;
        salitaFase('appena salito');
        saliti = 0;
        if (quale !== 'missione' && lasciato) lasciato.obj.removeFromParent(), lasciato = null;
        if (quale === 'missione') missioni.evento('sali', 'auto');
      },
    };
  }

  function discesa() {
    const r = ride(), tipo = mezzo(), dove = { x: r.x, z: r.z, h: r.heading };
    const porta = portiera(citta, dove.x, dove.z, dove.h, tipo === 'auto' ? 1.75 : tipo === 'corriera' ? 2.2 : 0.9);
    if (!porta) return avviso('Qui non si riesce a scendere: spostati un poco');
    const quale = guida === 'missione' ? 'missione' : tipo;
    if (quale === 'missione') {
      missioni.dati.mondo.auto = dove;
    } else {
      lasciato?.obj.removeFromParent();
      const obj = r.object.clone(true);
      obj.traverse(o => { o.visible = !o.userData.nascosto; });
      senzaGuidatore(obj);                    // si è scesi: il mezzo resta vuoto
      gruppo.add(obj);
      lasciato = { tipo, ...dove, obj, vestito: addosso?.ride === r ? addosso.vestito : null };
    }
    guida = null;
    const verso = Math.atan2(porta.x - dove.x, porta.z - dove.z);
    // la copia lasciata in strada tiene la carrozzeria: la geometria resta sua, al mezzo si toglie
    if (lasciato && addosso?.ride === r) {
      const originale = lasciato.obj.getObjectByName('rubato'), mia = r.model.root.getObjectByName('rubato');
      if (originale && mia) originale.geometry = mia.geometry.clone(), originale.material = verniceTraffico();
    }
    spoglia();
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
        else ui.dialogo(nome, 'Grazie ancora per la consegna. Goditi Udine.',
          [{ testo: 'Mandi', si: true }, { testo: 'Rifai la consegna', fai: () => missioni.rifai(da.id) }]);
      },
    });
    cose.aggiungi({
      id: 'auto', tipo: 'veicolo', dove: posaAuto, raggio: 3.2, priorita: 1, missione: da.id,
      disponibile: () => aPiedi() && autoAperta(), etichetta: () => 'Sali in auto', animazione: 'enterVehicle',
      azione: () => salita('auto', posaAuto(), 'missione'),
    });
    cose.aggiungi({
      id: 'bruno', tipo: 'missione', dove: () => punti.bruno, raggio: 2.6, priorita: 3, missione: da.id,
      disponibile: () => aPiedi() && ['pacco', 'consegna'].includes(missioni.obiettivo()?.id),
      etichetta: () => oggetti.portato === 'pacco' ? 'Consegna il pacco a Bruno' : 'Parla con Bruno', animazione: 'interact',
      azione: () => {
        const nome = da.personaggi.bruno.nome;
        figura()?.stato?.('interact', 'parla');
        if (oggetti.portato !== 'pacco') return ui.dialogo(nome, `${oggetti.portato ? 'Quella non è roba mia. ' : ''}Il mio pacco è nel bagagliaio dell’auto di Nadia: prendilo lì dietro e portamelo.`, [{ testo: 'Vado', si: true }]);
        ui.dialogo(nome, da.grazie, [{ testo: 'Consegna il pacco', si: true, fai: () => {
          // il pacco passa di mano: finisce a terra accanto a Bruno
          const c = oggetti.inMano, p = punti.bruno;
          if (!c) return;
          oggetti.lascia();
          c.x = p.x + Math.sin(p.h) * 0.65; c.z = p.z + Math.cos(p.h) * 0.65; c.y = suolo(c.x, c.z) + 0.3;
          c.prima = { x: c.x, y: c.y, z: c.z, angolo: c.angolo };
          missioni.evento('consegna', 'bruno');
          delete missioni.dati.mondo.pacco;
          missioni.salva();
        } }]);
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

  // ---- oggetti: raccogliere, portare, appoggiare, spingere, aprire
  const bagagliaio = () => {
    const a = posaAuto();
    return { x: a.x - Math.sin(a.h) * 2.4, z: a.z - Math.cos(a.h) * 2.4 };
  };

  function salvaOggetti() {
    oggetti.salva();
    const c = oggetti.corpo('pacco');
    if (c && missioni.obiettivo()?.id === 'consegna') missioni.dati.mondo.pacco = [c.x, oggetti.portato === 'pacco' ? c.y - 0.6 : c.y, c.z];
    missioni.salva();
  }

  function raccogli(id) {
    figura()?.stato?.('pickup', 'tavolo');
    passaggio = { t: 0, dura: 0.7, muovi: () => figura()?.finito(), fine: () => {
      if (!oggetti.raccogli(id)) return;
      if (id === 'pacco') missioni.evento('raccogli', 'pacco');
      salvaOggetti();
    } };
  }

  function lascia() {
    if (!oggetti?.portato || mezzo() !== 'piedi' || passaggio || ui.aperto) return;
    const r = ride(), v = Math.abs(r.speed || 0);
    oggetti.lascia(Math.sin(r.heading) * v, Math.cos(r.heading) * v);
    salvaOggetti();
  }

  function oggettiInterazioni() {
    const aPiedi = () => mezzo() === 'piedi';
    cose.aggiungi({
      id: 'bagagliaio', tipo: 'oggetto', dove: bagagliaio, raggio: 2, priorita: 3, animazione: 'pickup',
      disponibile: () => aPiedi() && oggetti.portato !== 'pacco' && guida !== 'missione' && missioni.obiettivo()?.id === 'pacco',
      etichetta: () => 'Prendi il pacco dal bagagliaio',
      azione: () => {
        if (oggetti.portato) return avviso(`Hai le mani occupate: prima lascia la ${oggetti.nome(oggetti.inMano).toLowerCase()}`);
        const b = bagagliaio();
        oggetti.crea('pacco', 'pacco', { x: b.x, z: b.z, y: suolo(b.x, b.z) + 0.7 });
        raccogli('pacco');
      },
    });
    cose.fornitore(function* (ctx) {
      if (!aPiedi()) return;
      const r = ride();
      if (oggetti.portato) {
        const su = oggetti.piano(r);
        if (su) yield { id: 'appoggia', tipo: 'oggetto', x: ctx.x, z: ctx.z, priorita: 1,
          etichetta: () => `Appoggia: ${oggetti.nome(oggetti.inMano)}`, azione: () => (oggetti.appoggia(su), salvaOggetti()) };
        return;
      }
      for (const c of oggetti.fisica.corpi.values()) {
        const d = Math.hypot(c.x - ctx.x, c.z - ctx.z);
        if (c.statico || d > c.r + 1) continue;
        yield { id: `oggetto-${c.id}`, tipo: 'oggetto', x: c.x, z: c.z, raggio: c.r + 1, priorita: c.tipo === 'pacco' ? 2 : 0,
          etichetta: () => oggetti.portabile(c) ? `Raccogli: ${oggetti.nome(c)}` : `Spingi: ${oggetti.nome(c)}`,
          azione: () => {
            if (oggetti.portabile(c)) return raccogli(c.id);
            figura()?.stato?.('interact', 'porta');
            oggetti.spingi(c.id, ride());
          } };
      }
      for (const p of oggetti.fisica.porte.values()) {
        const [bx, bz] = oggetti.fisica.punta(p, 0);
        yield { id: p.id, tipo: 'porta', x: (p.x + bx) / 2, z: (p.z + bz) / 2, raggio: 1.7, priorita: 0,
          etichetta: () => Math.abs(p.angolo) > 0.4 ? 'Chiudi il cancelletto' : 'Apri il cancelletto',
          azione: () => { figura()?.stato?.('interact'); oggetti.fisica.apri(p.id, Math.abs(p.angolo) <= 0.4, ride()); } };
      }
    });
  }

  // ---- urti con i passanti e col traffico
  function cerchi(r) {
    const capi = mezzo() === 'piedi' ? [[0], 0.32] : LASCIABILI[mezzo()] || (mezzo() === 'corriera' ? [[4, 0, -4], 1.2] : null);
    if (!capi || r.flies || r.air) return [];
    const v = r.speed || 0;
    return capi[0].map(k => ({ x: r.x + Math.sin(r.heading) * k, y: r.y, z: r.z + Math.cos(r.heading) * k, r: capi[1],
      massa: MASSE[mezzo()] || 200, vx: Math.sin(r.heading) * v, vz: Math.cos(r.heading) * v }));
  }

  function gente(t, r, dt) {
    botta = Math.max(0, botta - dt);
    if (!t?.acceso) return;
    const miei = cerchi(r), v = Math.abs(r.speed || 0), piedi = mezzo() === 'piedi';
    for (const o of t.pedoni) {
      if (!o.vivo || o.coperto || o.cade !== undefined || Math.abs(o.x - r.x) > 8 || Math.abs(o.z - r.z) > 8) continue;
      for (const a of miei) {
        const d = Math.hypot(o.x - a.x, o.z - a.z), dentro = a.r + 0.28 - d;
        if (dentro <= 0 || d < 1e-4) continue;
        const nx = (o.x - a.x) / d, nz = (o.z - a.z) / d;
        if (!piedi && v > 3) { o.cade = 0; o.h = Math.atan2(-nx, -nz); o.att = null; o.salto = 0; r.speed *= 0.8; break; }
        // contatto leggero: la spinta si divide
        const sua = piedi ? 0.6 : 1;
        o.dx += nx * dentro * sua; o.dz += nz * dentro * sua; o.x += nx * dentro * sua; o.z += nz * dentro * sua;
        r.x -= nx * dentro * (1 - sua); r.z -= nz * dentro * (1 - sua);
        o.guarda = 1.2;
      }
    }
    // un mezzo del traffico addosso a chi è a piedi: se va piano si barcolla, se va forte si cade
    if (piedi && !botta)
      for (const c of t.mezzi)
        if (c.vivo && c.vel > 2.5 && Math.hypot(c.x + Math.sin(c.h) * c.meta - r.x, c.z + Math.cos(c.h) * c.meta - r.z) < c.r + 0.55) {
          if (c.vel > 4.5 && ride().cadi?.()) {
            if (oggetti?.portato) oggetti.lascia(Math.sin(c.h) * c.vel * 0.5, Math.cos(c.h) * c.vel * 0.5), salvaOggetti();   // di mano vola via
          }
          figura()?.stato?.('hitReaction', 'forte');
          botta = 3;
          break;
        }
  }

  const inArea = () => {
    const [x, z] = citta.fromLonLat(...area.centro);
    return Math.hypot(ride().x - x, ride().z - z) < area.raggio;
  };

  missioni.ascolta = (cosa, m) => {
    if (cosa === 'avviata') ui.premio('Missione accettata', m.titolo, 2500);
    else if (cosa === 'completata') ui.premio('Missione completata', missioni.scheda(m.id).rifatta ? 'Il premio l’avevi già preso la prima volta' : `+${m.premio.xp} punti esperienza · +${m.premio.crediti} crediti · in tutto ${missioni.dati.xp} punti e ${missioni.dati.crediti} crediti`, 7000);
    else if (cosa === 'fallita') ui.premio('Missione interrotta', 'Torna da Nadia in Piazza Libertà per riprovare', 4000);
    if (cosa === 'fallita' || cosa === 'avviata') {
      oggetti?.togli('pacco');              // quello della volta prima
      delete missioni.dati.mondo.pacco;
      delete missioni.dati.mondo.auto;
      missioni.salva();
    }
  };

  // dove sta adesso l'obiettivo
  const meta = () => {
    const o = missioni.obiettivo(), c = oggetti?.corpo('pacco');
    if (o.id === 'consegna') return c && oggetti.portato !== 'pacco' ? c : punti.bruno;
    if (o.id === 'pacco') return bagagliaio();
    return o.punto === 'auto' || o.id === 'scendi' ? posaAuto() : punti[o.punto];
  };

  // come si gioca: si apre la prima volta, poi toccando il riquadro della missione
  function aiuto() {
    if (passaggio || ui.aperto) return;
    ui.dialogo('Come si gioca', 'Il riquadro a sinistra dice cosa fare adesso, la freccia indica dove. Quando sei vicino a qualcosa compare il pulsante giallo: toccalo. La missione parte parlando con Nadia, quella con il punto esclamativo. Scatola, cassa e cancelletto sono extra: alla missione non servono. Per rileggere, tocca il riquadro.',
      [{ testo: 'Ho capito', si: true, fai: () => { missioni.dati.aiutoVisto = true; missioni.salva(); } }]);
  }

  function usa() {
    if (oggetti?.portato && !scelta) return lascia();
    if (!scelta || passaggio || ui.aperto) return;
    const c = scelta;
    scelta = null;
    ui.azione(null);
    c.azione();
  }
  const tasto = e => {
    if (e.repeat) return;
    if (e.code === 'KeyE' && scelta) usa();
    if (e.code === 'KeyG') lascia();
  };
  globalThis.addEventListener('keydown', tasto);

  // ---- chi non si attraversa: personaggi e mezzi fermi
  function ostacoli() {
    const out = [];
    const veicolo = (p, tipo) => out.push(...sagome(p, tipo));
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

  // l'aspetto preso in prestito segue il mezzo: cambiandolo dal menu si toglie
  const controllaVestito = () => { if (addosso && ride() !== addosso.ride) spoglia(); };

  function passa(dt) {
    if (!passaggio) return;
    passaggio.t += dt;
    passaggio.muovi(passaggio.t);
    if (passaggio.t >= passaggio.dura) { const p = passaggio; passaggio = null; p.fine(); }
  }

  let base = false;
  function mezzi(dt) {
    if (!base) interazioniMezzi(), base = true, ultimo = null;
    const saltato = ultimo && Math.hypot(ride().x - ultimo.x, ride().z - ultimo.z) > 60;
    if (saltato) passaggio = null;
    passa(dt);
    ultimo = { x: ride().x, z: ride().z };
    if (lasciato?.tipo === mezzo() && !passaggio) lasciato.obj.removeFromParent(), lasciato = null;
    controllaVestito();
    if (!passaggio) urta(ride(), lasciato ? sagome(lasciato, lasciato.tipo) : []);
    if (unica.traffico) unica.traffico.fermi = lasciato ? sagome(lasciato, lasciato.tipo) : [];
    scelta = passaggio ? null : cose.migliore({ x: ride().x, z: ride().z });
    ui.azione(scelta ? scelta.etichetta() : null);
  }

  // i cerchi d'ingombro di un mezzo fermo
  function sagome(p, tipo) {
    const [capi, r] = LASCIABILI[tipo];
    return capi.map(k => ({ x: p.x + Math.sin(p.h) * k, z: p.z + Math.cos(p.h) * k, r, mezzo: true }));
  }

  const vivo = {
    missioni, cose,
    get oggetti() { return oggetti; },
    lascia,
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
      if (radice) smonta();
      missioni.ricomincia();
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
        citta = nuova; gruppo = unica.stato.gruppo;
      }
      if (!stato || !gioco) return ui.nascondi();    // fuori città, menu aperto o giro a tempo
      if (!area) return mezzi(dt);                   // senza missioni: si ruba, si scende e si risale
      if (!radice) { costruisci(); if (!punti) return; ultimo = null; }
      const r = ride(), tipo = mezzo();
      ora += dt;
      // qualche secondo di gioco dopo essere saliti: è andata
      if (saliti !== null && (saliti += dt) > 8) saliti = null, salitaRiuscita();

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
      passa(dt);
      controllaVestito();
      ultimo = { x: ride().x, z: ride().z };
      ultimoMezzo = mezzo();

      missioni.passa(dt);
      const elenco = ostacoli();
      if (!passaggio) urta(ride(), elenco);
      // in auto l'oggetto viene con te; su un altro mezzo (scelto dal menu) resta a terra
      const inAuto = mezzo() === 'auto';
      if (oggetti.portato && mezzo() !== 'piedi' && !inAuto) oggetti.lascia(), salvaOggetti();
      const io = ride();
      fondo.k = io.flies || mezzo() === 'piedi' ? 1 : aderenza(fondoIn(citta, io.x, io.z), Math.max(oggi.bagnato, oggi.neve));
      if (!passaggio) gente(unica.traffico, io, dt);
      io.inAuto = inAuto;
      io.carico = !!oggetti.portato;             // con le mani occupate non si scavalca
      const spinta = oggetti.aggiorna(dt, io, passaggio ? [] : cerchi(io));
      if (spinta.x || spinta.z) {
        io.x += spinta.x; io.z += spinta.z;
        if (mezzo() !== 'piedi') io.speed *= 0.93;
        io.collide?.();
        io.object.position.x = io.x; io.object.position.z = io.z;
      }
      if (oggetti.sporco) oggetti.sporco = false, salvaOggetti();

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
      cerchio.visible = st === 'ACTIVE' && ['parcheggia', 'scendi'].includes(missioni.obiettivo().id);
      const dest = st === 'ACTIVE' ? meta() : st === 'AVAILABLE' || st === 'FAILED' ? punti.nadia : null;
      faro.visible = !!dest && st === 'ACTIVE' && missioni.obiettivo().id !== 'scendi' && Math.hypot(dest.x - ride().x, dest.z - ride().z) > 6;
      if (dest) faro.position.set(dest.x, citta.height(dest.x, dest.z), dest.z);
      for (const [nome, s] of Object.entries(segni)) {
        const p = punti[nome];
        s.visible = nome === 'nadia' ? st === 'AVAILABLE' || st === 'FAILED' : ['pacco', 'consegna'].includes(missioni.obiettivo()?.id);
        s.position.set(p.x, suolo(p.x, p.z) + 2.25 + Math.sin(ora * 3) * 0.05, p.z);
      }

      // personaggi e mezzi fermi li disegna e li evita il traffico
      const t = unica.traffico;
      if (t) {
        t.fermi = elenco;
        t.urtabili = true;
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
      const mano = mezzo() === 'piedi' ? oggetti.inMano : null, carico = oggetti.inMano;
      ui.secondo(mano && scelta ? 'Lascia' : null);
      if (mano && !scelta && !passaggio && !ui.aperto) ui.azione(`Lascia: ${oggetti.nome(mano)}`);
      let testo = o?.testo;
      if (o?.id === 'consegna' && oggetti.portato !== 'pacco') testo = 'Raccogli il pacco';
      if (o?.id === 'parcheggia') testo = guida !== 'missione' ? 'Risali sull’auto di Nadia e va’ in Piazza Primo Maggio' : inSosta(qui) ? 'Fermati dentro il cerchio' : o.testo;
      let come = o?.come ?? 'Segui la freccia fino al cartello «Nadia !».';
      if (o?.id === 'parcheggia' && guida !== 'missione') come = 'Segui la freccia, poi «Sali in auto».';
      if (o?.id === 'consegna' && oggetti.portato !== 'pacco') come = 'Vai dal pacco e tocca «Raccogli».';
      const titolo = missioni.attiva ? `Missione · passo ${passo() + 1} di ${missioni.attiva.obiettivi.length}`
        : st === 'COMPLETED' ? null : 'Nuova missione';
      const mostra = titolo && dest && (st === 'ACTIVE' || inArea() && !qui.flies);
      const d = mostra ? Math.hypot(dest.x - qui.x, dest.z - qui.z) : 0;
      ui.pannello(mostra ? {
        titolo, come, testo: (testo ?? 'Parla con Nadia in Piazza Libertà') + (carico && carico.tipo !== 'pacco' ? ` · con te: ${oggetti.nome(carico)}` : ''), distanza: Math.round(d / (d > 100 ? 10 : 1)) * (d > 100 ? 10 : 1),
        // freccia rispetto a dove si va: in su = dritto davanti
        angolo: Math.round((qui.heading - Math.atan2(dest.x - qui.x, dest.z - qui.z)) * 10) / 10,
      } : null);
      // la volta prima la pagina si è ricaricata salendo: lo si dice, per poterlo correggere
      if (interrotta && !passaggio && !ui.aperto) {
        ui.dialogo('La pagina si era ricaricata', `Stavi salendo in auto. ${interrotta} Fai una foto a questo messaggio.`, [{ testo: 'Chiudi', si: true }]);
        interrotta = null;
      }
      // la prima volta si spiega come funziona
      if (!missioni.dati.aiutoVisto && !passaggio && !ui.aperto && mezzo() === 'piedi' && inArea()) aiuto();
      debug?.disegna({ vivo, citta, ride: qui, traffico: t, oggetti });
    },

    // i segni sulla minimappa e sulla carta: "dove" porta dalle coordinate della città a quelle della mappa
    sullaMappa(g, dove, r = 6) {
      if (!acceso || !punti) return;
      const st = missioni.stato('giro-udine'), o = missioni.obiettivo();
      const p = st === 'ACTIVE' ? meta() : st === 'AVAILABLE' || st === 'FAILED' ? punti.nadia : null;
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
