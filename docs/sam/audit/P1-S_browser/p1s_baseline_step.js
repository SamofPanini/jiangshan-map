const {S, sleep} = require('./wd.js');
const Q = 'year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
(async () => {
  const s = await S.create(1440,900);
  await s.go('http://127.0.0.1:8765/index.html?' + Q);
  for (let i=0;i<60;i++){ if (await s.js('return !!document.querySelector("#grp-sam-research [data-feature-id]")')) break; await sleep(200); }
  await sleep(800);
  const cam = await s.js(`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); return a.camera`);
  console.log('set', JSON.stringify(cam));
  const ids = await s.find('#act-step-next');
  for (const label of ['next','next','prev','prev','prev']) {
    await s.js(`document.getElementById('${label==='next'?'act-step-next':'act-step-prev'}').click()`); await sleep(1500);
    console.log(label, await s.js('return JSON.stringify([atlasApp.year, atlasApp.camera, location.search.slice(0,60), document.querySelectorAll("#grp-sam-research [data-feature-id]").length])'));
  }
  // scrubber-like direct setYear
  for (const y of [1946,1947,1948,1937,1938]) {
    await s.js(`atlasApp.jumpToYear(${y})`); await sleep(1500);
    console.log('setYear', y, await s.js('return JSON.stringify([atlasApp.year, atlasApp.camera])'));
  }
  await s.quit();
})().catch(e=>{console.error(e);process.exit(1)});
