// Independent core checks against js/sam/research_layer_core.js (run with the worktree root as argv[2]).
const path=require('path'), fs=require('fs'), crypto=require('crypto');
const root=process.argv[2];

const Core=require(path.join(root,'js/sam/research_layer_core.js'));
const C = Core.sha256Hex ? Core : (globalThis.SamResearchLayerCore||globalThis.SamResearchCore);
let pass=0, fail=0; const ok=(n,c,d)=>{ if(c){pass++;} else {fail++; console.log('FAIL',n,d===undefined?'':JSON.stringify(d));} };
const note=(n,d)=>console.log('NOTE',n,JSON.stringify(d));
// sha256 vs node:crypto on random lengths and a large real file
for (let n=0;n<300;n++){ const len= n<130? n : Math.floor(Math.random()*20000); const b=crypto.randomBytes(len); ok('sha len '+len, C.sha256Hex(new Uint8Array(b))===crypto.createHash('sha256').update(b).digest('hex')); }
const big=fs.readFileSync(path.join(root,'js/app.js')); ok('sha app.js', C.sha256Hex(new Uint8Array(big))===crypto.createHash('sha256').update(big).digest('hex'));
const Q='year=1938&research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-14&research_provenance=data/sam/huanghe1938/provenance_v3.json';
const V='&research_view=579.5,358.7,120.0,100.0';
// view parsing
const throws=(f)=>{ try{f(); return false;}catch(_){return true;} };
for (const v of ['579.5,358.7,120,100','-10,-20.5,50,1','0,0,1300,2600']) ok('view ok '+v, !throws(()=>C.parseResearchView('?research_view='+v)));
for (const v of ['','1,2,3','1,2,120,100,5','1e2,2,120,100','+1,2,120,100','1,2,49.9,100','1,2,1300.1,100','1,2,120,0','1,2,120,-1','5000.1,2,120,100','1,2,120,2600.1',' 1,2,120,100','1,2,120,100 ','NaN,2,120,100','0x10,2,120,100','１,2,120,100']) ok('view bad '+JSON.stringify(v), throws(()=>C.parseResearchView('?research_view='+encodeURIComponent(v))));
note('duplicate research_view accepted (first wins)?', {throws: throws(()=>C.parseResearchView('?research_view=1,2,120,100&research_view=9,9,900,700')), got: (()=>{try{return C.parseResearchView('?research_view=1,2,120,100&research_view=9,9,900,700')}catch(e){return e.message}})()});
note('x/y bound is ±5000, w up to 1300 with h up to 2600 (aspect not checked)', C.parseResearchView('?research_view=-4999,4999,50,2600'));
// round trip
for (let i=0;i<200;i++){ const cam={x:(Math.random()-.5)*2000,y:(Math.random()-.5)*2000,w:50+Math.random()*1250,h:1+Math.random()*1000}; const s=C.formatResearchView(cam); const p=C.parseResearchView('?research_view='+s); ok('roundtrip', Math.abs(p.x-cam.x)<=0.05+1e-9 && Math.abs(p.w-cam.w)<=0.05+1e-9, {cam,s}); }
note('formatResearchView of w=49.96 (rounds to 50.0) / w=1300.04', [C.formatResearchView({x:0,y:0,w:49.96,h:10}), C.formatResearchView({x:0,y:0,w:1300.04,h:10})]);
note('formatResearchView w=49.94 -> parse', (()=>{ try{ return C.parseResearchView('?research_view='+C.formatResearchView({x:0,y:0,w:49.94,h:10})); }catch(e){ return 'THROWS '+e.message; } })());
// flags
for (const q of ['research_visible=0','research_view_lock=0','research_selected=hh-a&research_provenance=p.json']) ok('flag ok '+q, !throws(()=>C.parseSceneFlags('?'+q)));
for (const q of ['research_visible=1','research_visible=','research_visible=0&research_visible=0','research_view_lock=no','research_selected=a','research_selected=a&research_selected=b&research_provenance=p','research_selected=a%20b&research_provenance=p','research_selected=&research_provenance=p']) ok('flag bad '+q, throws(()=>C.parseSceneFlags('?'+q)));
// sceneStateFromQuery
for (const q of [Q+V, Q+V+'&lang=zh-tw', Q+V+'&trace=1,2&event=x']) ok('query ok', !throws(()=>C.sceneStateFromQuery(q)), q);
for (const [n,q] of [['no view',Q],['no year',Q.replace('year=1938&','')+V],['two years',Q+V+'&year=1939'],['bad lang',Q+V+'&lang=fr'],['year text',Q.replace('1938','19x8')+V],['external research', Q.replace('research=data','research=https://evil.example/data')+V],['dotdot research', Q.replace('research=data','research=../data')+V]]) ok('query bad '+n, throws(()=>C.sceneStateFromQuery(q)), (()=>{try{return C.sceneStateFromQuery(q)}catch(e){return e.message}})());
// scene file mutations on the executor's sample
const scene=JSON.parse(fs.readFileSync(path.join(root,'docs/sam/audit/P1-S_sample_scene.json'),'utf8'));
ok('sample valid', C.validateScene(scene).length===0, C.validateScene(scene));
const mut=[
 ['state.view changed by 0.04', s=>{s.state.view.x+=0.04;}],
 ['state.view changed by 0.06', s=>{s.state.view.x+=0.06;}],
 ['created_at no Z', s=>{s.created_at=s.created_at.replace('Z','');}],
 ['data role unknown', s=>{s.data[1].role='other';}],
 ['data sha uppercase', s=>{s.data[0].sha256=s.data[0].sha256.toUpperCase();}],
 ['dataset_id removed', s=>{delete s.data[0].dataset_id;}],
 ['dataset_revision edited', s=>{s.data[0].dataset_revision='r9';}],
 ['stage edited', s=>{s.data[0].stage='accepted';}],
 ['scripts path absolute URL', s=>{s.code.scripts[0].path='https://evil.example/x.js';}],
 ['scripts path leading slash', s=>{s.code.scripts[0].path='/js/sam/x.js';}],
 ['scripts duplicate path', s=>{s.code.scripts.push({...s.code.scripts[0]});}],
 ['code.kind git', s=>{s.code.kind='git';}],
 ['query 4001 chars', s=>{s.query+= '&x='+'a'.repeat(4001);}],
 ['query extra upstream param', s=>{s.query+='&event=abc';}],
 ['data bytes negative', s=>{s.data[0].bytes=-1;}],
 ['data bytes wrong (positive)', s=>{s.data[0].bytes+=7;}],
 ['selected null in state but query has one', s=>{s.state.selected=null;}],
];
for (const [n,f] of mut){ const s=JSON.parse(JSON.stringify(scene)); f(s); const e=C.validateScene(s); console.log((e.length?'REJECT':'ACCEPT').padEnd(7), n, e.slice(0,2).join(' ; ')); }
console.log(`core_acc: pass ${pass} fail ${fail}`);
