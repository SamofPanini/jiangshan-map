const {S, sleep} = require('../P1-S_browser/wd.js');
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const cam='return {x:+atlasApp.camera.x.toFixed(1), w:+atlasApp.camera.w.toFixed(1), year: atlasApp.year, person: !!atlasApp.activePerson, route: !!atlasApp.activeCustomRoute}';
(async()=>{ for (const [label, extra] of [['person xuanzang','&person=xuanzang'],['journey (custom route)','&journey=1']]) for (const port of [8765,8766]) { const s=await S.create(1440,900); try {
  await s.go(`http://127.0.0.1:${port}/index.html?${Q}${extra}`); await sleep(7000);
  const out=[await s.js(cam)];
  for (let i=0;i<3;i++){ const el=(await s.find('#act-step-next'))[0]; try{ await s.click(el);}catch(e){ out.push('ERR '+e.message.slice(0,60)); } await sleep(1800); out.push(await s.js(cam)); }
  console.log(label, port===8765?'branch':'main  ', JSON.stringify(out));
 } finally { await s.quit(); } } })();
