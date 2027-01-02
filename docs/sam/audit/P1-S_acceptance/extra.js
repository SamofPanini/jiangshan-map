const {S, sleep, ctl} = require('../P1-S_browser/wd.js');
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const zoom=`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a._cancelCameraAnimation(); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); a._finishCameraMotion();`;
(async()=>{
 // 1. 447: mobile chronicle entry with lock on / off
 for (const lock of ['', '&research_view_lock=0']) { const s=await S.create(447,844); try { await s.go('http://127.0.0.1:8765/index.html?'+Q+lock); await sleep(6000); await s.js(zoom); await sleep(900); const c0=await s.js('return {...atlasApp.camera}');
  await s.js('document.getElementById("act-mobile-chronicle").click()'); await sleep(900);
  const li=await s.js(`const lis=Array.from(document.querySelectorAll('#chronicle-pane li')).filter(l=>l.getBoundingClientRect().height>0); const li=lis.find(l=>/194[0-5]/.test(l.textContent)); if(!li) return null; li.scrollIntoView({block:'center'}); return li.textContent.slice(0,24);`);
  const els=await s.find('#chronicle-pane li'); const idx=await s.js(`return Array.from(document.querySelectorAll('#chronicle-pane li')).findIndex(l=>l.getBoundingClientRect().height>0 && /194[0-5]/.test(l.textContent));`);
  let err=null; try { await s.click(els[idx]); } catch(e){ err=e.message; } await sleep(1800);
  const c1=await s.js('return {...atlasApp.camera, year: atlasApp.year}');
  console.log('447 chronicle', lock||'lock on', JSON.stringify({li, err, c0:[c0.x,c0.w].map(v=>+v.toFixed(1)), c1:[c1.x,c1.w].map(v=>+v.toFixed(1)), year:c1.year, kept: Math.abs(c0.x-c1.x)<0.01&&Math.abs(c0.w-c1.w)<0.01}));
 } finally { await s.quit(); } }
 // 2. 820: bad URL expanded text
 { const s=await S.create(820,1180); try { await s.go('http://127.0.0.1:8765/index.html?'+Q+'&research_view=1,2,3'); await sleep(5000); await s.js('document.querySelector("#sam-research-layer-status .sam-collapse").click()'); await sleep(300); console.log('820 bad view expanded:', JSON.stringify(await s.js('return document.querySelector("#sam-research-layer-status").textContent'))); } finally { await s.quit(); } }
 // 3. 1440: dataset unreachable at restore
 { const s=await S.create(1440,900); try {
   const scene=require('fs').readFileSync('/tmp/p1s-acc/out/acc_scene_1440.json','utf8');
   await s.go('http://127.0.0.1:8765/index.html?year=1946&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json'); await sleep(5000);
   await ctl(8765,'block=huanghe1938_bmap_v3\\.geojson');
   const u0=await s.url();
   await s.js(`const t=arguments[0]; const f=new File([t],'s.json'); const dt=new DataTransfer(); dt.items.add(f); const i=document.getElementById('sam-research-scene-file'); i.files=dt.files; i.dispatchEvent(new Event('change'));`, scene);
   await sleep(2500); const txt=await s.js('return document.querySelector("#sam-research-layer-status").textContent');
   console.log('1440 dataset 404 at restore:', JSON.stringify({moved: u0!==(await s.url()), msg: txt.slice(txt.indexOf('读回'), txt.indexOf('读回')+160)}));
 } finally { await ctl(8765,''); await s.quit(); } }
})();
