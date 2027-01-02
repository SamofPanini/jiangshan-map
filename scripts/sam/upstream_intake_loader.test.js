'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
const code = html.match(/<script id="sam-research-intake">([\s\S]*?)<\/script>/)[1];
const guard = html.match(/<script id="atlas-wrapper-guard">([\s\S]*?)<\/script>/)[1];
const scripts = ['scripts/sam/research_contract.js','js/sam/legacy_fingerprint.js','js/sam/research_layer_core.js','js/sam/research_layer.js'];
// Simulate parser, ordered deferred execution and app boot as separate phases.
// Real browser scheduling is independently tested by the map channel.
async function test(search,{blocked=false,failAt=null,resultsOpen=false}={}) {
  let resizeListeners=[], listeners=[], requested=[], nodes=[], errors=[], parsedAtLoad, copyHandler, flags=[], settled=[], fetched=[], phases=[], booted=false;
  function Controller(){}
  Controller.prototype._urlStateParams=function(){return new URLSearchParams('year='+this.year);};
  const original=Controller.prototype._urlStateParams;
  Controller.prototype._embedOpenUrl=function(){return 'https://example.test/?'+this._urlStateParams();};
  Controller.prototype._openFeedback=()=>{throw new Error('not allowed');};
  Controller.prototype._hydroMask=()=> 'legacy-mask';
  Controller.prototype._buildTerrainRivers=function(){this.mapDrawn=true;};
  Controller.prototype._rescaleSvgTypography=function(){};
  // P1-S: camera and timeline methods the research layer wraps.
  for(const name of ['_finishCameraMotion','_scheduleUrlSync','_writeUrlState','_applyCamera','_cancelCameraAnimation','_animateCameraTo','_frameMilestoneAnchors','stepTimelineNode'])Controller.prototype[name]=function(){};
  const feedback={style:{}};
  const window={location:{search,href:"https://example.test/"+search},__ATLAS_GUARD_BLOCKED:blocked,addEventListener:(name,callback)=>{if(name==='resize'){resizeListeners.push(callback);return;}assert.equal(name,'DOMContentLoaded');listeners.push(callback);}};
  const searchResults={classList:{contains:(name)=>name==='is-hidden'?!resultsOpen:false}};
  const document={getElementById:(id)=>id==='act-more-copy-link'?{addEventListener:(_n,cb)=>{copyHandler=cb;}}:id==='map-search-results'?searchResults:feedback,
    createElement:()=>({style:{},replaceChildren(){},appendChild(){},addEventListener(){}}),
    write(markup){
      const match=markup.match(/^<script (defer) src="([^"]+)" onerror="([^"]+)"><\/script>$/);
      assert.ok(match,'parser-inserted defer tag with failure handler');
      requested.push({src:match[2],onerror:match[3]}); flags.push(match[1]);
      assert.ok(fs.existsSync(path.join(root,match[2])));
    },
    head:{appendChild(s){if(s.src) throw new Error('research scripts must not be dynamically inserted after boot');}},
    body:{appendChild(s){nodes.push(s);}}};
  const ctx=vm.createContext({window,document,URLSearchParams,URL,Promise,Error,Map,Set,Symbol,fetch:(url)=>{fetched.push(url);return new Promise(()=>{});},setTimeout,console:{error:(...x)=>errors.push(x)}});
  vm.runInContext(code,ctx);
  const requestedBeforeAnySettled=requested.map(s=>s.src);
  assert.equal(settled.length,0);
  // app.js evaluates before deferred research scripts, and registers its boot listener.
  window.HistoricalAtlasController=Controller;
  window.addEventListener('DOMContentLoaded',()=>{
    phases.push('map-boot'); booted=true;
    window.atlasApp=new Controller(); window.atlasApp.year=1938;
    window.atlasApp._buildTerrainRivers();
  });
  assert.equal(window.atlasApp,undefined,'slow scripts must hold map boot until settled');
  const deps=[['SamResearchContract', require('./research_contract.js')],['SamLegacyFingerprint',require('../../js/sam/legacy_fingerprint.js')],['SamResearchLayerCore',require('../../js/sam/research_layer_core.js')]];
  for(const s of requested){
    assert.equal(booted,false,'research script executes before map boot');
    phases.push(s.src); settled.push(s.src);
    if(s.src===failAt){vm.runInContext(s.onerror.replace('this.src',JSON.stringify(s.src)),ctx);continue;}
    const i=scripts.indexOf(s.src);
    if(i<3)window[deps[i][0]]=deps[i][1];
    else {parsedAtLoad=window.location.search;vm.runInContext(fs.readFileSync(path.join(root,s.src),'utf8'),ctx);}
  }
  // Only now does DOMContentLoaded fire; the intake listener precedes app boot.
  const wrapperBeforeBoot=Controller.prototype._urlStateParams;
  for(const cb of listeners.slice())cb();
  const app=window.atlasApp;
  app.year=1946;
  app._buildTerrainRivers();
  window.location.search='?'+app._urlStateParams();
  window.location.href='https://example.test/'+window.location.search;
  if (!blocked) {assert.equal(await new Controller()._openFeedback(),false);assert.equal(feedback.hidden,true);}
  return {requested:requested.map(s=>s.src),requestedBeforeAnySettled,flags,settled,nodes,errors,parsedAtLoad,search:window.location.search,embed:app._embedOpenUrl(),copyIntercepted:Boolean(copyHandler),wrapped:Controller.prototype._urlStateParams!==original,wrapperUnchanged:Controller.prototype._urlStateParams===wrapperBeforeBoot,phases,fetched,mapDrawn:app.mapDrawn};
}
(async()=>{
  const plain=await test('?year=1938');assert.deepEqual(plain.requested,[]);assert.equal(plain.wrapped,false);
  const input='?research=r.geojson&research_sources=s.json&research_date=1938-06-14&research_provenance=p.json&research_view=579.5,358.7,120.0,100.0&research_visible=0&research_view_lock=0&research_selected=hh-a';
  const delayed=await test(input);
  for(const [k,v] of new URLSearchParams(input)){
    assert.equal(new URLSearchParams(delayed.search).get(k),v,'after waiting and changing year '+k);
    assert.equal(new URLSearchParams(delayed.parsedAtLoad).get(k),v,'at script load '+k);
    assert.equal(new URL(delayed.embed).searchParams.get(k),v,'embed '+k);
  }
  assert.equal(delayed.copyIntercepted,false,'same-site copy uses upstream handler');
  assert.deepEqual(delayed.requestedBeforeAnySettled,scripts,'four defer tags before any settlement or boot');
  assert.deepEqual(delayed.flags,['defer','defer','defer','defer'],'ordered parser-inserted defer scripts');
  assert.deepEqual(delayed.settled,scripts,'insertion/execution order');
  assert.deepEqual(delayed.phases,[...scripts,'map-boot'],'deferred scripts execute before app startup');
  assert.ok(html.indexOf('src="js/app.js?')<html.indexOf('<script id="sam-research-intake">'),'intake comes after app.js');
  assert.equal(delayed.wrapperUnchanged,true,'success uses research wrapper without further wrapping');
  assert.equal(delayed.fetched.length,4,'success starts research data requests before boot');
  assert.equal(new URLSearchParams(delayed.search).get('year'),'1946');
  assert.deepEqual((await test('?research=r.geojson&research_sources=s.json')).requested,scripts);
  assert.deepEqual((await test('?research_provenance=p.json')).requested,scripts);
  assert.deepEqual((await test('?research=r.geojson',{blocked:true})).requested,[]);
  for(const failAt of scripts){
    const bad=await test(input,{failAt});
    assert.deepEqual(bad.requested,scripts);
    assert.equal(bad.nodes.length,1,'one alert for '+failAt);
    assert.equal(bad.nodes[0].id,'sam-research-load-error');
    assert.match(bad.nodes[0].style.cssText,/top:56px/,'no search box in the fake DOM: fallback top');
    assert.equal(bad.nodes[0].style.visibility,'visible','notice shown while search results are closed');
    const open=await test(input,{failAt,resultsOpen:true});
    assert.equal(open.nodes[0].style.visibility,'hidden','P1-S acceptance F2: notice steps aside while search results are open');
    assert.equal(bad.errors.length,failAt===scripts[3]?1:2,'loader error and missing dependency console diagnostics only');
    assert.equal(bad.fetched.length,0,'no research fetch on failure');
    assert.equal(bad.mapDrawn,true,'base map still draws');
    assert.equal(new URLSearchParams(bad.search).get('year'),'1946');
    for(const [k,v] of new URLSearchParams(input)){
      assert.equal(new URLSearchParams(bad.search).get(k),v,'failed load retains '+k);
      assert.equal(new URL(bad.embed).searchParams.get(k),v,'failed load embed '+k);
    }
  }
  // Test live guard code with the public test seam (no real network or URLs opened).
  const context={window:{self:null,top:null},URLSearchParams,location:{hostname:'localhost',protocol:'http:',search:''}};
  context.window.self=context.window.top=context.window;
  vm.runInNewContext(guard,context);
  const helper=context.window.__ATLAS_WRAPPER_GUARD;
  assert.ok(helper && typeof helper.buildOfficialUrl==='function');
  assert.equal(helper.buildOfficialUrl('?year=1938&research=a&research_sources=b&research_date=1938-06-14&research_provenance=c'),'https://deanchen.me/jiangshan-map/?year=1938');
  // P1-S acceptance F6: the four P1-S params, and any research_* added later, never reach the official site.
  assert.equal(helper.buildOfficialUrl('?year=1938&lang=en&research=a&research_sources=b&research_date=1938-06-14&research_provenance=c&research_view=579.5,358.7,120.0,100.0&research_visible=0&research_view_lock=0&research_selected=hh1938-v3-front-0612&research_future=x&embed=1'),'https://deanchen.me/jiangshan-map/?year=1938&lang=en');
  assert.equal(helper.buildOfficialUrl('?research_selected=hh1938-v3-front-0612'),'https://deanchen.me/jiangshan-map/');
  assert.equal(helper.buildOfficialUrl('?year=1938&researcher=kept'),'https://deanchen.me/jiangshan-map/?year=1938&researcher=kept','only research and research_* are research params');
  console.log('PASS MAP-31 loader: 0/4 conditional defer tags, early execution, delayed boot, 4/4 failures one alert and URL intact, same-site links, official scrub, feedback disabled');
})().catch(e=>{console.error(e);process.exitCode=1;});
