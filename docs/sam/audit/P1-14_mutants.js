#!/usr/bin/env node
'use strict';

// P1-14 mutation self-check. Each mutant replaces exact text in scripts/sam/accepted_provenance.js or
// scripts/sam/check_publish.js, runs the listed tests in order (stopping at the first failure) and must make one fail;
// the file is restored after every mutant.
// Usage (from the repository root): node docs/sam/audit/P1-14_mutants.js [label prefix ...]

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const ACC_FILE = 'scripts/sam/accepted_provenance.js';
const PUB_FILE = 'scripts/sam/check_publish.js';
const BOTH = ['scripts/sam/accepted_provenance.test.js', 'scripts/sam/check_publish.test.js'];
const PUB_TEST = ['scripts/sam/check_publish.test.js'];
const MUTANTS = [
  // The record (accepted_provenance.js), as used by --check and by check_publish.
  ['A1 uncommitted record edits count', ACC_FILE, BOTH, 'if (!working.equals(head.stdout)) return fail(', 'if (false) return fail('],
  ['A2 record sha256 not compared with the file at the commit', ACC_FILE, BOTH, 'else if (sha256(file.stdout) !== entry.sha256) errors.push(', 'else if (false) errors.push('],
  ['A3 accepted commit need not be merged into HEAD', ACC_FILE, BOTH, "if (gitRaw(['merge-base', '--is-ancestor', entry.accepted_commit, 'HEAD']).status !== 0) errors.push(", 'if (false) errors.push('],
  ['A4 acceptance record existence not checked', ACC_FILE, BOTH, "if (gitRaw(['cat-file', '-e', `HEAD:${entry.acceptance_record}`]).status !== 0) errors.push(", 'if (false) errors.push('],
  ['A5 duplicate entries allowed', ACC_FILE, BOTH, 'if (seen.has(entry.provenance)) errors.push(', 'if (false) errors.push('],
  ['A6 schema not checked', ACC_FILE, BOTH, 'if (record.schema !== RECORD_SCHEMA) errors.push(', 'if (false) errors.push('],
  ['A7 abbreviated commit ids allowed', ACC_FILE, BOTH, '/^[0-9a-f]{40}$/.test(entry.accepted_commit)', '/^[0-9a-f]{7,40}$/.test(entry.accepted_commit)'],
  ['A8 extra entry keys allowed', ACC_FILE, BOTH, 'if (!sameKeys(entry, ENTRY_KEYS)) errors.push(', 'if (false) errors.push('],
  ['A9 paths outside the repository allowed', ACC_FILE, BOTH, "const repoPath = (value) => typeof value === 'string' && value !== '' && !value.startsWith('/')", "const repoPath = (value) => typeof value === 'string' && value !== '' || !value.startsWith('/')"],
  ['A10 --set moves an entry backwards', ACC_FILE, BOTH, "if (old && gitRaw(['merge-base', '--is-ancestor', old.accepted_commit, commit]).status !== 0) errors.push(", 'if (false) errors.push('],
  ['A11 --set records an unmerged commit', ACC_FILE, BOTH, "if (gitRaw(['merge-base', '--is-ancestor', commit, 'HEAD']).status !== 0) errors.push(", 'if (false) errors.push('],
  // Acceptance R-1 (Sam 2026-12-30「加第一父链约束」).
  ['A12 record accepted_commit need not be on the first-parent chain', ACC_FILE, BOTH, 'else if (!chain.commits.has(entry.accepted_commit)) errors.push(', 'else if (false) errors.push('],
  ['A13 --set records a commit off the first-parent chain', ACC_FILE, BOTH, 'else if (!chain.commits.has(commit)) errors.push(', 'else if (false) errors.push('],
  ['A14 failing rev-list counts as on the chain (fail open)', ACC_FILE, BOTH, 'if (chain.error) return fail([chain.error]);', 'if (chain.error) chain.commits = { has: () => true };'],
  // check_publish.js uses the record.
  ['P1 explicit --baseline other than the record allowed', PUB_FILE, PUB_TEST, 'if (explicit !== null && explicit !== accepted.accepted_commit) {', 'if (false) {'],
  ['P2 no entry falls back to the explicit baseline or the export commit', PUB_FILE, PUB_TEST, 'const accepted = record.entries.get(manifest.provenance.path);', "const accepted = record.entries.get(manifest.provenance.path) || { accepted_commit: explicit || head, sha256: '', acceptance_record: '' };"],
  ['P3 record errors ignored', PUB_FILE, PUB_TEST, ['for (const message of record.errors) err(', "if (record.errors.length) throw new Stop(1, 'accepted-provenance record unusable', true);"], ['for (const message of []) err(', '']],
  // Temporary worktrees (P1-13 acceptance N-2).
  ['W1 stale worktrees not removed', PUB_FILE, PUB_TEST, 'const stale = removeStaleWorktrees(root);', 'const stale = [];'],
  ['W2 worktrees of live runs removed', PUB_FILE, PUB_TEST, 'if (Number.isInteger(pid) && pid > 0 && processAlive(pid)) continue;', ''],
  ['W3 worktrees not made by this tool removed', PUB_FILE, PUB_TEST, ' || !new RegExp(`^${WORK_PREFIX}[A-Za-z0-9]{6}$`).test(path.basename(base))) continue;', ') continue;'],
  ['W5 locked leftovers not removable (single --force)', PUB_FILE, PUB_TEST, "git(root, ['worktree', 'remove', '--force', '--force', tree]);", "git(root, ['worktree', 'remove', '--force', tree]);"],
  ['W4 owner.pid not written', PUB_FILE, PUB_TEST, "fs.writeFileSync(path.join(workBase, 'owner.pid'), `${process.pid}\\n`);", ''],
];

const only = process.argv.slice(2);
const selected = only.length ? MUTANTS.filter(([label]) => only.some((prefix) => label.startsWith(prefix))) : MUTANTS;
const originals = new Map([ACC_FILE, PUB_FILE].map((file) => [file, fs.readFileSync(path.join(root, file))]));
let caught = 0;
try {
  for (const [label, file, tests, from, to] of selected) {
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
    let failed = null;
    for (const test of tests) {
      const result = childProcess.spawnSync(process.execPath, [path.join(root, test)], { cwd: root, encoding: 'utf8' });
      if (result.status !== 0) { failed = `${path.basename(test)} exit ${result.status}; last passing ${((result.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0').trim()}`; break; }
    }
    fs.writeFileSync(target, originals.get(file));
    if (failed) { caught += 1; process.stdout.write(`CAUGHT ${label} (${failed})\n`); } else process.stdout.write(`SURVIVED ${label}\n`);
  }
} finally {
  for (const [file, buffer] of originals) fs.writeFileSync(path.join(root, file), buffer);
}
for (const [file, buffer] of originals) if (!fs.readFileSync(path.join(root, file)).equals(buffer)) throw new Error(`${file} not restored`);
process.stdout.write(`P1-14 mutants: ${caught}/${selected.length} caught; files restored byte for byte\n`);
process.exitCode = caught === selected.length ? 0 : 1;
