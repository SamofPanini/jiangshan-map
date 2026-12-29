#!/usr/bin/env node
'use strict';

// P1-13 mutation self-check. Each mutant replaces one exact text in scripts/sam/check_publish.js or
// scripts/sam/check_provenance.js, runs that file's test and must make it fail; the file is restored after every mutant.
// Usage (from the repository root): node docs/sam/audit/P1-13_mutants.js

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const PUB = ['scripts/sam/check_publish.js', 'scripts/sam/check_publish.test.js'];
const PROV = ['scripts/sam/check_provenance.js', 'scripts/sam/check_provenance.test.js'];
const MUTANTS = [
  ['C1 status change keeping the old reason allowed', PUB, 'if (reasonKept) err(', 'if (false) err('],
  ['C2 flip to present without new evidence allowed', PUB, 'if (added.length === 0) err(', 'if (false) err('],
  ['C3 new evidence url date not checked against the baseline', PUB, "item.accessed >= ctx.baselineDate", 'true'],
  ['C4 conflict resolved outside the candidates allowed', PUB, 'if (!candidates.some((value) => same(value, c.value))) err(', 'if (false) err('],
  ['C5 not_in_repo file replaced by another file allowed', PUB, "if (isLink && typeof b.sha256 === 'string' && c.sha256 !== b.sha256) err(", 'if (false) err('],
  ['C6 present value changed with the same evidence allowed', PUB, "} else if (c.status === 'present' && isFact && !same(b.value, c.value) && same(b.evidence, c.evidence)) {", '} else if (false) {'],
  ['C7 re-export not compared', PUB, 'if (!fs.readFileSync(path.join(out, name)).equals(', 'if (false && !fs.readFileSync(path.join(out, name)).equals('],
  ['C8 provenance.json sha256 not compared', PUB, "if (sha256(buffers['provenance.json']) !== manifest.provenance.sha256) err(", 'if (false) err('],
  ['C9 dirty export allowed', PUB, 'if (manifest.code.dirty !== false) err(', 'if (false) err('],
  ['C10 unverified provenance does not block', PUB, 'for (const item of checked.incomplete) blocks.push(', 'for (const item of []) blocks.push('],
  ['C11 uncleared licence does not block', PUB, "if (manifest.redistribution !== 'cleared') {", 'if (false) {'],
  ['C12 GCP mismatch does not block', PUB, "recheck.value.verdict !== 'match') blocks.push(", 'false) blocks.push('],
  ['C13 baseline need not be an ancestor', PUB, "if (gitRaw(root, ['merge-base', '--is-ancestor', baseline, head]).status !== 0) {", 'if (false) {'],
  ['C14 package file set not checked', PUB, 'if (!same(names, PACKAGE_FILES)) {', 'if (false) {'],
  ['C15 current checker errors not reported', PUB, 'for (const item of checked.errors) err(', 'for (const item of []) err('],
  ['C16 gaps keyed by position, not by ring', PUB, "typeof item.ring === 'string' ? `ring:${item.ring}` : ", ''],
  // Acceptance R-1 / R-2 (P1-13 acceptance §6).
  ['C20 candidate evidence not treated as old', PUB, "...(Array.isArray(b.candidates) ? b.candidates.flatMap(", '...([] && b.candidates.flatMap('],
  ['C21 path evidence counts without the baseline-tree anchor search', PUB, 'return !ctx.baseTreeHas(item.anchor);', 'return true;'],
  ['C22 command evidence counts on its own', PUB, "item.accessed <= ctx.exportDate;\n  return false;", "item.accessed <= ctx.exportDate;\n  return true;"],
  ['C23 reasons compared without normalising whitespace', PUB, "const normalizeReason = (reason) => (typeof reason === 'string' ? reason.replace(/\\s+/g, ' ').trim() : reason);", 'const normalizeReason = (reason) => reason;'],
  // Acceptance R-3 (P1-13 acceptance §9).
  ['C24 the provenance manifest may be its own evidence', PUB, 'if (item.path === ctx.provenancePath) return false;', ''],
  ['C25 url accessed after the export commit allowed', PUB, ' && item.accessed <= ctx.exportDate;', ';'],
  // Acceptance R-4 (P1-13 acceptance §10): fail closed. C27 restores the pre-R-4 behaviour (two edits at once); the
  // `completed` flag alone is defence in depth behind E_INTERNAL and has no separate mutant (it would be equivalent).
  ['C26 an early stop is not recorded as E_INTERNAL', PUB, "if (!(error instanceof Stop && error.recorded)) err('E_INTERNAL'", "if (false) err('E_INTERNAL'"],
  ['C27 fail open: early stop neither recorded nor blocking OK', PUB, ["if (!(error instanceof Stop && error.recorded)) err('E_INTERNAL'", 'const ok = completed && errors.length === 0'], ["if (false) err('E_INTERNAL'", 'const ok = errors.length === 0']],
  ['C17 lastrevid type not checked', PROV, 'if (!(Number.isInteger(v.lastrevid) && v.lastrevid > 0)) err(', 'if (false) err('],
  ['C18 three-mismatch stop not applied', PROV, 'if (mismatches.length >= GCP_MISMATCH_STOP) err(', 'if (false) err('],
  ['C19 stop already at two mismatches', PROV, 'const GCP_MISMATCH_STOP = 3;', 'const GCP_MISMATCH_STOP = 2;'],
];

const originals = new Map([PUB[0], PROV[0]].map((file) => [file, fs.readFileSync(path.join(root, file))]));
let caught = 0;
try {
  for (const [label, [file, test], from, to] of MUTANTS) {
    const target = path.join(root, file);
    let text = originals.get(file).toString('utf8');
    const froms = Array.isArray(from) ? from : [from];
    const tos = Array.isArray(to) ? to : [to];
    froms.forEach((part, index) => {
      const count = text.split(part).length - 1;
      if (count !== 1) throw new Error(`${label}: expected exactly one match, found ${count}`);
      text = text.replace(part, tos[index]);
    });
    fs.writeFileSync(target, text);
    const result = childProcess.spawnSync(process.execPath, [path.join(root, test)], { cwd: root, encoding: 'utf8' });
    fs.writeFileSync(target, originals.get(file));
    const last = ((result.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0').trim();
    if (result.status === 0) process.stdout.write(`SURVIVED ${label}\n`);
    else { caught += 1; process.stdout.write(`CAUGHT ${label} (${path.basename(test)} exit ${result.status}; last passing ${last})\n`); }
  }
} finally {
  for (const [file, buffer] of originals) fs.writeFileSync(path.join(root, file), buffer);
}
for (const [file, buffer] of originals) if (!fs.readFileSync(path.join(root, file)).equals(buffer)) throw new Error(`${file} not restored`);
process.stdout.write(`P1-13 mutants: ${caught}/${MUTANTS.length} caught; files restored byte for byte\n`);
process.exitCode = caught === MUTANTS.length ? 0 : 1;
