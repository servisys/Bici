// L'elenco dei mezzi che si apre dal pulsante del mezzo: si tocca quello che si vuole,
// invece di passarli tutti uno alla volta. Lo usano le città e la carta del Friuli.
const STILE = `
#scelta { position: fixed; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.45); }
#scelta > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; width: min(92vw, 420px); max-height: 82%; overflow-y: auto;
  padding: 12px; border-radius: 16px; background: rgba(255,255,255,.96); touch-action: pan-y; }
#scelta button { margin: 0; min-height: 44px; padding: 8px 10px; border: 1px solid #0002; border-radius: 10px; background: #fff; color: #222;
  font: 600 14px system-ui, sans-serif; text-align: left; }
#scelta button.ora { background: #1f6feb; border-color: #1f6feb; color: #fff; }
#scelta button.chiudi { grid-column: 1 / -1; text-align: center; }
@media (orientation: landscape) { #scelta > div { grid-template-columns: repeat(4, minmax(0, 1fr)); width: min(92vw, 760px); max-height: 90%; } }
`;

let aperto = null;
const chiudi = () => { aperto?.remove(); aperto = null; };

export function sceltaMezzo(mezzi, ora, scegli) {
  if (aperto) return chiudi();
  if (!document.getElementById('stile-scelta'))
    document.head.append(Object.assign(document.createElement('style'), { id: 'stile-scelta', textContent: STILE }));
  const box = document.createElement('div'), velo = Object.assign(document.createElement('div'), { id: 'scelta' });
  const tasto = (testo, classe, azione) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: testo, className: classe });
    b.onclick = () => { chiudi(); azione?.(); };
    box.append(b);
  };
  for (const [id, m] of Object.entries(mezzi)) tasto(m.name, id === ora ? 'ora' : '', id === ora ? null : () => scegli(id));
  tasto('✕ Chiudi', 'chiudi');
  velo.onclick = e => { if (e.target === velo) chiudi(); };
  velo.append(box);
  document.body.append(velo);
  aperto = velo;
}

addEventListener('keydown', e => { if (e.code === 'Escape') chiudi(); });
