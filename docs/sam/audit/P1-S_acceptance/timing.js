// Research-layer open time, main vs branch, fresh session per run, interleaved. node timing.js <runs> <pollMs> [W H]
const {S, sleep} = require('../P1-S_browser/wd.js');
const [N, P, W, H] = [+process.argv[2] || 7, +process.argv[3] || 15, +process.argv[4] || 1440, +process.argv[5] || 900];
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const cond = 'const p=document.querySelector("#sam-research-layer-status"); const n=document.querySelectorAll("#grp-sam-research [data-feature-id]").length; return (p && /可见 7/.test(p.textContent) && n>0) ? performance.now() : null';
const med = (a) => { const b=[...a].sort((x,y)=>x-y); return b[Math.floor(b.length/2)]; };
(async () => {
  const res = {branch: [], main: []};
  for (let i = 0; i < N; i++) for (const [name, port] of (i % 2 ? [['main', 8766], ['branch', 8765]] : [['branch', 8765], ['main', 8766]])) {
    const s = await S.create(W, H, 'none');
    try {
      await s.go(`http://127.0.0.1:${port}/index.html?${Q}`);
      let t = null; const t0 = Date.now();
      while (t === null && Date.now() - t0 < 20000) { try { t = await s.js(cond); } catch (_) {} if (t === null) await sleep(P); }
      res[name].push(Math.round(t));
    } finally { await s.quit(); }
  }
  console.log(JSON.stringify({poll: P, W, runs: res, median: {branch: med(res.branch), main: med(res.main)}, ratio: +(med(res.branch) / med(res.main)).toFixed(3)}));
})();
