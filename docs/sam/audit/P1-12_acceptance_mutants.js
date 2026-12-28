#!/usr/bin/env node
// P1-12 acceptance mutants (acceptor's own, not the executor's). Usage: node docs/sam/audit/P1-12_acceptance_mutants.js <repo root>
// Each mutant edits scripts/sam/export_evidence.js once, runs scripts/sam/export_evidence.test.js, restores the file byte for byte.
'use strict';
const cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = process.argv[2];
const target = path.join(root, 'scripts/sam/export_evidence.js');
const test = path.join(root, 'scripts/sam/export_evidence.test.js');
const MUT = [
 ['A1 notice dropped', "notice: redistribution === 'not_cleared' ? NOTICE : null,", 'notice: null,'],
 ['A2 notice text changed', "const NOTICE = '研究草稿，许可未清，不得转载或公开';", "const NOTICE = '研究草稿';"],
 ['A3 manifest provenance sha256 wrong', 'sha256: inputs.provenance.sha256,\n      check:', "sha256: 'x' + inputs.provenance.sha256.slice(1),\n      check:"],
 ['A4 manifest dataset sha256 wrong', 'sha256: inputs.data.sha256,', "sha256: inputs.sources.sha256,"],
 ['A5 provenance.json re-serialized not byte copy', "['provenance.json', inputs.provenance.buffer],", "['provenance.json', Buffer.from(JSON.stringify(inputs.provenance.value))],"],
 ['A6 conflict candidates dropped', 'if (fact.status === \'conflict\' && Array.isArray(fact.candidates)) out.candidates', 'if (false) out.candidates'],
 ['A7 unverified list emptied', 'unverified: provenanceResult.incomplete.map(', 'unverified: [].map('],
 ['A8 draft stage ignored for redistribution', "if (meta.stage !== 'release') reasons.push", 'if (false) reasons.push'],
 ['A9 cited source licence ignored', 'if (unclearedSources.length) reasons.push', 'if (false) reasons.push'],
 ['A10 feature license_status ignored', 'if (unclearedFeatures.length) reasons.push', 'if (false) reasons.push'],
 ['A11 validation warnings dropped', 'validation_warnings: inputs.validationWarnings,', 'validation_warnings: [],'],
 ['A12 spatial_error dropped from manifest features', 'spatial_error: props.spatial_error,', ''],
 ['A13 dating_uncertainty dropped', 'dating_uncertainty: props.dating_uncertainty,', ''],
 ['A14 --interpretation filter not applied', 'visible = visible.filter((feature) => feature.properties.interpretation_id === options.interpretation);', ''],
 ['A15 provenance path not tied to repo root', 'if (provenanceResult.root !== root) throw', 'if (false) throw'],
 ['A16 code sha of exporter not recorded', "exporter_sha256: 'scripts/sam/export_evidence.js',", ''],
 ['A17 dataset revision missing', 'dataset_revision: meta.dataset_revision,', ''],
 ['A18 legacy inventory sha missing', 'legacy_inventory: { path: inputs.legacy.rel, sha256: inputs.legacy.sha256 },', 'legacy_inventory: { path: inputs.legacy.rel },'],
 ['A19 claim source unknown not refused', 'if (!knownIds.has(id)) throw', 'if (false) throw'],
 ['A20 input outside repo allowed', "if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) throw", 'if (false) throw'],
];
const orig = fs.readFileSync(target); let caught = 0;
try { for (const [l, a, b] of MUT) {
  const t = orig.toString('utf8'); const n = t.split(a).length - 1;
  if (n !== 1) { console.log(`BADMATCH ${l} (${n})`); continue; }
  fs.writeFileSync(target, t.replace(a, b));
  const r = cp.spawnSync(process.execPath, [test], { cwd: root, encoding: 'utf8' });
  fs.writeFileSync(target, orig);
  const last = ((r.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0').trim();
  if (r.status === 0) console.log(`SURVIVED ${l}`); else { caught++; console.log(`CAUGHT ${l} (after ${last})`); }
} } finally { fs.writeFileSync(target, orig); }
console.log(`${caught}/${MUT.length}; restored=${fs.readFileSync(target).equals(orig)}`);
