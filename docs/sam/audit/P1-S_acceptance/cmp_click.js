// Tap the same research point on main (8766) and branch (8765); report upstream effect and selection.
const {S, sleep} = require('../P1-S_browser/wd.js');
const [W,H,kind,hold]=[+process.argv[2],+process.argv[3],process.argv[4]||'mouse',+(process.argv[5]||0)];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const st = (s)=>s.js('const u=new URL(location.href); return {year: atlasApp.year, trace:u.searchParams.get("trace"), sel:u.searchParams.get("research_selected"), pts: atlasApp.activePointers.size, drag: !!atlasApp.dragState, types: window.__ptypes, prov: (document.querySelector("#sam-research-layer-status .sam-provenance")||{}).textContent?.slice(0,40)||null, cards: Array.from(document.querySelectorAll(".is-open,[aria-expanded=true]")).filter(e=>e.getBoundingClientRect().width>0).map(e=>e.id||e.className).slice(0,5)}');
(async()=>{
 const out={};
 for (const port of [8765,8766]) {
  const s=await S.create(W,H);
  try{
   await s.go(`http://127.0.0.1:${port}/index.html?${Q}`); await sleep(6000);
   await s.js(`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a._cancelCameraAnimation(); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); a._finishCameraMotion(); const p=document.querySelector("#sam-research-layer-status"); if(p&&p.classList.contains("sam-collapsed")===false&&innerWidth<=900) p.querySelector(".sam-collapse").click(); window.__ptypes=[]; for (const t of ['pointerdown','pointerup','click']) document.addEventListener(t,e=>window.__ptypes.push(t+':'+e.pointerType),true);`);
   await sleep(1200);
   const pts = await s.js(`const svg=atlasApp.svg; const out=[]; for (const e of document.querySelectorAll('#grp-sam-research [data-hit-for]')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<50||x>innerWidth-5||y>innerHeight-5) continue; const stk=document.elementsFromPoint(x,y); if(!stk.length||!svg.contains(stk[0])) continue; const t=stk.map(n=>n.closest&&n.closest('#grp-sam-research [data-hit-for], #grp-sam-research [data-feature-id]')).find(Boolean); out.push({x,y,expect:t&&(t.getAttribute('data-hit-for')||t.getAttribute('data-feature-id')), top:(stk[0].getAttribute('class')||stk[0].tagName)}); } return out;`);
   const p = pts.find(q=>q.top==='ev-hit') || pts[0];
   out[port]={point:p, before: await st(s)};
   if (p) {
     await s.actions([{type:'pointer',id:'p1',parameters:{pointerType:kind},actions:[{type:'pointerMove',x:p.x,y:p.y,origin:'viewport'},{type:'pointerDown',button:0},...(hold?[{type:'pause',duration:hold}]:[]),{type:'pointerUp',button:0}]}]);
     await sleep(2000);
     out[port].after = await st(s);
   }
  } finally { await s.quit(); }
 }
 console.log(JSON.stringify(out,null,1));
})();
