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
async function test(search,{blocked=false,failAt=null}={}) {
  let domReady, requested=[], nodes=[], errors=[];
  function Controller(){}
  Controller.prototype._openFeedback=()=>{throw new Error('not allowed');};
  const feedback={style:{}};
  const window={location:{search},HistoricalAtlasController:Controller,atlasApp:{},__ATLAS_GUARD_BLOCKED:blocked,addEventListener:(name,callback)=>{assert.equal(name,'DOMContentLoaded');domReady=callback;}};
  const document={getElementById:()=>feedback,createElement:()=>({}),head:{appendChild(s){requested.push(s.src);assert.ok(fs.existsSync(path.join(root,s.src)));queueMicrotask(()=> s.src===failAt?s.onerror():s.onload());}},body:{appendChild(s){nodes.push(s);}}};
  vm.runInNewContext(code,{window,document,URLSearchParams,Promise,Error,console:{error:(...x)=>errors.push(x)}});
  assert.equal(requested.length,0);
  domReady();
  await new Promise(resolve=>setTimeout(resolve,15));
  if (!blocked) {assert.equal(await new Controller()._openFeedback(),false);assert.equal(feedback.hidden,true);}
  return {requested,nodes,errors};
}
(async()=>{
  assert.deepEqual((await test('?year=1938')).requested,[]);
  assert.deepEqual((await test('?research=r.geojson&research_sources=s.json')).requested,scripts);
  assert.deepEqual((await test('?research_provenance=p.json')).requested,scripts);
  assert.deepEqual((await test('?research=r.geojson',{blocked:true})).requested,[]);
  const bad=await test('?research=r.geojson',{failAt:scripts[1]});
  assert.deepEqual(bad.requested,scripts.slice(0,2));assert.equal(bad.nodes[0].id,'sam-research-load-error');
  // Test live guard code with the public test seam (no real network or URLs opened).
  const context={window:{self:null,top:null},URLSearchParams,location:{hostname:'localhost',protocol:'http:',search:''}};
  context.window.self=context.window.top=context.window;
  vm.runInNewContext(guard,context);
  const helper=context.window.__ATLAS_WRAPPER_GUARD;
  assert.ok(helper && typeof helper.buildOfficialUrl==='function');
  assert.equal(helper.buildOfficialUrl('?year=1938&research=a&research_sources=b&research_date=1938-06-14&research_provenance=c'),'https://deanchen.me/jiangshan-map/?year=1938');
  console.log('PASS U1 loader: 0/4 conditional requests, ordered paths, blocked guard, load failure, official query scrub, feedback disabled');
})().catch(e=>{console.error(e);process.exitCode=1;});
