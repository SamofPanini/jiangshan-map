const {S, sleep} = require('./wd.js');
const Q = 'year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
(async () => {
  // year boundaries with the real app
  { const s = await S.create(1440,900); try {
    await s.go('http://127.0.0.1:8765/index.html?' + Q + '&research_view=579.5,358.7,120.0,100.0');
    for (let i=0;i<60;i++){ if (await s.js('return !!document.querySelector("#grp-sam-research [data-feature-id]")')) break; await sleep(200); } await sleep(1000);
    for (const y of [1937,1938,1939,1946,1947,1948,1938]) { await s.js(`atlasApp.jumpToYear(${y})`); await sleep(1200);
      console.log('year', y, JSON.stringify(await s.js('const t=document.querySelector("#sam-research-layer-status").textContent; return {drawn: document.querySelectorAll("#grp-sam-research [data-feature-id]").length, panel: (t.match(/年份 (\\d+)；可见 (\\d+)/)||[]).slice(1), cam: [atlasApp.camera.x.toFixed(1), atlasApp.camera.w], url: /year='+y+'&/.test(location.search) && /research_view=579.5/.test(location.search)}'))); }
  } finally { await s.quit(); } }
  // research-open timing: fresh session each run, until status panel + 7 features
  for (const [label, port] of [['main', 8766], ['branch', 8765], ['main', 8766], ['branch', 8765]]) {
    const times = [];
    for (let i = 0; i < 5; i++) { const s = await S.create(1440,900); try {
      const t0 = Date.now(); await s.go(`http://127.0.0.1:${port}/index.html?` + Q);
      for (let k=0;k<400;k++){ if (await s.js('const p=document.getElementById("sam-research-layer-status"); return !!p && /可见 7/.test(p.textContent) && document.querySelectorAll("#grp-sam-research [data-feature-id]").length>0')) break; await sleep(15); }
      times.push(Date.now() - t0);
    } finally { await s.quit(); } }
    times.sort((a,b)=>a-b); console.log('timing', label, times.join(' '), 'median', times[2]);
  }
})().catch(e=>{console.error(e);process.exit(1)});
