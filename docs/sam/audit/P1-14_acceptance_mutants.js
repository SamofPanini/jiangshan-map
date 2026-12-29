#!/usr/bin/env node
'use strict';

// P1-14 acceptance (independent) mutants. Same harness as P1-14_mutants.js: each mutant replaces exact text, runs the
// listed tests in order and counts as caught when one fails; files are restored after every mutant and at the end.
// Usage: node docs/sam/audit/P1-14_acceptance_mutants.js <repository root> [label prefix ...]

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', '..'));
const ACC = 'scripts/sam/accepted_provenance.js';
const PUB = 'scripts/sam/check_publish.js';
const BOTH = ['scripts/sam/accepted_provenance.test.js', 'scripts/sam/check_publish.test.js'];
const PUBT = ['scripts/sam/check_publish.test.js'];
const MUTANTS = [
  // Record validation (loadRecord / structureErrors), used by --check and by check_publish.
  ['C1 working copy of the record missing counts as matching', ACC, BOTH,
    'catch (error) { return fail([`cannot read the working copy', 'catch (error) { working = head.stdout; } if (false) { return fail([`cannot read the working copy'],
  ['C2 merge-base failure (exit 128) counts as merged (fail-open on git error)', ACC, BOTH,
    "entry.accepted_commit, 'HEAD']).status !== 0", "entry.accepted_commit, 'HEAD']).status === 1"],
  ['C3 note type not checked', ACC, BOTH, "&& typeof record.note !== 'string'", '&& false'],
  ['C4 "." path segments allowed', ACC, BOTH, "part === '' || part === '.' || part === '..'", "part === '' || part === '..'"],
  ['C5 sha256 compared with the manifest at HEAD instead of at accepted_commit', ACC, BOTH,
    "gitRaw(['show', `${entry.accepted_commit}:${entry.provenance}`])", "gitRaw(['show', `HEAD:${entry.provenance}`])"],
  ['C6 --set hashes the manifest at HEAD instead of at --commit', ACC, BOTH,
    "gitRaw(['show', `${commit}:${args.provenance}`])", "gitRaw(['show', `HEAD:${args.provenance}`])"],
  ['C7 --set accepts a provenance path outside the repository', ACC, BOTH, 'if (!repoPath(args.provenance)) errors.push(', 'if (false) errors.push('],
  // check_publish.js and the record.
  ['C8 entry looked up loosely: falls back to any recorded entry', PUB, PUBT,
    'const accepted = record.entries.get(manifest.provenance.path);', 'const accepted = record.entries.get(manifest.provenance.path) || [...record.entries.values()][0];'],
  ['C9 second sha256 check in check_publish removed (expected equivalent: loadRecord already checked)', PUB, PUBT,
    'else if (sha256(baseBuffer.stdout) !== accepted.sha256) err(', 'else if (false) err('],
  // Stale worktree cleanup: mis-deletion guards.
  ['C10 worktrees outside the system temporary directory eligible', PUB, PUBT, '!tmpRoots.has(path.dirname(base)) || ', ''],
  ['C11 any worktree directly under p113-head-XXXXXX eligible (not only tree/)', PUB, PUBT, "path.basename(tree) !== 'tree' || ", ''],
  ['C12 owner process of another user (EPERM) treated as gone', PUB, PUBT, "return error.code === 'EPERM';", 'return false;'],
  ['C13 directory name not anchored at the end', PUB, PUBT, '[A-Za-z0-9]{6}$`)', '[A-Za-z0-9]{6}`)'],
  // Re-verify 2026-12-30: first-parent constraint (Sam「加第一父链约束」).
  ['F1 chain listed without --first-parent (any ancestor passes)', ACC, BOTH, "['rev-list', '--first-parent', 'HEAD']", "['rev-list', 'HEAD']"],
  ['F2 --set: failing rev-list counts as on the chain (fail open)', ACC, BOTH, 'if (chain.error) errors.push(chain.error);', 'if (chain.error) chain.commits = { has: () => true };'],
];

const only = process.argv.slice(3);
const selected = only.length ? MUTANTS.filter(([label]) => only.some((prefix) => label.startsWith(prefix))) : MUTANTS;
const originals = new Map([ACC, PUB].map((file) => [file, fs.readFileSync(path.join(root, file))]));
let caught = 0;
try {
  for (const [label, file, tests, from, to] of selected) {
    let text = originals.get(file).toString('utf8');
    const count = text.split(from).length - 1;
    if (count !== 1) throw new Error(`${label}: expected exactly one match, found ${count}`);
    text = text.replace(from, () => to);
    fs.writeFileSync(path.join(root, file), text);
    let failed = null;
    for (const test of tests) {
      const result = childProcess.spawnSync(process.execPath, [path.join(root, test)], { cwd: root, encoding: 'utf8' });
      if (result.status !== 0) { failed = `${path.basename(test)} exit ${result.status}; last passing ${((result.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0').trim()}`; break; }
    }
    fs.writeFileSync(path.join(root, file), originals.get(file));
    if (failed) { caught += 1; process.stdout.write(`CAUGHT ${label} (${failed})\n`); } else process.stdout.write(`SURVIVED ${label}\n`);
  }
} finally {
  for (const [file, buffer] of originals) fs.writeFileSync(path.join(root, file), buffer);
}
for (const [file, buffer] of originals) if (!fs.readFileSync(path.join(root, file)).equals(buffer)) throw new Error(`${file} not restored`);
process.stdout.write(`P1-14 acceptance mutants: ${caught}/${selected.length} caught; files restored byte for byte\n`);
