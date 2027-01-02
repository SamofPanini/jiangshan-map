// Failure notice position and URL preservation when a research script fails. node notice.js <W> <H>
const {S, sleep, ctl} = require('../P1-S_browser/wd.js');
const [W,H]=[+process.argv[2],+process.argv[3]];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json&research_view=579.5,358.7,120.0,100.0&research_view_lock=0&research_visible=0&research_selected=hh1938-v3-front-0612';
const js = `const b=(e)=>{if(!e)return null; const r=e.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return null; return {l:r.left,t:r.top,r:r.right,b:r.bottom};}; const n=b(document.getElementById('sam-research-load-error')); const o={}; for (const s of ['#map-search-box','#inp-map-search','#dynasty-summary','#mobile-dock-bar','#mobile-peek-text','#act-step-prev','#act-step-next','#nav-bar','#map-key','#scrubber-dock','#act-mobile-toggle-dock']) o[s]=b(document.querySelector(s)); 
 const covered=[]; if(n){ for (let x=n.l+2;x<n.r-1;x+=6) for (let y=n.t+2;y<n.b-1;y+=4){ const st=document.elementsFromPoint(x,y); const under=st.slice(1).find(e=>e.nodeType===1 && !(e instanceof SVGElement) && e.tagName!=='HTML' && e.tagName!=='BODY' && Array.from(e.childNodes).some(c=>c.nodeType===3&&c.textContent.trim())); if(under) covered.push((under.id||under.className||under.tagName)+':'+under.textContent.trim().slice(0,12)); } }
 return {notice:n, count: document.querySelectorAll('#sam-research-load-error').length, boxes:o, coveredText:[...new Set(covered)].slice(0,6)};`;
const ov=(a,c)=>a&&c&&a.l<c.r&&c.l<a.r&&a.t<c.b&&c.t<a.b;
(async()=>{ for (const blk of ['research_contract','legacy_fingerprint','research_layer_core','research_layer\\.js']) {
  await ctl(8765, 'block='+blk);
  const s=await S.create(W,H);
  try { await s.go('http://127.0.0.1:8765/index.html?'+Q); await sleep(5000);
    const g=await s.js(js);
    const hits=Object.entries(g.boxes).filter(([k,v])=>ov(g.notice,v)).map(([k])=>k);
    const stepped = await s.js('document.getElementById("act-step-next").click(); return true').catch(()=>false); await sleep(1500);
    const u=new URL(await s.url()); const keep=['research','research_sources','research_date','research_provenance','research_view','research_visible','research_view_lock','research_selected'].filter(k=>!u.searchParams.has(k));
    console.log(W, blk, JSON.stringify({notice:g.notice, count:g.count, overlaps:hits, coveredText:g.coveredText, year:u.searchParams.get('year'), missingAfterStep:keep}));
    await s.shot(`/tmp/p1s-acc/out/acc_notice_${blk.replace(/\W/g,'')}_${W}.png`);
  } finally { await s.quit(); await ctl(8765,''); }
 } })();
