#!/usr/bin/env node
// P1-13 acceptance mutants (acceptor's own). Usage: node docs/sam/audit/P1-13_acceptance_mutants.js <repo root>
'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=process.argv[2];
const pub=path.join(root,'scripts/sam/check_publish.js'), prov=path.join(root,'scripts/sam/check_provenance.js');
const tests=['scripts/sam/check_publish.test.js','scripts/sam/check_provenance.test.js'].map(t=>path.join(root,t));
const M=[
 ['B1 baseline missing manifest ignored',pub,"if (baseBuffer.status !== 0) err('E_BASELINE'","if (false) err('E_BASELINE'"],
 ['B2 baseline date replaced by epoch',pub,"const baselineDate = git(root, ['show', '-s', '--format=%cs', baseline]).toString('utf8').trim();","const baselineDate = '1970-01-01';"],
 ['B3 git_head existence not checked',pub,"|| gitRaw(root, ['cat-file', '-e', `${head}^{commit}`]).status !== 0)",")"],
 ['B4 --interpretation not passed on re-export',pub,"if (manifest.state.interpretation_source === 'argument') args.push","if (false) args.push"],
 ['B5 worktree not removed',pub,"if (work.added) { gitRaw(root, ['worktree', 'remove', '--force', work.tree]); gitRaw(root, ['worktree', 'prune']); }",""],
 ['B6 lastrevid 0 accepted',prov,"v.lastrevid > 0)","v.lastrevid >= 0)"],
 ['B7 stop only at 4 mismatches',prov,"const GCP_MISMATCH_STOP = 3;","const GCP_MISMATCH_STOP = 4;"],
 ['B8 present->present with same evidence only checked when status changes',pub,"} else if (c.status === 'present' && isFact","} else if (false && isFact"],
 ['B9 NEW nodes not noted, removed nodes not noted',pub,"for (const [key, { pointer }] of before) if (!after.has(key)) notes.push(`REMOVED ${pointer}`);",""],
 ['B10 flips away from present unchecked for reason',pub,"const reasonKept = typeof b.reason === 'string'","const reasonKept = c.status === 'present' && typeof b.reason === 'string'"],
 ['B11 unverified blocks only for not_investigated',pub,"for (const item of checked.incomplete) blocks.push","for (const item of checked.incomplete.filter((x) => x.status === 'not_investigated')) blocks.push"],
 ['B12 redistribution reasons empty -> no block',pub,"if (reasons.length === 0) blocks.push","if (false) blocks.push"],
];
const orig={[pub]:fs.readFileSync(pub),[prov]:fs.readFileSync(prov)};let caught=0;
try{for(const [l,f,a,b] of M){const t=orig[f].toString('utf8');const n=t.split(a).length-1;if(n!==1){console.log(`BADMATCH ${l} (${n})`);continue;}
 fs.writeFileSync(f,t.replace(a,b));let failed=null;
 for(const tt of tests){const r=cp.spawnSync(process.execPath,[tt],{cwd:root,encoding:'utf8'});if(r.status!==0){failed=`${path.basename(tt)} after ${((r.stdout.match(/^ok \d+/gm)||[]).pop()||'ok 0')}`;break;}}
 fs.writeFileSync(f,orig[f]);
 if(failed){caught++;console.log(`CAUGHT ${l} (${failed})`);}else console.log(`SURVIVED ${l}`);}}
finally{for(const f of [pub,prov])fs.writeFileSync(f,orig[f]);}
console.log(`${caught}/${M.length}; restored=${[pub,prov].every(f=>fs.readFileSync(f).equals(orig[f]))}`);
