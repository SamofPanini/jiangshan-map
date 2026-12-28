#!/usr/bin/env node
'use strict';

// P1-12 mutation self-check (task §7 item 10 and extra mutants). Each mutant replaces one exact text in
// scripts/sam/export_evidence.js, runs scripts/sam/export_evidence.test.js and must make it fail; the file is restored
// after every mutant (also on error). Usage: node docs/sam/audit/P1-12_mutants.js   (from the repository root)

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const target = path.join(root, 'scripts/sam/export_evidence.js');
const test = path.join(root, 'scripts/sam/export_evidence.test.js');
const MUTANTS = [
  ['M1 own date filter instead of computeVisible (task §7-10)', 'let visible = core.computeVisible(dataset, options.year, options.date);', 'let visible = dataset.features.filter((feature) => !options.date || (feature.properties.observed && feature.properties.observed.date_from <= options.date));'],
  ['M2 display_state not from observedStateOn', 'display_state: core.observedStateOn(feature, options.date),', "display_state: 'observed',"],
  ['M3 dirty tree not refused', 'if (state.dirtyFiles.length && !options.allowDirty)', 'if (false)'],
  ['M4 untracked inputs not counted as dirty', 'if (!listed.includes(relative)) dirty.push(', 'if (false) dirty.push('],
  ['M5 several interpretations not refused', 'if (shown.length > 1) throw', 'if (false) throw'],
  ['M6 any present licence layer counts as cleared', "const cleared = fact.status === 'present' && CLEARED_LAYER_VALUES.includes(fact.value);", "const cleared = fact.status === 'present';"],
  ['M7 provenance errors ignored', 'if (provenanceResult.errors.length) throw', 'if (false) throw'],
  ['M8 dataset validation errors ignored', 'if (validation.errors.length) throw', 'if (false) throw'],
  ['M9 existing --out not refused', 'if (fs.existsSync(out)) throw', 'if (false) throw'],
  ['M10 sources.json not limited to cited sources', 'const citedSources = inputs.sources.value.filter((source) => citedIds.has(source.source_id));', 'const citedSources = inputs.sources.value;'],
  ['M11 export time written into the manifest', 'export_schema: EXPORT_SCHEMA,', 'export_schema: EXPORT_SCHEMA, exported_at: new Date().toISOString(),'],
  ['M12 unverified provenance shown as present', 'const out = { status: fact.status,', "const out = { status: 'present',"],
  ['M13 --allow-dirty export not marked dirty', 'dirty: gitInfo.dirtyFiles.length > 0,', 'dirty: false,'],
  ['M14 suppressed legacy ids not from computeSuppressed', 'superseded_legacy_ids: core.computeSuppressed(visible, true),', 'superseded_legacy_ids: [],'],
];

const original = fs.readFileSync(target);
let caught = 0;
try {
  for (const [label, from, to] of MUTANTS) {
    const text = original.toString('utf8');
    const count = text.split(from).length - 1;
    if (count !== 1) throw new Error(`${label}: expected exactly one match, found ${count}`);
    fs.writeFileSync(target, text.replace(from, to));
    const result = childProcess.spawnSync(process.execPath, [test], { cwd: root, encoding: 'utf8' });
    fs.writeFileSync(target, original);
    const lastOk = (result.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0';
    const firstError = (result.stderr.split('\n').find((line) => /Error|assert/i.test(line)) || '').trim().slice(0, 160);
    if (result.status === 0) process.stdout.write(`SURVIVED ${label}\n`);
    else { caught += 1; process.stdout.write(`CAUGHT ${label} (exit ${result.status}; last passing case ${lastOk.trim()}; ${firstError})\n`); }
  }
} finally {
  fs.writeFileSync(target, original);
}
if (!fs.readFileSync(target).equals(original)) throw new Error('exporter not restored');
process.stdout.write(`P1-12 mutants: ${caught}/${MUTANTS.length} caught; exporter restored byte for byte\n`);
process.exitCode = caught === MUTANTS.length ? 0 : 1;
