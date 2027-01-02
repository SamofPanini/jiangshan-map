const {S, sleep, ctl} = require('./wd.js');
const Q = 'year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json&research_view=579.5,358.7,120.0,100.0';
(async () => {
  let fails = 0;
  for (const block of ['js/sam/legacy_fingerprint.js', 'js/sam/research_layer.js']) for (const [w,h] of [[1440,900],[820,1180],[447,844]]) {
    await ctl(8765, 'block=' + encodeURIComponent(block.replace(/\./g, '\\.')));
    const s = await S.create(w,h); try {
      await s.go('http://127.0.0.1:8765/index.html?' + Q);
      for (let i=0;i<60;i++){ if (await s.js('return !!document.getElementById("sam-research-load-error") && !!window.atlasApp')) break; await sleep(200); } await sleep(1200);
      const r = await s.js(`const b=(e)=>{if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom};};
        const n=document.getElementById('sam-research-load-error'); const nb=b(n);
        const cx=(nb.l+nb.r)/2, cy=(nb.t+nb.b)/2;
        const under=document.elementsFromPoint(nb.l+4,nb.t+4).slice(0,4).map(e=>e.tagName+'#'+e.id+'.'+String(e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className).slice(0,20));
        const others=['#map-search-box','#map-key','#scrubber-dock','#canvas-br-dock','#nav-bar'].map(s=>[s,b(document.querySelector(s))]);
        const texts=[...document.querySelectorAll('body *')].filter(e=>e.id!=='sam-research-load-error'&&e.children.length===0&&e.textContent.trim()&&getComputedStyle(e).visibility!=='hidden'&&e.offsetParent!==null&&!e.closest('svg')).map(e=>[e,b(e)]).filter(([e,x])=>x.r>nb.l&&x.l<nb.r&&x.b>nb.t&&x.t<nb.b).map(([e])=>e.tagName+'#'+e.id+'.'+e.className+':'+e.textContent.trim().slice(0,20));
        return {nb, count: document.querySelectorAll('#sam-research-load-error,.sam-research-fatal').length, under, others, coveredTexts: texts, year: atlasApp.year, url: location.search.includes('research_view=579.5')}`);
      const ok = r.count === 1 && r.coveredTexts.length === 0 && r.url;
      if (!ok) fails++;
      console.log(ok ? 'PASS' : 'FAIL', block, w, JSON.stringify(r));
      await s.shot(`/tmp/p1s/out/notice_${block.split('/').pop()}_${w}.png`);
    } finally { await s.quit(); }
  }
  await ctl(8765, '');
  process.exit(fails ? 1 : 0);
})().catch(e=>{console.error(e);process.exit(2)});
