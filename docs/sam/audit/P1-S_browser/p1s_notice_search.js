// After search results close, the load-failure notice must be visible again.
const {S, sleep, ctl} = require('./wd.js');
const [W,H]=[+process.argv[2],+process.argv[3]];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json';
(async()=>{ await ctl(8765,'block=research_layer\\.js'); const s=await S.create(W,H); try{ await s.go('http://127.0.0.1:8765/index.html?'+Q); await sleep(5000);
 const v=()=>s.js('return getComputedStyle(document.getElementById("sam-research-load-error")).visibility');
 const before=await v();
 await s.js('const i=document.getElementById("inp-map-search"); i.focus(); i.value="开封"; i.dispatchEvent(new Event("input",{bubbles:true}));'); await sleep(1500);
 const during=await v();
 await s.js('const i=document.getElementById("inp-map-search"); i.value=""; i.dispatchEvent(new Event("input",{bubbles:true})); i.blur(); document.getElementById("act-clear-search").click();'); await sleep(800);
 const closed=await s.js('return document.getElementById("map-search-results").classList.contains("is-hidden")');
 const after=await v();
 console.log(W, JSON.stringify({before, during, closed, after}), before==='visible'&&during==='hidden'&&(!closed||after==='visible') ? 'PASS' : 'FAIL');
 } finally { await s.quit(); await ctl(8765,''); } })();
