'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=process.argv[2];const f=path.join(root,'scripts/sam/check_publish.js');const t=path.join(root,'scripts/sam/check_publish.test.js');
const M=[
 ['R1 OK no longer requires a completed run','const ok = completed && errors.length === 0','const ok = errors.length === 0'],
 ['R2 unrecorded early stop not turned into E_INTERNAL',"if (!(error instanceof Stop && error.recorded)) err('E_INTERNAL'","if (false) err('E_INTERNAL'"],
 ['R3 git() failures marked as already recorded',"throw new Stop(1, `git ${args.join(' ')} failed:","throw new Stop(1, true && `git ${args.join(' ')} failed:"],
 ['R4 completed set before the licence check','    completed = true;\n','    \n'],
];
const o=fs.readFileSync(f);let c=0;
try{for(const [l,a,b] of M){const s=o.toString('utf8');const n=s.split(a).length-1;if(n!==1){console.log(`BADMATCH ${l} (${n})`);continue;}
let s2=s.replace(a,b); if(l.startsWith('R3')) s2=s.replace("failed: ${result.error ? result.error.message : result.stderr.toString('utf8').trim()}`);","failed`, true);");
if(l.startsWith('R4')) s2=s2.replace("const ok = completed &&","const ok = (completed = true) &&");
fs.writeFileSync(f,s2);const r=cp.spawnSync(process.execPath,[t],{cwd:root,encoding:'utf8'});fs.writeFileSync(f,o);
if(r.status!==0){c++;console.log(`CAUGHT ${l} (after ${((r.stdout.match(/^ok \d+/gm)||[]).pop()||'ok 0')})`);}else console.log(`SURVIVED ${l}`);}}
finally{fs.writeFileSync(f,o);}console.log(`${c}/${M.length}; restored=${fs.readFileSync(f).equals(o)}`);
