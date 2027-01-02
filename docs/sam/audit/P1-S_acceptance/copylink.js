const {S, sleep} = require('../P1-S_browser/wd.js');
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json&research_view=579.5,358.7,120.0,100.0&research_selected=hh1938-v3-front-0612';
(async()=>{ for (const port of [8765,8766]) { const s=await S.create(447,844); try { await s.go(`http://127.0.0.1:${port}/index.html?${Q}`); await sleep(6000);
 await s.js('window.__copied=[]; try{ Object.defineProperty(navigator,"clipboard",{value:{writeText:(t)=>{window.__copied.push(t); return Promise.resolve();}},configurable:true}); }catch(e){ window.__copied.push("ERR "+e.message); } const o=document.execCommand.bind(document); document.execCommand=(c)=>{ const ta=document.activeElement; if(ta&&ta.value) window.__copied.push("exec:"+ta.value); return true; };');
 await s.js('document.getElementById("act-more-copy-link").click()'); await sleep(800);
 console.log(port===8765?'branch':'main', JSON.stringify({copied: await s.js('return window.__copied'), url: await s.url()}));
 } finally { await s.quit(); } } })();
