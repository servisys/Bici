// Strade, sagome e quote di Udine come le mostra il gioco, per tools/confronta_prova_osm.py.
const {chromium,devices}=require('playwright'); const fs=require('fs');
(async()=>{
  const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const c=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1});
  await c.route(u=>u.hostname!=='localhost',r=>r.abort());
  const p=await c.newPage(); const err=[]; p.on('pageerror',e=>err.push(e.message));
  await p.goto('http://localhost:8765/friuli.html?traffico=no&leggera=no',{waitUntil:'commit',timeout:300000});
  await p.waitForFunction(()=>window.gioco?.unica?.pronta,null,{timeout:400000});
  const out=await p.evaluate(async()=>{
    const {loadCity}=await import('/js/data.js'), sg=await import('/js/sangiacomo.js');
    sg.accendiSanGiacomo(); const c=await loadCity('/data/udine.json','udine');
    const roads=c.roads.map(r=>({t:r.type,w:r.w,n:c.names[r.name]??'',b:!!r.bridge,p:Array.from(r.pts)}));
    const rings=c.buildings.filter(b=>!b.skip && Math.hypot(b.box[0],b.box[1])<1450).map(b=>Array.from(b.rings[0]));
    const h=[]; for(let z=-1300;z<=1300;z+=2) for(let x=-1300;x<=1300;x+=2) h.push(Math.round(c.height(x,z)*100));
    return {roads,rings,h};
  });
  fs.writeFileSync(process.argv[2]||'gioco.json',JSON.stringify(out));
  console.log(out.roads.length,out.rings.length,out.roads[0].n,err.slice(0,5));
  await b.close();
})();
