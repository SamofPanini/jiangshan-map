// P1-S acceptance: independent WebKit checks. Usage: node acc_browser.js <W> <H> <port> <outdir> [groups]
const {S, sleep, ctl} = require('../P1-S_browser/wd.js');
const fs = require('fs');
const [W, H, PORT, OUT] = [+process.argv[2], +process.argv[3], +process.argv[4] || 8765, process.argv[5] || '/tmp/p1s-acc/out'];
const GROUPS = (process.argv[6] || 'geom,url,lock,click,scene,touch').split(',');
fs.mkdirSync(OUT, {recursive: true});
const ROOT = `http://127.0.0.1:${PORT}/index.html?`;
const DATA = 'research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json';
const PROV = 'research_provenance=data/sam/huanghe1938/provenance_v3.json';
const Q = `year=1938&${DATA}&research_date=1938-06-14&${PROV}`;
const results = [];
const check = (group, name, ok, detail) => { results.push({group, name, ok: !!ok, detail}); console.log(ok ? 'PASS' : 'FAIL', `[${group}]`, name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); };
const note = (group, name, detail) => { results.push({group, name, ok: null, detail}); console.log('NOTE', `[${group}]`, name, JSON.stringify(detail).slice(0, 400)); };

async function open(s, query) {
  await s.go(ROOT + query);
  for (let i = 0; i < 100; i++) {
    const st = await s.js('const p=document.querySelector("#sam-research-layer-status"); return {app: !!window.atlasApp, text: p ? p.textContent : null}');
    if (st.app && st.text && !/加载中/.test(st.text) && (/可见|未启用|配置错误|不合格|不兼容/.test(st.text))) { await sleep(700); return st.text; }
    await sleep(150);
  }
  return null;
}
const panelText = (s) => s.js('const p=document.querySelector("#sam-research-layer-status"); return p ? p.textContent : null');
const cam = (s) => s.js('const c=atlasApp.camera; return {x:c.x,y:c.y,w:c.w,h:c.h}');
const sameCam = (a, b, tol = 0.06) => Math.abs(a.x - b.x) < tol && Math.abs(a.y - b.y) < tol && Math.abs(a.w - b.w) < tol;
const url = async (s) => decodeURIComponent(await s.url());
const param = (u, k) => new URL(u).searchParams.get(k);
const expand = (s) => s.js('const p=document.querySelector("#sam-research-layer-status"); if(p && p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();');
const collapse = (s) => s.js('const p=document.querySelector("#sam-research-layer-status"); if(p && !p.classList.contains("sam-collapsed")) p.querySelector(".sam-collapse").click();');
const zoomFlood = (s) => s.js(`const a=atlasApp; const [x,y]=a.projector.toScreen(114.6,34.2); a._cancelCameraAnimation(); a.camera={x:x-60,y:y-40,w:120,h:100,zoom:1000/120}; a._applyCamera(true); a._finishCameraMotion();`);
const mouseTap = (s, x, y, holdMs = 0) => s.actions([{type: 'pointer', id: 'mouse', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', x, y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, ...(holdMs ? [{type: 'pause', duration: holdMs}] : []), {type: 'pointerUp', button: 0}]}]).then(() => s.actions && null);
const touchTap = (s, x, y, holdMs = 0) => s.actions([{type: 'pointer', id: 'finger', parameters: {pointerType: 'touch'}, actions: [{type: 'pointerMove', x, y, origin: 'viewport'}, {type: 'pointerDown', button: 0}, ...(holdMs ? [{type: 'pause', duration: holdMs}] : []), {type: 'pointerUp', button: 0}]}]);
// A point: research shape topmost inside the SVG (or under an upstream SVG node), and where the top of the stack is.
const hitScan = (s) => s.js(`const svg=atlasApp.svg; const out=[]; for (const e of document.querySelectorAll('#grp-sam-research [data-hit-for]')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<50||x>innerWidth-5||y>innerHeight-5) continue; const st=document.elementsFromPoint(x,y); if(!st.length) continue; const top=st[0]; const tr=st.map(n=>n.closest&&n.closest('#grp-sam-research [data-hit-for], #grp-sam-research [data-feature-id]')).find(Boolean); out.push({id: tr ? (tr.getAttribute('data-hit-for')||tr.getAttribute('data-feature-id')) : e.getAttribute('data-hit-for'), x, y, inSvg: svg.contains(top), topCls: (top.getAttribute&&top.getAttribute('class'))||top.tagName, evHit: !!(top.classList&&top.classList.contains('ev-hit'))}); } return out;`);
const upstreamState = (s) => s.js('const b=document.querySelector(".milestone-balloon, #milestone-balloon"); return {year: atlasApp.year, trace: new URL(location.href).searchParams.get("trace"), event: new URL(location.href).searchParams.get("event"), balloonHidden: b ? b.classList.contains("is-hidden") : null, activeM: atlasApp.activeMilestone ? (atlasApp.activeMilestone.milestone && (atlasApp.activeMilestone.milestone.id || atlasApp.activeMilestone.milestone.year)) : null, genealogy: !!document.querySelector(".genealogy-panel:not(.is-hidden), #genealogy-panel:not(.is-hidden)"), pointers: atlasApp.activePointers ? atlasApp.activePointers.size : null, drag: !!atlasApp.dragState, pinch: !!atlasApp.pinchState}');
const provBox = (s) => s.js('const b=document.querySelector("#sam-research-layer-status .sam-provenance"); return b ? b.textContent.slice(0,80) : null');
const selectedNow = (s) => s.js('const u=new URL(location.href); return u.searchParams.get("research_selected")');

const geomJs = `const b=(e)=>{ if(!e) return null; const r=e.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return null; const cs=getComputedStyle(e); if(cs.visibility==='hidden'||cs.display==='none') return null; return {l:r.left,t:r.top,r:r.right,b:r.bottom};}; const q=(s)=>b(document.querySelector(s));
 const targets={}; for (const sel of ['#act-step-prev','#act-step-next','#scrubber-handle','#scrubber-track','#inp-year','#map-key','#canvas-br-dock','#mobile-dock-bar','#mobile-peek-text','#dynasty-summary','#map-search-box','#nav-bar','#act-mobile-toggle-dock','#act-mobile-chronicle']) targets[sel]=q(sel);
 return {panel:q('#sam-research-layer-status'), notice:q('#sam-research-load-error'), targets, inner:[innerWidth,innerHeight]};`;
const overlap = (a, c) => a && c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
// For each target: is its centre (and four inset points) actually reachable, i.e. topmost is the target or inside it?
const reachJs = (sel) => `const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return null; if(getComputedStyle(e).pointerEvents==='none'||r.bottom<0||r.top>innerHeight) return null; const pts=[[.5,.5],[.15,.5],[.85,.5],[.5,.2],[.5,.8]].map(([a,c])=>[r.left+r.width*a,r.top+r.height*c]); return pts.map(([x,y])=>{const t=document.elementFromPoint(x,y); return !!t && (t===e||e.contains(t)||t.contains(e));});`;

async function geomGroup(s, label) {
  const g = await s.js(geomJs);
  for (const [sel, box] of Object.entries(g.targets)) {
    if (!box || sel === '#nav-bar' || sel === '#map-search-box') continue;
    check('geom', `${label}: panel clear of ${sel}`, !overlap(g.panel, box), {panel: g.panel, box});
    const reach = await s.js(reachJs(sel));
    if (reach) check('geom', `${label}: ${sel} reachable at 5 points`, reach.every(Boolean), reach);
  }
  if (g.targets['#nav-bar']) check('geom', `${label}: panel under top bar`, g.panel.t >= g.targets['#nav-bar'].b - 1, {panel: g.panel, nav: g.targets['#nav-bar']});
  check('geom', `${label}: panel inside viewport`, g.panel.l >= 0 && g.panel.t >= 0 && g.panel.r <= g.inner[0] && g.panel.b <= g.inner[1], g.panel);
  return g;
}

(async () => {
  const s = await S.create(W, H);
  try {
    if (GROUPS.includes('geom')) {
      await open(s, Q);
      await geomGroup(s, W <= 900 ? 'collapsed' : 'default');
      await s.shot(`${OUT}/acc_geom_default_${W}.png`);
      if (W <= 900) { await expand(s); await sleep(300); await geomGroup(s, 'expanded'); await s.shot(`${OUT}/acc_geom_expanded_${W}.png`); await collapse(s); }
      // legend toggled (upstream legend changes size): panel must follow
      const keyBtn = await s.js('const b=document.querySelector("#map-key button, #map-key .map-key-toggle, #map-key [aria-expanded]"); if(b){b.click(); return b.id||b.className;} return null');
      await sleep(600);
      if (keyBtn) { await expand(s); await sleep(200); await geomGroup(s, `legend toggled (${keyBtn})`); await s.shot(`${OUT}/acc_geom_legend_${W}.png`); }
      else note('geom', 'no legend toggle found', null);
      // with provenance open (tallest panel)
      await zoomFlood(s); await sleep(800);
      await s.js('const e=document.querySelector("#grp-sam-research [data-hit-for]"); if(e) e.dispatchEvent(new MouseEvent("click",{bubbles:true}));');
      await sleep(400); await expand(s); await sleep(200);
      await geomGroup(s, 'provenance open');
      await s.shot(`${OUT}/acc_geom_prov_${W}.png`);
    }

    if (GROUPS.includes('url')) {
      const bad = [
        ['view not numbers', `${Q}&research_view=a,b,c,d`],
        ['view 5 parts', `${Q}&research_view=1,2,120,100,5`],
        ['view width 20', `${Q}&research_view=500,300,20,20`],
        ['view width 5000', `${Q}&research_view=500,300,5000,4000`],
        ['view exponent', `${Q}&research_view=5e2,300,120,100`],
        ['view x huge', `${Q}&research_view=99999,300,120,100`],
        ['visible=1', `${Q}&research_visible=1`],
        ['lock=false', `${Q}&research_view_lock=false`],
        ['visible twice', `${Q}&research_visible=0&research_visible=0`],
        ['selected without provenance', `year=1938&${DATA}&research_date=1938-06-14&research_selected=hh-x`],
        ['selected bad chars', `${Q}&research_selected=%3Cscript%3E`],
      ];
      for (const [name, q] of bad) {
        const t = await open(s, q);
        const st = await s.js('return {n: document.querySelectorAll("#grp-sam-research [data-feature-id]").length, year: atlasApp && atlasApp.year, map: document.querySelectorAll("#map-svg path, svg path").length}');
        check('url', `rejects ${name}`, t && /配置错误/.test(t) && st.n === 0 && st.map > 10, {t: t && t.slice(0, 120), st});
      }
      // duplicate research_view: first silently used?
      {
        const t = await open(s, `${Q}&research_view=500.0,300.0,120.0,100.0&research_view=10.0,10.0,900.0,700.0`);
        const c = await cam(s);
        note('url', 'duplicate research_view (two values)', {t: t && t.slice(0, 60), cam: c});
      }
      // unknown selected id
      {
        const t = await open(s, `${Q}&research_selected=no-such-feature`);
        check('url', 'unknown selected id reported, not guessed', /不在当前数据/.test(await panelText(s)) && !/^出处 /.test((await provBox(s))||''), (await provBox(s)));
        const u = await url(s);
        note('url', 'URL after unknown selected id', {selected: param(u, 'research_selected')});
      }
      // a good restore URL: view + selected + lock off + hidden layer + lang
      {
        const ids = await (async () => { await open(s, Q); return s.js('return Array.from(document.querySelectorAll("#grp-sam-research [data-feature-id]"), e=>e.getAttribute("data-feature-id"))'); })();
        const id = ids[0];
        const v = '575.5,352.0,130.0,110.0';
        await open(s, `${Q}&research_view=${v}&research_selected=${id}&lang=zh-tw`);
        const c = await cam(s); const u = await url(s);
        const [x, y, w] = v.split(',').map(Number);
        check('url', 'view restored from URL', Math.abs(c.x - x) < 0.06 && Math.abs(c.y - y) < 0.06 && Math.abs(c.w - w) < 0.06, {c, v});
        await expand(s); await sleep(200);
        check('url', 'selection restored from URL', ((await provBox(s)) || '').includes(id), {id, box: await provBox(s)});
        check('url', 'URL keeps view/selected/lang after boot', param(u, 'research_view') === v && param(u, 'research_selected') === id && param(u, 'lang') === 'zh-tw', u);
        await open(s, `${Q}&research_view=${v}&research_visible=0&research_view_lock=0`);
        const st = await s.js('return {n: document.querySelectorAll("#grp-sam-research [data-feature-id]").length, boxes: Array.from(document.querySelectorAll("#sam-research-layer-status input[type=checkbox]"), i=>i.checked)}');
        check('url', 'research_visible=0 hides layer, lock=0 unticks lock', st.n === 0 && st.boxes[0] === false && st.boxes[1] === false, st);
        const u2 = await url(s);
        check('url', 'flags survive in URL', param(u2, 'research_visible') === '0' && param(u2, 'research_view_lock') === '0', u2);
      }
      // research_view together with upstream deep-link params that frame the camera
      for (const extra of ['event=1938-huayuankou', 'trace=114.6,34.2', 'polity=ROC']) {
        const v = '575.5,352.0,130.0,110.0';
        await open(s, `${Q}&research_view=${v}&${extra}`);
        await sleep(2500);
        const c = await cam(s); const u = await url(s);
        const [x, y, w] = v.split(',').map(Number);
        note('url', `research_view with ${extra}: camera after 2.5 s`, {kept: Math.abs(c.x - x) < 0.06 && Math.abs(c.w - w) < 0.06, c, year: await s.js('return atlasApp.year'), extraKept: u.includes(extra.split('=')[0] + '=')});
      }
      // plain link unaffected
      {
        await s.go(ROOT + 'year=1938'); await sleep(2500);
        await s.js(`const a=atlasApp; a.camera={x:500,y:300,w:200,h:150,zoom:5}; a._applyCamera(true); a._finishCameraMotion();`); await sleep(900);
        const u = await url(s);
        check('url', 'plain (non-research) URL gets no research_* params', !/research/.test(u), u);
      }
    }

    if (GROUPS.includes('lock')) {
      const stepClick = async (id) => { const el = (await s.find('#' + id))[0]; let err = null; try { await s.click(el); } catch (e) { err = e.message; } await sleep(1500); return err; };
      await open(s, Q); await zoomFlood(s); await sleep(900);
      const c0 = await cam(s);
      for (const id of ['act-step-next', 'act-step-prev']) {
        const err = await stepClick(id);
        const c = await cam(s); const y = await s.js('return atlasApp.year');
        check('lock', `lock on: ${id} real click (year ${y}) keeps view`, !err && sameCam(c, c0), {err, c});
      }
      // keyboard arrows
      await s.js('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
      await s.actions([{type: 'key', id: 'kb', actions: [{type: 'keyDown', value: '\uE014'}, {type: 'keyUp', value: '\uE014'}]}]); await sleep(1500);
      let c = await cam(s); let y = await s.js('return atlasApp.year');
      check('lock', `lock on: ArrowRight (year ${y}) keeps view`, sameCam(c, c0), {c, y});
      await s.actions([{type: 'key', id: 'kb', actions: [{type: 'keyDown', value: '\uE012'}, {type: 'keyUp', value: '\uE012'}]}]); await sleep(1500);
      // chronicle entry click
      const chron = await s.js(`const lis=Array.from(document.querySelectorAll('#chronicle-pane li')); const li=lis.find(l=>/194[0-5]/.test(l.textContent))||lis[0]; if(!li) return null; li.scrollIntoView({block:'center'}); return li.textContent.slice(0,30);`);
      if (chron) {
        const li = (await s.find('#chronicle-pane li')); // real click on the chosen one
        const idx = await s.js(`const lis=Array.from(document.querySelectorAll('#chronicle-pane li')); return lis.findIndex(l=>/194[0-5]/.test(l.textContent));`);
        let err = null; try { await s.click(li[Math.max(0, idx)]); } catch (e) { err = e.message; }
        await sleep(1800);
        c = await cam(s); y = await s.js('return atlasApp.year');
        check('lock', `lock on: chronicle entry "${chron}" (year ${y}) keeps view`, !err && sameCam(c, c0), {err, c});
      } else note('lock', 'chronicle pane has no entries visible at this width', null);
      // URL view still equal
      let u = await url(s);
      check('lock', 'URL research_view unchanged after year changes', param(u, 'research_view') === [c0.x, c0.y, c0.w, c0.h].map((v) => v.toFixed(1)).join(','), u);
      // non-year flights still work with lock on: reset camera button
      const reset = await s.js('const b=document.getElementById("act-reset-camera"); if(!b) return null; b.click(); return true;');
      await sleep(1500);
      c = await cam(s);
      if (reset) check('lock', 'lock on: reset-camera button still moves camera', !sameCam(c, c0), c); else note('lock', 'reset-camera button absent', null);
      // lock off -> upstream framing back
      await open(s, `${Q}&research_view_lock=0`); await zoomFlood(s); await sleep(900);
      const d0 = await cam(s);
      await stepClick('act-step-next');
      const d1 = await cam(s);
      check('lock', 'lock off: step re-frames camera like upstream', !sameCam(d0, d1), {d0, d1});
      // ticking lock in panel writes URL and takes effect without reload
      await open(s, `${Q}&research_view_lock=0`); await expand(s);
      await s.js('const i=document.querySelectorAll("#sam-research-layer-status input[type=checkbox]")[1]; i.click();'); await sleep(900);
      u = await url(s);
      check('lock', 'ticking lock removes research_view_lock=0 from URL', param(u, 'research_view_lock') === null, u);
      await zoomFlood(s); await sleep(900); const e0 = await cam(s); await collapse(s);
      await stepClick('act-step-next'); const e1 = await cam(s);
      check('lock', 'lock ticked at runtime keeps view on step', sameCam(e0, e1), {e0, e1});
      // play button (autoplay) with lock: note only
      // main comparison: step moves camera on main (baseline behaviour)
    }

    if (GROUPS.includes('click')) {
      await open(s, Q); await zoomFlood(s); await sleep(900); await collapse(s); await sleep(200);
      const scan = await hitScan(s);
      const top = scan.reduce((m, h) => { m[h.inSvg ? (h.evHit ? 'svg-evhit' : 'svg-other') : 'html'] = (m[h.inSvg ? (h.evHit ? 'svg-evhit' : 'svg-other') : 'html'] || 0) + 1; return m; }, {});
      note('click', 'research hit centres by topmost element', top);
      const under = scan.find((h) => h.inSvg && h.evHit);
      const clear = scan.find((h) => h.inSvg && !h.evHit);
      const htmlCovered = scan.find((h) => !h.inSvg);
      for (const [name, h] of [['under .ev-hit', under], ['uncovered in SVG', clear]]) {
        if (!h) { note('click', `no research point ${name}`, null); continue; }
        await open(s, Q); await zoomFlood(s); await sleep(900); await collapse(s); await sleep(200);
        const before = await upstreamState(s);
        await mouseTap(s, h.x, h.y); await sleep(700);
        const after = await upstreamState(s);
        await expand(s); await sleep(150);
        const box = await provBox(s);
        check('click', `mouse click research shape ${name} opens provenance`, box && box.includes(h.id), {h, box});
        check('click', `mouse click ${name}: no upstream trace/year jump`, after.year === 1938 && !after.trace, {before, after});
        check('click', `mouse click ${name}: upstream pointer state clean`, after.pointers === 0 && !after.drag && !after.pinch, after);
        note('click', `mouse click ${name}: balloon/milestone before→after`, {b: [before.balloonHidden, before.activeM], a: [after.balloonHidden, after.activeM]});
        // next drag still pans
        await collapse(s); await sleep(200);
        const c1 = await cam(s);
        await s.actions([{type: 'pointer', id: 'mouse', parameters: {pointerType: 'mouse'}, actions: [{type: 'pointerMove', x: Math.round(W / 2), y: Math.round(H / 2), origin: 'viewport'}, {type: 'pointerDown', button: 0}, {type: 'pointerMove', x: Math.round(W / 2) + 60, y: Math.round(H / 2) + 20, origin: 'viewport', duration: 250}, {type: 'pointerUp', button: 0}]}]);
        await sleep(900);
        check('click', `after research click (${name}), a drag still pans`, !sameCam(c1, await cam(s)), await cam(s));
      }
      if (htmlCovered) note('click', 'research point covered by HTML (not taken, by design)', htmlCovered);
      // upstream clicks with provenance on: on an .ev-hit that has no research shape under it
      await open(s, Q); await collapse(s); await sleep(300);
      const ev = await s.js(`const svg=atlasApp.svg; for (const e of document.querySelectorAll('.ev-hit')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<50||x>innerWidth-5||y>innerHeight-5) continue; const st=document.elementsFromPoint(x,y); if (st[0]!==e) continue; if (st.some(n=>n.closest&&n.closest('#grp-sam-research'))) continue; return {x,y,yr:e.parentNode.getAttribute('data-year'), idx:e.parentNode.getAttribute('data-idx')}; } return null`);
      if (ev) {
        const b = await upstreamState(s);
        await mouseTap(s, ev.x, ev.y); await sleep(900);
        const a = await upstreamState(s);
        note('click', 'provenance on: click an .ev-hit with no research under it (upstream action)', {ev, b, a, sel: await selectedNow(s)});
        // same on a research-free page (main behaviour reference)
        await s.go(ROOT + 'year=1938'); await sleep(3000);
        const ev2 = await s.js(`for (const e of document.querySelectorAll('.ev-hit')) { const r=e.getBoundingClientRect(); const x=Math.round(r.left+r.width/2), y=Math.round(r.top+r.height/2); if (x<5||y<50||x>innerWidth-5||y>innerHeight-5) continue; if (document.elementFromPoint(x,y)!==e) continue; return {x,y,yr:e.parentNode.getAttribute('data-year'), idx:e.parentNode.getAttribute('data-idx')}; } return null`);
        if (ev2) { const b2 = await upstreamState(s); await mouseTap(s, ev2.x, ev2.y); await sleep(900); note('click', 'plain page: click .ev-hit (reference)', {ev2, b2, a2: await upstreamState(s)}); }
      } else note('click', 'no uncovered .ev-hit found', null);
      // empty-map click still traces (upstream) with provenance on
      await open(s, Q); await collapse(s); await sleep(300);
      const empty = await s.js(`const svg=atlasApp.svg; for (let yy=Math.round(innerHeight*0.35); yy<innerHeight*0.6; yy+=17) for (let xx=Math.round(innerWidth*0.3); xx<innerWidth*0.7; xx+=23) { const st=document.elementsFromPoint(xx,yy); if(!st.length||!svg.contains(st[0])) continue; if (st.some(n=>n.closest&&(n.closest('#grp-sam-research')||n.closest('.ev-hit')||n.closest('.milestone-pin')||n.closest('[data-lng]')))) continue; return {x:xx,y:yy,top:st[0].tagName+'.'+(st[0].getAttribute('class')||'')}; } return null`);
      if (empty) {
        const b = await upstreamState(s); await mouseTap(s, empty.x, empty.y); await sleep(1200);
        const a = await upstreamState(s);
        check('click', 'provenance on: click on empty map still does upstream action (trace or no-op), no research selection', !(await selectedNow(s)), {empty, b, a});
      }
    }

    if (GROUPS.includes('touch')) {
      await open(s, Q); await zoomFlood(s); await sleep(900); await collapse(s); await sleep(200);
      let h = (await hitScan(s)).find((x) => x.inSvg);
      if (h) {
        await touchTap(s, h.x, h.y); await sleep(700);
        const a = await upstreamState(s); await expand(s); await sleep(150);
        check('touch', 'touch tap opens provenance', ((await provBox(s)) || '').includes(h.id), {h, box: await provBox(s)});
        check('touch', 'touch tap: no trace, pointers clean', a.year === 1938 && !a.trace && a.pointers === 0 && !a.pinch, a);
        // long press on a research shape (upstream opens genealogy after 460 ms)
        await open(s, Q); await zoomFlood(s); await sleep(900); await collapse(s); await sleep(200);
        h = (await hitScan(s)).find((x) => x.inSvg);
        await touchTap(s, h.x, h.y, 900); await sleep(900);
        const lp = await upstreamState(s);
        const lpUrl = await url(s);
        note('touch', 'long press 900 ms on research shape', {lp, selected: await selectedNow(s), trace: param(lpUrl, 'trace'), genealogyish: await s.js('return Array.from(document.querySelectorAll("[id*=genealogy],[class*=genealogy]")).filter(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&!e.classList.contains("is-hidden")}).map(e=>e.id||e.className).slice(0,4)')});
        await s.shot(`${OUT}/acc_longpress_${W}.png`);
        // two quick taps: second one also selects (no stuck pointer)
        await open(s, Q); await zoomFlood(s); await sleep(900); await collapse(s); await sleep(200);
        const hs = (await hitScan(s)).filter((x) => x.inSvg);
        if (hs.length >= 2) {
          const other = hs.find((x) => x.id !== hs[0].id) || hs[1];
          await touchTap(s, hs[0].x, hs[0].y); await sleep(400); await collapse(s); await sleep(200);
          await touchTap(s, other.x, other.y); await sleep(600);
          const st = await upstreamState(s);
          check('touch', 'second tap after a research tap also selects; no pinch state', (await selectedNow(s)) === other.id && !st.pinch && st.pointers === 0, {sel: await selectedNow(s), want: other.id, st});
        }
      } else note('touch', 'no research point in SVG at this width', null);
    }

    if (GROUPS.includes('scene')) {
      await open(s, Q); await zoomFlood(s); await sleep(900);
      const fid = await s.js('return document.querySelector("#grp-sam-research [data-feature-id]").getAttribute("data-feature-id")');
      await s.js(`document.querySelector('#grp-sam-research [data-feature-id="${fid}"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))`); await sleep(900);
      const viewAtExport = await cam(s);
      // capture download
      await s.js(`window.__dl=null; const orig=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){ if(this.download){ window.__dlName=this.download; fetch(this.href).then(r=>r.text()).then(t=>{window.__dl=t;}); return; } return orig.call(this); };`);
      await expand(s);
      await s.js('Array.from(document.querySelectorAll("#sam-research-layer-status button")).find(b=>b.textContent==="导出场景").click()');
      let text = null; for (let i = 0; i < 60 && !text; i++) { await sleep(200); text = await s.js('return window.__dl'); }
      check('scene', 'export produces a file', !!text, await s.js('return window.__dlName'));
      if (!text) throw new Error('no scene');
      fs.writeFileSync(`${OUT}/acc_scene_${W}.json`, text);
      const scene = JSON.parse(text);
      check('scene', 'export records 4 data hashes + 4 script hashes + dataset revision', scene.data.length === 4 && scene.code.scripts.length === 4 && scene.data[0].dataset_revision !== undefined, {data: scene.data.map((d) => d.role), rev: scene.data[0].dataset_revision, stage: scene.data[0].stage});
      check('scene', 'export state matches live view and selection', scene.state.selected === fid && Math.abs(scene.state.view.w - viewAtExport.w) < 0.06 && scene.state.year === 1938 && scene.state.research_date === '1938-06-14', scene.state);
      // restore helper: open a different research page, feed file via the input
      const restore = async (obj, label, rawText) => {
        await open(s, `year=1946&${DATA}&${PROV}`);
        const before = await url(s);
        await s.js(`const t=arguments[0]; const f=new File([t],'s.json',{type:'application/json'}); const dt=new DataTransfer(); dt.items.add(f); const i=document.getElementById('sam-research-scene-file'); i.files=dt.files; i.dispatchEvent(new Event('change'));`, rawText !== undefined ? rawText : JSON.stringify(obj));
        await sleep(2500);
        for (let i = 0; i < 40; i++) { const t = await s.js('return !!window.atlasApp && !!document.querySelector("#sam-research-layer-status")'); if (t) break; await sleep(200); }
        await sleep(1200);
        const after = await url(s);
        await expand(s); await sleep(200);
        return {moved: before !== after, after, text: await panelText(s), cam: await cam(s), year: await s.js('return atlasApp.year')};
      };
      const good = await restore(scene, 'good');
      check('scene', 'good file restores year/date/view/selection', good.moved && good.year === 1938 && param(good.after, 'research_date') === '1938-06-14' && Math.abs(good.cam.w - scene.state.view.w) < 0.06 && Math.abs(good.cam.x - scene.state.view.x) < 0.06 && param(good.after, 'research_selected') === fid && /已按场景恢复/.test(good.text) && (good.text || '').includes(fid), {after: good.after, cam: good.cam, note: (good.text || '').slice(-100)});
      const clone = () => JSON.parse(JSON.stringify(scene));
      const cases = [
        ['not JSON', null, '{"scene_format":'],
        ['dataset sha changed', (x) => { x.data[0].sha256 = x.data[0].sha256.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')); }],
        ['provenance sha changed', (x) => { const p = x.data.find((d) => d.role === 'provenance'); p.sha256 = '0'.repeat(64); }],
        ['state.year edited', (x) => { x.state.year = 1939; }],
        ['query view edited, state not', (x) => { x.query = x.query.replace(/research_view=[^&]+/, 'research_view=10.0%2C10.0%2C900.0%2C700.0'); }],
        ['query year and state year both edited (consistent)', (x) => { x.query = x.query.replace(/year=1938/, 'year=1939'); x.state.year = 1939; }],
        ['query dataset path to v2, state consistent, hash old', (x) => { x.query = x.query.replace(/huanghe1938_bmap_v3\.geojson/, 'huanghe1938_bmap_v2.geojson'); x.data[0].path = x.data[0].path.replace('v3', 'v2'); }],
        ['query research path external', (x) => { x.query = x.query.replace(/research=[^&]+/, 'research=https%3A%2F%2Fevil.example%2Fd.geojson'); x.data[0].path = 'https://evil.example/d.geojson'; }],
        ['extra top key', (x) => { x.extra = 1; }],
        ['provenance entry removed', (x) => { x.data = x.data.filter((d) => d.role !== 'provenance'); }],
        ['scripts empty', (x) => { x.code.scripts = []; }],
        ['script path ..', (x) => { x.code.scripts[0].path = '../etc/x.js'; }],
        ['scene_version 0.2.0', (x) => { x.scene_version = '0.2.0'; }],
        ['selected id not in data (consistent)', (x) => { x.query = x.query.replace(/research_selected=[^&]+/, 'research_selected=nope'); x.state.selected = 'nope'; }],
        ['data.bytes wrong, sha right', (x) => { x.data[0].bytes += 1; }],
        ['query carries upstream trace= too', (x) => { x.query += '&trace=114.6%2C34.2'; }],
        ['research script sha changed (should restore with note)', (x) => { x.code.scripts[3].sha256 = 'f'.repeat(64); }],
        ['one script entry dropped', (x) => { x.code.scripts.pop(); }],
        ['dataset_revision edited', (x) => { x.data[0].dataset_revision = 'r9-edited'; }],
        ['stage edited', (x) => { x.data[0].stage = 'accepted'; }],
        ['dataset_id edited', (x) => { x.data[0].dataset_id = 'other'; }],
        ['provenance bytes wrong', (x) => { x.data.find((d) => d.role === 'provenance').bytes -= 1; }],
        ['scripts reordered', (x) => { x.code.scripts.reverse(); }],
        ['extra script', (x) => { x.code.scripts.push({path: 'js/app.js', sha256: 'a'.repeat(64), bytes: 1}); }],
        ['script bytes changed only', (x) => { x.code.scripts[0].bytes += 1; }],
      ];
      for (const [label, mut, raw] of cases) {
        const obj = clone(); if (mut) mut(obj);
        const r = await restore(obj, label, raw);
        const refusedText = /读回失败/.test(r.text || '');
        note('scene', `file: ${label}`, {moved: r.moved, refused: refusedText, year: r.year, msg: (r.text || '').split('\n').filter((l) => /读回|失败|不一致|sha256|不合格|state|query|恢复|脚本|不在|does not|must|missing|unknown/.test(l)).slice(0, 4).join(' | ')});
      }
      // data changed on the server after export: block the dataset
      await ctl(PORT, 'block=huanghe1938_bmap_v3');
      await open(s, `year=1946&research=data/sam/huanghe1938/huanghe1938_bmap_v2.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&${PROV}`);
      await s.js(`const t=arguments[0]; const f=new File([t],'s.json'); const dt=new DataTransfer(); dt.items.add(f); const i=document.getElementById('sam-research-scene-file'); if(i){i.files=dt.files; i.dispatchEvent(new Event('change'));}`, text);
      await sleep(2500); await expand(s);
      const blk = await panelText(s);
      note('scene', 'dataset unreachable at restore (server 404)', {text: (blk || '').slice(-160), url: await url(s)});
      await ctl(PORT, '');
    }
  } catch (e) { check('run', 'exception', false, e.message + '\n' + e.stack); }
  finally { fs.writeFileSync(`${OUT}/acc_${W}_${GROUPS.join('-')}.json`, JSON.stringify(results, null, 1)); await s.quit().catch(() => {}); }
  const f = results.filter((r) => r.ok === false).length, p = results.filter((r) => r.ok === true).length;
  console.log(`SUMMARY ${W}x${H} pass ${p} fail ${f} notes ${results.filter((r) => r.ok === null).length}`);
})();
