// Synthetic touch pointer sequences on the research point (WebDriver touch arrives as mouse in WebKitGTK).
const {S, sleep} = require('../P1-S_browser/wd.js');
const [W,H]=[+process.argv[2],+process.argv[3]];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const st = (s)=>s.js('const u=new URL(location.href); return {year: atlasApp.year, sel:u.searchParams.get("research_selected"), pts: atlasApp.activePointers.size, drag: !!atlasApp.dragState, lp: !!atlasApp.longPressTimer, lpt: atlasApp.longPressTriggered, pinch: !!atlasApp.pinchState, q: location.search.replace(/research[^&]*&?/g,"").slice(0,80)}');
const seq = (hold, second) => `const [x,y]=arguments[0]; const stk=document.elementsFromPoint(x,y); const t=stk[0]; const mk=(type,id)=>new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,bubbles:true,cancelable:true,composed:true,button:0,buttons:type==='pointerdown'?1:0});
 const done=arguments[arguments.length-1]; t.dispatchEvent(mk('pointerdown',7)); setTimeout(()=>{ t.dispatchEvent(mk('pointerup',7)); t.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y})); ${second?"setTimeout(()=>{const t2=document.elementsFromPoint(x,y)[0]; t2.dispatchEvent(mk('pointerdown',8)); setTimeout(()=>{t2.dispatchEvent(mk('pointerup',8)); done(1);},60);},150);":"done(1);"} }, ${hold});`;
(async()=>{
 for (const [label,hold,second] of (process.argv[4]==='more'?[['hold 300ms',300,false],['hold 440ms',440,false],['hold 455ms',455,false],['hold 600ms',600,false]]:[['tap 80ms',80,false],['long 900ms',900,false],['double tap',60,true]])) for (const port of [8765,8766]) {
  const s=await S.create(W,H);
  try{
   await s.go(`http://127.0.0.1:${port}/index.html?${Q}`); await sleep(6000);
   await s.js(`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a._cancelCameraAnimation(); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); a._finishCameraMotion(); const p=document.querySelector("#sam-research-layer-status"); const cb=p&&p.querySelector(".sam-collapse"); if(cb&&!p.classList.contains("sam-collapsed")&&innerWidth<=900) cb.click();`);
   await sleep(1200);
   const p = await s.js(`const svg=atlasApp.svg; for (const e of document.querySelectorAll('#grp-sam-research [data-hit-for]')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<50||x>innerWidth-5||y>innerHeight-5) continue; const stk=document.elementsFromPoint(x,y); if(stk.length&&svg.contains(stk[0])&&stk[0].classList.contains('ev-hit')) return [x,y]; } return null;`);
   await s.timeouts({script: 10000});
   await s.ajs(seq(hold,second), p);
   await sleep(2500);
   console.log(label, port===8765?'branch':'main  ', JSON.stringify(await st(s)));
  } finally { await s.quit(); }
 }
})();
