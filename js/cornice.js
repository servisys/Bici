// Il passaggio senza stacco fra la carta del Friuli e le città. La pagina aperta dal browser fa
// solo da cornice: il gioco gira in un riquadro a tutto schermo. Avvicinandosi a un confine la
// destinazione si prepara in un secondo riquadro, coperto dal primo; quando è pronta i due si
// scambiano e il vecchio si butta via, liberando tutta la sua memoria. Mai più di due insieme,
// e mai due città: da una città si va solo sulla carta, dalla carta a una città.
// Non è un modulo: deve partire prima di tutto il resto della pagina.
(() => {
  // arrivando da un passaggio: la fotografia sfocata fa da sfondo fin dal primo istante,
  // così fra una pagina e l'altra non lampeggia un fondo vuoto
  try {
    const p = JSON.parse(sessionStorage.getItem('passaggio'));
    if (p && /^\d{1,3},\d{1,3},\d{1,3}$/.test(p.tinta)) {
      const foto = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.foto) ? ` url(${p.foto}) center / cover` : '';
      document.head.append(Object.assign(document.createElement('style'), { textContent: `html { background: rgb(${p.tinta})${foto} !important; } body { background: transparent !important; }` }));
    }
  } catch { /* niente */ }
  // Safari ha un tetto alla memoria delle tele 2D, comune a tutti i riquadri, e non la rende
  // quando una pagina se ne va: sopra il tetto le immagini escono nere. Si tiene nota di
  // ogni tela per poterla azzerare appena la pagina non serve più. La nota non deve trattenerle
  // (WeakRef): il suolo si ridipinge di continuo e le tele vecchie restavano tutte in memoria,
  // finché Safari ricaricava la pagina.
  const tieniNota = () => {
    let tele = [], soglia = 200;
    const crea = document.createElement;
    document.createElement = function (...a) {
      const e = crea.apply(this, a);
      if (e instanceof HTMLCanvasElement) {
        tele.push(typeof WeakRef === 'function' ? new WeakRef(e) : { deref: () => e });
        if (tele.length > soglia) { tele = tele.filter(r => r.deref()); soglia = tele.length + 200; }
      }
      return e;
    };
    window.liberaTele = () => { for (const c of [...tele.map(r => r.deref()), ...document.querySelectorAll('canvas')]) if (c) c.width = c.height = 0; };
    addEventListener('pagehide', e => {
      if (e.persisted) return;
      try { window.gioco?.renderer.forceContextLoss(); } catch { /* niente */ }
      window.liberaTele();
    });
  };
  window.ios = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform);
  try { if (window.parent !== window && window.parent.xplore) { tieniNota(); return void window.parent.xplore.bordi(document.documentElement); } }
  catch { /* dentro il sito di qualcun altro: la cornice la facciamo noi */ }
  // Su iPhone e iPad niente preparazione dietro le quinte: due mappe insieme fanno cadere
  // Safari (provato due volte). Una pagina sola, con le nuvole. Si cancella anche la vecchia
  // opzione di prova (v153), che altrimenti resterebbe accesa senza un menu da cui spegnerla.
  if (window.ios) {
    try { localStorage.removeItem('precarico'); } catch { /* niente */ }
    return void tieniNota();
  }
  // Se il telefono uccide la pagina (memoria finita) Safari la ricarica da solo: invece di
  // ritrovarsi chissà dove, si riparte dal punto annotato poco prima. Ricaricando o chiudendo
  // apposta l'annotazione viene cancellata, e tutto va come sempre.
  try {
    const s = JSON.parse(sessionStorage.getItem('dove'));
    sessionStorage.removeItem('dove');
    if (s && Date.now() - s.t < 120000) {
      sessionStorage.setItem('passaggio', JSON.stringify({ ...s.stato, t: Date.now() }));
      history.replaceState(null, '', s.url);
      document.documentElement.classList.add('arrivo');
    }
  } catch { /* niente */ }
  // se la pagina è morta mentre preparava una destinazione (memoria finita), per questa volta
  // si torna al modo di prima: una pagina sola, con la schermata di caricamento
  try {
    if (sessionStorage.getItem('anticipo-in-corso')) sessionStorage.setItem('senza-anticipo', '1');
    sessionStorage.removeItem('anticipo-in-corso');
    if (sessionStorage.getItem('senza-anticipo')) return void tieniNota();
  } catch { return void tieniNota(); }       // senza memoria della scheda non si passa da soli comunque

  const viewport = document.querySelector('meta[name=viewport]')?.content || 'width=device-width, initial-scale=1, viewport-fit=cover';
  const titolo = document.title || 'Xplore';
  window.stop();            // il resto di questa pagina non serve: lo carica il riquadro
  document.documentElement.innerHTML = `<head><meta charset="utf-8"><meta name="viewport" content="${viewport}"><title></title><link rel="manifest" href="manifest.webmanifest"><style>
    html, body { margin: 0; height: 100%; overflow: hidden; background: #bcd9ee; }
    iframe { position: fixed; left: 0; top: 0; width: 100%; height: 100%; border: 0; z-index: 1; }
    #bordi { position: fixed; visibility: hidden; padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
    #attesa { position: fixed; z-index: 5; left: 50%; top: 40%; transform: translateX(-50%); background: #000b; color: #fff; border-radius: 12px; padding: 10px 18px;
      font: 700 15px system-ui, sans-serif; white-space: nowrap; pointer-events: none; }
    [hidden] { display: none; }
  </style></head><body><div id="bordi"></div><div id="attesa" hidden></div></body>`;
  document.title = titolo;
  const sonda = document.getElementById('bordi'), cartello = document.getElementById('attesa');

  let attuale = null, prossimo = null, vecchio = null;
  const nota = v => { try { v ? sessionStorage.setItem('anticipo-in-corso', '1') : sessionStorage.removeItem('anticipo-in-corso'); } catch { /* niente */ } };
  const indirizzo = (a, mezzo) => a === 'friuli' ? `friuli.html?da=${luogoDi(attuale)}&mezzo=${mezzo}`
    : `index.html?unica=no&${a === 'udine' ? '' : `luogo=${a}&`}mezzo=${mezzo}`;

  const luogoDi = f => new URL(f.el.contentWindow.location.href).searchParams.get('luogo') || 'udine';

  // tutto quello che passa da un riquadro all'altro si copia: un solo oggetto del vecchio
  // tenuto in mano basterebbe a non far liberare la sua memoria
  const copia = o => JSON.parse(JSON.stringify(o));

  // le zone coperte da tacca e barra di sistema, che dentro un riquadro il telefono non dice
  const bordi = radice => {
    const s = getComputedStyle(sonda);
    for (const [nome, lato] of [['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['left', 'Left']])
      radice.style.setProperty(`--bordo-${nome}`, s[`padding${lato}`]);
  };
  addEventListener('resize', () => setTimeout(() => {
    for (const f of [attuale, prossimo]) if (f?.el.contentDocument) bordi(f.el.contentDocument.documentElement);
  }, 100));

  function riquadro(src) {
    const el = document.createElement('iframe');
    el.allow = 'screen-wake-lock; geolocation; web-share; clipboard-write; fullscreen';
    el.title = 'Xplore';
    el.src = src;
    return el;
  }
  // l'indirizzo in alto segue quello che si vede, così ricaricando e condividendo resta giusto
  const segui = f => {
    try {
      const w = f.el.contentWindow;
      if (w.location.href !== 'about:blank') history.replaceState(null, '', w.location.href);
      if (w.document.title) document.title = w.document.title;
    } catch { /* uscito dal gioco */ }
  };
  const mostrato = f => {
    f.el.addEventListener('load', () => { if (f === attuale) { scarta(); segui(f); } });
    return f;
  };

  // prima di togliere un riquadro: si ferma e rende subito la memoria grafica
  function svuota(el) {
    try {
      const w = el.contentWindow;
      w.requestAnimationFrame = () => 0;
      w.gioco?.renderer.dispose();
      w.gioco?.renderer.forceContextLoss();
      w.liberaTele?.();
    } catch { /* se ne va comunque */ }
  }

  function scarta() {
    if (!prossimo) return;
    svuota(prossimo.el);
    prossimo.el.remove();
    prossimo = null;
    cartello.hidden = true;
    nota(false);
  }

  function prepara(a, stato, deciso = false) {
    if (vecchio || prossimo?.a === a) return;
    // se di là c'è già una richiesta in corso (scelta col pulsante, o al confine adesso) non la si butta
    const r = prossimo?.richiesta;
    if (r && !deciso && (r.deciso || performance.now() - r.quando < 1500)) return;
    scarta();
    nota(true);
    prossimo = mostrato({ a, stato: copia(stato), el: riquadro(indirizzo(a, stato.mezzo)), pronto: null, richiesta: null, partito: false });
    prossimo.el.style.zIndex = 0;             // dietro a quello in uso: lavora senza farsi vedere
    prossimo.el.tabIndex = -1;
    document.body.append(prossimo.el);
  }

  // si scambia solo se chi guida lo sta ancora chiedendo (o l'ha scelto apposta)
  function forse() {
    const p = prossimo;
    if (!p?.pronto || p.partito || !p.richiesta) return;
    if (!p.richiesta.deciso && performance.now() - p.richiesta.quando > 1500) return;
    p.partito = true;
    const stato = { ...p.richiesta.stato, t: Date.now() };
    p.pronto(stato);
    setTimeout(() => scambia(p), 2500);      // se il segnale di "disegnata" non arrivasse
  }

  function scambia(p) {
    if (p !== prossimo || vecchio) return;
    vecchio = attuale;
    attuale = p;
    p.richiesta = p.stato = p.pronto = null;
    prossimo = null;
    cartello.hidden = true;
    const da = vecchio.el.contentWindow, a = p.el.contentWindow;
    vecchio.el.style.zIndex = 0;
    p.el.style.zIndex = 2;
    p.el.tabIndex = 0;
    p.el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 700 });      // una dissolvenza, non uno stacco
    segui(p);
    // il vecchio smette subito di disegnare e rende la memoria grafica…
    const uscente = vecchio.el;
    setTimeout(() => svuota(uscente), 750);
    // …ma resta finché ci sono dita o tasti premuti su di lui, e li passa di là
    const fino = performance.now() + 15000, inizio = performance.now();
    let chiuso = false;
    const passa = () => {
      if (chiuso) return;
      let premuto = false;
      try {
        const s = da.consegne?.prendi();
        if (s) { a.consegne?.dai(copia(s)); premuto = s.attivo; }
      } catch { /* niente da passare */ }
      if (performance.now() - inizio < 800 || premuto && performance.now() < fino) return void requestAnimationFrame(passa);
      chiudi();
    };
    const chiudi = () => {
      if (chiuso) return;
      chiuso = true;
      vecchio.el.remove();
      vecchio = null;
      p.el.style.zIndex = 1;
      p.el.focus();
      a.focus();
      nota(false);
    };
    requestAnimationFrame(passa);
  }

  window.xplore = {
    bordi,
    // il riquadro appena aperto chiede se è quello che si sta preparando
    nuovo(w) {
      const p = prossimo;
      if (!p || w !== p.el.contentWindow) return null;
      return {
        stato: { ...p.stato },
        // tutto costruito: resta in attesa del momento giusto
        aspetta: () => new Promise(via => { p.pronto = via; forse(); }),
        disegnata: () => scambia(p),
        fallita: () => {
          if (p !== prossimo) return;
          const richiesta = p.richiesta;
          scarta();
          // non si è riusciti a prepararla: si cambia pagina come prima, con la sua schermata
          if (richiesta) try { sessionStorage.setItem('senza-anticipo', '1'); attuale.el.contentWindow.location.reload(); } catch { /* niente */ }
        },
      };
    },
    prepara(w, a, stato) { if (w === attuale.el.contentWindow) prepara(a, stato); },
    annulla(w) { if (w === attuale.el.contentWindow && prossimo && !prossimo.richiesta?.deciso) scarta(); },
    // si è arrivati al confine (o si è premuto "Entra"): appena è pronta, di là
    vai(w, a, stato, deciso) {
      if (w !== attuale.el.contentWindow) return;
      prepara(a, stato, deciso);
      if (!prossimo || prossimo.a !== a) return;
      if (prossimo.richiesta?.deciso && !deciso) return;
      prossimo.richiesta = { stato: copia(stato), deciso, quando: performance.now() };
      if (deciso && !prossimo.partito) {
        cartello.textContent = stato.titolo;
        cartello.hidden = false;
      }
      forse();
    },
  };
  // per le prove e per chi guarda dalla console: il gioco è quello del riquadro in uso
  Object.defineProperty(window, 'gioco', { get: () => attuale.el.contentWindow?.gioco });

  attuale = mostrato({ el: riquadro(location.href) });
  document.body.append(attuale.el);
  attuale.el.addEventListener('load', () => { if (!prossimo) attuale.el.focus(); }, { once: true });
  addEventListener('focus', () => attuale.el.contentWindow?.focus());
  // ogni due secondi di guida si annota dove si è
  let guida = 0;
  setInterval(() => {
    try {
      const w = attuale.el.contentWindow, g = w.gioco, menu = w.document.getElementById('menu');
      if (!g || !menu?.hidden || vecchio) return void (guida = 0);
      if (++guida < 4) return;          // appena ripartiti non si annota: se muore subito, niente giri a vuoto
      const carta = !!g.R, o = (g.R || g.city).origin, r = g.ride, a = carta ? 'friuli' : luogoDi(attuale);
      const stato = {
        a, da: a, mezzo: w.document.getElementById('vehicle').value, heading: r.heading, speed: r.speed, distance: r.distance, smoke: !!r.smoke,
        lon: o[0] + r.x / (111320 * Math.cos(o[1] * Math.PI / 180)), lat: o[1] - r.z / 111132,
        agl: r.y - (carta ? g.R.ground(r.x, r.z) : g.city.height(r.x, r.z)),
      };
      sessionStorage.setItem('dove', JSON.stringify({ stato, url: w.location.href, t: Date.now() }));
    } catch { /* si riproverà */ }
  }, 2000);
  addEventListener('pagehide', () => { nota(false); try { sessionStorage.removeItem('dove'); } catch { /* niente */ } });
})();
