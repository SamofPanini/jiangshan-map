// P1-S browser checks (WebKitGTK via WebKitWebDriver). Usage: node p1s_browser.js <width> <height> <outdir>
const {S, sleep, call} = require('./wd.js');
const fs = require('fs');
const [W, H, OUT] = [+process.argv[2] || 1440, +process.argv[3] || 900, process.argv[4] || '/tmp/p1s/out'];
fs.mkdirSync(OUT, {recursive: true});
const BASE = 'http://127.0.0.1:8765/index.html?';
const Q = 'year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const results = [];
const check = (name, ok, detail) => { results.push({name, ok: !!ok, detail}); console.log(ok ? 'PASS' : 'FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); };
const waitLayer = async (s) => { for (let i = 0; i < 80; i++) { if (await s.js('return !!(window.atlasApp && document.querySelector("#sam-research-layer-status") && (document.querySelector("#grp-sam-research [data-feature-id]") || /可见 0/.test(document.querySelector("#sam-research-layer-status").textContent)))')) return true; await sleep(200); } return false; };
const geom = `const b=(s)=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};}; return {panel:b('#sam-research-layer-status'), stepper:b('.year-stepper'), dock:b('#scrubber-dock'), key:b('#map-key'), br:b('#canvas-br-dock'), nav:b('#nav-bar'), inner:[innerWidth,innerHeight]};`;
const overlap = (a, c) => a && c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
(async () => {
  const s = await S.create(W, H);
  try {
    await s.go(BASE + Q);
    check('layer loads', await waitLayer(s));
    await sleep(600);
    let g = await s.js(geom);
    if (W <= 900) {
      check('narrow: panel starts collapsed', await s.js('return document.querySelector("#sam-research-layer-status").classList.contains("sam-collapsed")'));
      await s.shot(`${OUT}/collapsed_${W}.png`);
    }
    for (const k of ['stepper', 'dock', 'key', 'br']) check(`panel does not overlap ${k}`, !overlap(g.panel, g[k]), {panel: g.panel, other: g[k]});
    if (W <= 900) { await s.js('document.querySelector("#sam-research-layer-status .sam-collapse").click()'); await sleep(300); g = await s.js(geom); for (const k of ['stepper', 'dock', 'key', 'br']) check(`expanded panel does not overlap ${k}`, !overlap(g.panel, g[k]), {panel: g.panel, other: g[k]}); check('expanded panel stays under top bar', !g.nav || g.panel.t >= g.nav.b - 1, g.panel); }
    await s.shot(`${OUT}/panel_${W}.png`);
    const url0 = await s.url();
    check('URL carries research_view', /research_view=/.test(url0), url0);
    // zoom onto the flood area, then real clicks on the step buttons
    await s.js(`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); a._finishCameraMotion();`);
    await sleep(900);
    const cam0 = await s.js('return atlasApp.camera');
    const url1 = await s.url();
    check('camera settle writes research_view', url1.includes(`research_view=${[cam0.x, cam0.y, cam0.w, cam0.h].map((v) => v.toFixed(1)).join('%2C')}`) || url1.includes(`research_view=${[cam0.x, cam0.y, cam0.w, cam0.h].map((v) => v.toFixed(1)).join(',')}`), url1);
    for (const id of ['act-step-next', 'act-step-next', 'act-step-prev', 'act-step-prev']) {
      const el = (await s.find('#' + id))[0];
      let err = null; try { await s.click(el); } catch (e) { err = e.message; }
      await sleep(1400);
      const st = await s.js('return {year: atlasApp.year, cam: atlasApp.camera, n: document.querySelectorAll("#grp-sam-research [data-feature-id]").length}');
      check(`real click ${id} -> ${st.year} not intercepted`, !err, err);
      check(`view kept at ${st.year}`, Math.abs(st.cam.x - cam0.x) < 0.01 && Math.abs(st.cam.w - cam0.w) < 0.01, st.cam);
    }
    const yearNow = await s.js('return atlasApp.year');
    check('back at 1938 after two next + two prev', yearNow === 1938, yearNow);
    // real click on a research feature opens provenance
    // pick a research shape whose centre is not covered by HTML (panel, balloon): topmost element inside the map SVG
    if (W <= 900) { await s.js('const p=document.querySelector("#sam-research-layer-status"); if(!p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();'); await sleep(300); }
    const findHit = () => s.js(`const svg=atlasApp.svg; for (const e of document.querySelectorAll('#grp-sam-research [data-hit-for]')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<45||x>innerWidth-5||y>innerHeight-5) continue; const st=document.elementsFromPoint(x,y); if (!st.length||!svg.contains(st[0])) continue; const top=st.map(n=>n.closest&&n.closest('#grp-sam-research [data-hit-for], #grp-sam-research [data-feature-id]')).find(Boolean); if (top) return {id: top.getAttribute('data-hit-for')||top.getAttribute('data-feature-id'), x, y}; } return null`);
    const provText = () => s.js('const b=document.querySelector("#sam-research-layer-status .sam-provenance"); return b ? b.textContent : "NO-BOX(collapsed)"');
    const closeProv = async () => { await s.js('const b=document.querySelector("#sam-research-layer-status .sam-provenance button"); if (b) b.click();'); if (W <= 900) await s.js('const p=document.querySelector("#sam-research-layer-status"); if(!p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();'); await sleep(200); };
    let hit = await findHit();
    check('an uncovered research shape exists', !!hit, hit);
    await s.actions([{type: 'pointer', id: 'mouse', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', x: hit.x, y: hit.y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, {type: 'pointerUp', button: 0}]}]);
    await sleep(500);
    const prov = await provText();
    check('real mouse click opens provenance', prov && prov.startsWith('出处 ' + hit.id), {hit, prov: prov && prov.slice(0, 60)});
    // a drag starting on a feature must not select (and must pan)
    await closeProv(); hit = await findHit();
    await s.actions([{type: 'pointer', id: 'mouse', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', x: hit.x, y: hit.y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, {type: 'pointerMove', x: hit.x + 40, y: hit.y + 30, origin: 'viewport', duration: 200}, {type: 'pointerUp', button: 0}]}]);
    await sleep(900);
    await s.shot(`${OUT}/afterdrag_${W}.png`);
    const afterDrag = await s.js('const pb=document.querySelector("#sam-research-layer-status .sam-provenance"); return {cls: document.querySelector("#sam-research-layer-status").className, sel: pb ? pb.textContent.slice(0,20) : "点选(collapsed)", cam: atlasApp.camera, url: location.search}');
    check('drag from a feature pans and does not select', afterDrag.sel.startsWith('点选') && Math.abs(afterDrag.cam.x - cam0.x) > 1, afterDrag);
    check('drag updates research_view in URL', afterDrag.url.includes('research_view=' + encodeURIComponent([afterDrag.cam.x, afterDrag.cam.y, afterDrag.cam.w, afterDrag.cam.h].map((v) => v.toFixed(1)).join(','))) || afterDrag.url.includes('research_view=' + [afterDrag.cam.x, afterDrag.cam.y, afterDrag.cam.w, afterDrag.cam.h].map((v) => v.toFixed(1)).join(',')), afterDrag.url);
    // touch tap opens provenance
    await closeProv();
    const hit2 = await findHit();
    if (hit2) {
      let terr = null;
      try { await s.actions([{type: 'pointer', id: 'finger', parameters: {pointerType: 'touch'}, actions: [{type: 'pointerMove', x: hit2.x, y: hit2.y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, {type: 'pointerUp', button: 0}]}]); } catch (e) { terr = e.message; }
      await sleep(500);
      const p2 = await provText();
      check('touch tap opens provenance', !terr && p2.startsWith('出处 ' + hit2.id), {terr, hit2, p2: p2.slice(0, 50)});
    }
    // select, reload from URL
    await closeProv(); hit = await findHit();
    await s.actions([{type: 'pointer', id: 'mouse', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', x: hit.x, y: hit.y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, {type: 'pointerUp', button: 0}]}]);
    await sleep(300);
    const camA = await s.js('return atlasApp.camera');
    await sleep(900);
    const urlSel = await s.url();
    check('URL carries research_selected', /research_selected=/.test(urlSel), urlSel);
    await s.go(urlSel);
    await waitLayer(s); await sleep(1500);
    check('tap does not change year or add trace', !/trace=/.test(urlSel) && /year=1938/.test(urlSel), urlSel);
    const rest = await s.js('return {cam: atlasApp.camera, year: atlasApp.year, prov: ((document.querySelector("#sam-research-layer-status .sam-provenance")||{}).textContent||"NO-BOX").slice(0,40), cls: document.querySelector("#sam-research-layer-status").className, url: location.search}');
    const vb = [camA.x, camA.y, camA.w, camA.h].map((v) => +v.toFixed(1));
    check('reload restores view', Math.abs(rest.cam.x - vb[0]) < 0.06 && Math.abs(rest.cam.y - vb[1]) < 0.06 && Math.abs(rest.cam.w - vb[2]) < 0.06, {rest: rest.cam, vb});
    check('reload restores selection', rest.prov.startsWith('出处 '), rest.prov);
    // export scene (capture the blob instead of downloading)
    await s.js(`window.__sceneText=null; const orig=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){ if(this.download){ fetch(this.href).then(r=>r.text()).then(t=>{window.__sceneText=t; window.__sceneName=this.download;}); return;} return orig.call(this); };`);
    if (W <= 900) await s.js('const p=document.querySelector("#sam-research-layer-status"); if(p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();');
    await s.js('[...document.querySelectorAll("#sam-research-layer-status button")].find(b=>b.textContent==="导出场景").click()');
    let sceneText = null; for (let i = 0; i < 40 && !sceneText; i++) { await sleep(150); sceneText = await s.js('return window.__sceneText'); }
    check('export scene produces JSON', !!sceneText);
    const sceneName = await s.js('return window.__sceneName');
    fs.writeFileSync(`${OUT}/${sceneName}`, sceneText);
    const scene = JSON.parse(sceneText);
    check('scene records dataset sha256', scene.data.find((d) => d.role === 'dataset').sha256.length === 64, scene.data.map((d) => d.role + ':' + d.sha256.slice(0, 12)));
    // move away, then restore from the file via the file input
    await s.go(BASE + 'year=1946&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json');
    await waitLayer(s); await sleep(800);
    const input = (await s.find('#sam-research-scene-file'))[0];
    await call('POST', s.p('/element/' + input + '/value'), {text: `${OUT}/${sceneName}`});
    for (let i = 0; i < 50; i++) { await sleep(200); const u = await s.url(); if (u.includes('year=1938')) break; }
    await waitLayer(s); await sleep(1500);
    const rs = await s.js('return {year: atlasApp.year, cam: atlasApp.camera, note: (document.querySelector("#sam-research-layer-status .sam-scene-note")||{}).textContent||null, prov: (document.querySelector("#sam-research-layer-status .sam-provenance")||{}).textContent||"", date: new URLSearchParams(location.search).get("research_date")}');
    check('restore from scene file: year, date, view, selection, note', rs.year === scene.state.year && rs.date === scene.state.research_date && Math.abs(rs.cam.x - scene.state.view.x) < 0.06 && rs.prov.startsWith('出处 ') && /已按场景恢复/.test(rs.note || ''), rs);
    await s.shot(`${OUT}/restored_${W}.png`);
    // tampered data hash must refuse
    const bad = JSON.parse(sceneText); bad.data[0].sha256 = '0'.repeat(64);
    fs.writeFileSync(`${OUT}/bad_hash.json`, JSON.stringify(bad));
    const before = await s.url();
    const input2 = (await s.find('#sam-research-scene-file'))[0];
    if (W <= 900) await s.js('const p=document.querySelector("#sam-research-layer-status"); if(p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();');
    await call('POST', s.p('/element/' + input2 + '/value'), {text: `${OUT}/bad_hash.json`});
    await sleep(2500);
    const rb = await s.js('return (document.querySelector("#sam-research-layer-status .sam-scene-note")||{}).textContent||null');
    check('tampered hash refused, page not reloaded', /数据与场景记录不一致/.test(rb || '') && (await s.url()) === before, rb);
    const badState = JSON.parse(sceneText); badState.state.year = 1939;
    fs.writeFileSync(`${OUT}/bad_state.json`, JSON.stringify(badState));
    await call('POST', s.p('/element/' + input2 + '/value'), {text: `${OUT}/bad_state.json`});
    await sleep(1500);
    const rb2 = await s.js('return (document.querySelector("#sam-research-layer-status .sam-scene-note")||{}).textContent||null');
    check('state/query mismatch refused', /state does not match query/.test(rb2 || ''), rb2);
    // acceptance F3: version fields, byte counts and the script list are checked too
    for (const [label, mutate, expected] of [
      ['dataset_revision edited', (x) => { x.data[0].dataset_revision = 'r0'; }, /dataset_revision 记录 r0/],
      ['bytes edited', (x) => { x.data[1].bytes += 1; }, /字节数 记录/],
      ['script entry removed', (x) => { x.code.scripts.pop(); }, /must list exactly/],
    ]) {
      const bad3 = JSON.parse(sceneText); mutate(bad3);
      fs.writeFileSync(`${OUT}/bad_${label.replace(/\W+/g, '_')}.json`, JSON.stringify(bad3));
      const before3 = await s.url();
      await call('POST', s.p('/element/' + input2 + '/value'), {text: `${OUT}/bad_${label.replace(/\W+/g, '_')}.json`});
      await sleep(2000);
      const note3 = await s.js('return (document.querySelector("#sam-research-layer-status .sam-scene-note")||{}).textContent||null');
      check(`${label} refused`, expected.test(note3 || '') && (await s.url()) === before3, note3);
    }
    check('restore note names what was checked', /数据的哈希、字节数与版本一致/.test(rs.note || ''), rs.note);
    await s.shot(`${OUT}/refused_${W}.png`);
    const errs = await s.js('return window.__errs || null');
  } finally { await s.quit(); }
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(`${OUT}/results_${W}x${H}.json`, JSON.stringify(results, null, 1));
  console.log(`${W}x${H}: ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
