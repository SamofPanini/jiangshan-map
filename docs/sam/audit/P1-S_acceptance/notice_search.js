const {S, sleep, ctl} = require('../P1-S_browser/wd.js');
const [W,H]=[+process.argv[2],+process.argv[3]];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json';
(async()=>{ await ctl(8765,'block=research_layer\\.js'); const s=await S.create(W,H); try{ await s.go('http://127.0.0.1:8765/index.html?'+Q); await sleep(5000);
 const vis=await s.js('const i=document.getElementById("inp-map-search"); const r=i.getBoundingClientRect(); return [r.width>0&&r.height>0, getComputedStyle(i).visibility]');
 if (!vis[0]) { await s.js('const b=document.querySelector("#act-mobile-search, [data-action=search], .search-toggle"); if(b) b.click();'); await sleep(500); }
 const el=(await s.find('#inp-map-search'))[0];
 await s.js('const i=document.getElementById("inp-map-search"); i.focus(); i.value="开封"; i.dispatchEvent(new Event("input",{bubbles:true}));'); await sleep(1500);
 const r=await s.js(`const n=document.getElementById('sam-research-load-error').getBoundingClientRect(); const res=document.getElementById('map-search-results'); const rr=res.getBoundingClientRect(); const items=Array.from(res.querySelectorAll('li,button,a,[role=option]')).filter(e=>{const q=e.getBoundingClientRect(); return q.width>0&&q.height>0;}); const covered=items.filter(e=>{const q=e.getBoundingClientRect(); const x=q.left+q.width/2,y=q.top+q.height/2; const t=document.elementFromPoint(x,y); return t && t.id==='sam-research-load-error';}).map(e=>e.textContent.trim().slice(0,12)); return {searchVisible: ${JSON.stringify(vis)}, notice:[n.top,n.bottom,n.left,n.right].map(Math.round), results:[rr.top,rr.bottom,rr.left,rr.right].map(Math.round), items: items.length, coveredItems: covered};`);
 console.log(W, JSON.stringify(r)); await s.shot(`/tmp/p1s-acc/out/acc_notice_search_${W}.png`);
 } finally { await s.quit(); await ctl(8765,''); } })();
