// Spezza la raccolta "Generic passenger car pack" di comrade1280 (CC BY 4.0) in un file per auto,
// col muso lungo z:  node tools/veicoli/spezza.mjs raccolta.glb cartella_originali
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(process.argv[2] || 'tm/pack.glb');
const bb = n => { const lo=[1e9,1e9,1e9], hi=[-1e9,-1e9,-1e9]; const m=n.getWorldMatrix(); for (const p of n.getMesh().listPrimitives()) { const P=p.getAttribute('POSITION'), v=[0,0,0]; for (let i=0;i<P.getCount();i++){P.getElement(i,v); for(let k=0;k<3;k++){const x=m[k]*v[0]+m[4+k]*v[1]+m[8+k]*v[2]+m[12+k]; lo[k]=Math.min(lo[k],x); hi[k]=Math.max(hi[k],x);} } } return {c:lo.map((x,k)=>(x+hi[k])/2), s:hi.map((x,k)=>x-lo[k])}; };
const mesh = d.getRoot().listNodes().filter(n=>n.getMesh());
const gruppo = n => (n.getParentNode?.() || n.getParent?.()).getName();
const corpi = [...new Set(mesh.filter(n=>/body/i.test(gruppo(n))).map(gruppo))];
const info = corpi.map(c => { const l = mesh.filter(n=>gruppo(n)===c); return { c, b: bb(l[0]) }; });
const ruote = mesh.filter(n=>/wheel/i.test(gruppo(n))).map(n=>({ n, g: gruppo(n), ...bb(n) }));
const tutti = d.getRoot().listNodes();
for (const {c,b} of info) {
  const q = [];
  for (const r of [...ruote].sort((x,y)=>Math.hypot(x.c[0]-b.c[0],x.c[2]-b.c[2])-Math.hypot(y.c[0]-b.c[0],y.c[2]-b.c[2])))
    if (q.length < 4 && !q.some(a=>Math.hypot(a.c[0]-r.c[0],a.c[2]-r.c[2])<0.6)) q.push(r);
  // il lato lungo del rettangolo delle ruote è il passo: l'angolo che lo riporta sull'asse z
  const p = q.map(r=>[r.c[0],r.c[2]]), o = p.slice(1).map(x=>[x[0]-p[0][0], x[1]-p[0][1]]).sort((u,v)=>Math.hypot(...u)-Math.hypot(...v));
  const lato = o[1], corto = o[0], ang = Math.atan2(lato[0], lato[1]);
  console.log(c, 'passo', Math.hypot(...lato).toFixed(2), 'carreggiata', Math.hypot(...corto).toFixed(2), 'angolo', (ang*180/Math.PI).toFixed(0));
  const e = await io.read(process.argv[2] || 'tm/pack.glb');
  const tieni = new Set([...mesh.filter(n=>gruppo(n)===c), ...ruote.filter(r=>q.some(a=>Math.hypot(a.c[0]-r.c[0],a.c[2]-r.c[2])<0.05)).map(r=>r.n)].map(n=>tutti.indexOf(n)));
  e.getRoot().listNodes().forEach((n,i)=>{ if (n.getMesh() && !tieni.has(i)) n.setMesh(null); });
  const scena = e.getRoot().listScenes()[0], giro = e.createNode('giro').setRotation([0, Math.sin(-ang/2), 0, Math.cos(-ang/2)]);
  for (const n of scena.listChildren()) giro.addChild(n);
  scena.addChild(giro);
  await e.transform(prune());
  await io.write(`${process.argv[3] || 'pk'}/${c.split(' ')[0].toLowerCase()}.glb`, e);
}
