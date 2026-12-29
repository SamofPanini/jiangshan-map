#!/usr/bin/env node
'use strict';

// P1-14: the accepted-provenance record. data/sam/accepted_provenance.json says, for each provenance manifest, at which
// commit it was last accepted into main, the sha256 of the file at that commit and where the acceptance record is.
// scripts/sam/check_publish.js takes its baseline from here. Only the committed version (HEAD) counts, and each accepted
// commit must be on the first-parent chain of HEAD (run from main).
// Usage:
//   node scripts/sam/accepted_provenance.js --check
//   node scripts/sam/accepted_provenance.js --set --provenance <path> --commit <rev> --acceptance <acceptance record path>
// --set writes the working-tree file only; commit it afterwards ("accepted-provenance: <short sha>") and run --check.
// Exit codes: 0 ok; 1 the record is unusable or the update was refused; 2 usage.

const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const RECORD_PATH = 'data/sam/accepted_provenance.json';
const RECORD_SCHEMA = 'sam-accepted-provenance/0.1';
const TOP_KEYS = ['entries', 'note', 'schema'];
const ENTRY_KEYS = ['acceptance_record', 'accepted_commit', 'provenance', 'sha256'];
const USAGE = 'usage: node scripts/sam/accepted_provenance.js --check\n       node scripts/sam/accepted_provenance.js --set --provenance <path> --commit <rev> --acceptance <path>';

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const sameKeys = (value, keys) => JSON.stringify(Object.keys(value).sort()) === JSON.stringify(keys);
const repoPath = (value) => typeof value === 'string' && value !== '' && !value.startsWith('/') && !value.includes('\\') && !value.split('/').some((part) => part === '' || part === '.' || part === '..');

// P1-14 acceptance R-1 (Sam 2026-12-30「加第一父链约束」): an accepted commit must be on the first-parent chain of
// HEAD, i.e. made on main itself (an acceptance merge), not a commit that came in from a merged branch. Fail closed:
// if git cannot list the chain, the answer is an error, never "yes".
function firstParentChain(gitRaw) {
  const result = gitRaw(['rev-list', '--first-parent', 'HEAD']);
  if (result.error || result.status !== 0) return { commits: null, error: `git rev-list --first-parent HEAD failed: ${result.error ? result.error.message : result.stderr.toString('utf8').trim()}` };
  return { commits: new Set(result.stdout.toString('utf8').split('\n').filter(Boolean)), error: null };
}

function defaultGit(root) {
  return (args) => childProcess.spawnSync('git', args, { cwd: root, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
}

// Structure only: returns the problems found in a parsed record (no git access).
function structureErrors(record) {
  const errors = [];
  if (!isObject(record)) return [`${RECORD_PATH} must be a JSON object`];
  if (!Object.keys(record).every((key) => TOP_KEYS.includes(key)) || !['entries', 'schema'].every((key) => Object.prototype.hasOwnProperty.call(record, key))) errors.push(`top-level keys must be schema, entries and optionally note; found ${Object.keys(record).sort().join(', ') || 'none'}`);
  if (record.schema !== RECORD_SCHEMA) errors.push(`schema must be ${RECORD_SCHEMA}`);
  if (Object.prototype.hasOwnProperty.call(record, 'note') && typeof record.note !== 'string') errors.push('note must be a string');
  if (!Array.isArray(record.entries) || record.entries.length === 0) { errors.push('entries must be a non-empty array'); return errors; }
  const seen = new Set();
  record.entries.forEach((entry, index) => {
    const at = `entries[${index}]`;
    if (!isObject(entry)) { errors.push(`${at} must be an object`); return; }
    if (!sameKeys(entry, ENTRY_KEYS)) errors.push(`${at} must have exactly ${ENTRY_KEYS.join(', ')}; found ${Object.keys(entry).sort().join(', ')}`);
    if (!repoPath(entry.provenance)) errors.push(`${at}.provenance must be a path inside the repository`);
    if (!(typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256))) errors.push(`${at}.sha256 must be 64 lowercase hex digits`);
    if (!(typeof entry.accepted_commit === 'string' && /^[0-9a-f]{40}$/.test(entry.accepted_commit))) errors.push(`${at}.accepted_commit must be a full 40-digit lowercase commit id`);
    if (!repoPath(entry.acceptance_record)) errors.push(`${at}.acceptance_record must be a path inside the repository`);
    if (typeof entry.provenance === 'string') {
      if (seen.has(entry.provenance)) errors.push(`${at}: ${entry.provenance} has more than one entry`);
      seen.add(entry.provenance);
    }
  });
  return errors;
}

// Full check of the committed record against the repository. Returns { entries: Map(path -> entry), errors: [message] }.
// Fail closed: any problem, including a git failure, is an error and entries is then empty.
function loadRecord(root, gitRaw = defaultGit(root)) {
  const fail = (errors) => ({ entries: new Map(), errors });
  const head = gitRaw(['show', `HEAD:${RECORD_PATH}`]);
  if (head.error || head.status !== 0) return fail([`cannot read ${RECORD_PATH} at HEAD: ${head.error ? head.error.message : head.stderr.toString('utf8').trim()}`]);
  let working;
  try { working = fs.readFileSync(path.join(root, ...RECORD_PATH.split('/'))); } catch (error) { return fail([`cannot read the working copy of ${RECORD_PATH}: ${error.code || error.message}`]); }
  if (!working.equals(head.stdout)) return fail([`${RECORD_PATH} has uncommitted changes; only the committed record counts (commit it or restore it)`]);
  let record;
  try { record = JSON.parse(head.stdout.toString('utf8')); } catch (error) { return fail([`cannot parse ${RECORD_PATH}: ${error.message}`]); }
  const errors = structureErrors(record);
  if (errors.length) return fail(errors);
  const chain = firstParentChain(gitRaw);
  if (chain.error) return fail([chain.error]);
  for (const [index, entry] of record.entries.entries()) {
    const at = `entries[${index}] (${entry.provenance})`;
    if (gitRaw(['cat-file', '-e', `${entry.accepted_commit}^{commit}`]).status !== 0) { errors.push(`${at}: accepted_commit ${entry.accepted_commit} is not a commit in this repository`); continue; }
    if (gitRaw(['merge-base', '--is-ancestor', entry.accepted_commit, 'HEAD']).status !== 0) errors.push(`${at}: accepted_commit ${entry.accepted_commit} is not an ancestor of HEAD (not merged here)`);
    else if (!chain.commits.has(entry.accepted_commit)) errors.push(`${at}: accepted_commit ${entry.accepted_commit} is not on the first-parent chain of HEAD; only a commit made on main itself (the acceptance merge) can be recorded, not one that came in from a merged branch`);
    const file = gitRaw(['show', `${entry.accepted_commit}:${entry.provenance}`]);
    if (file.error || file.status !== 0) errors.push(`${at}: ${entry.provenance} cannot be read at ${entry.accepted_commit}`);
    else if (sha256(file.stdout) !== entry.sha256) errors.push(`${at}: sha256 at ${entry.accepted_commit} is ${sha256(file.stdout)}, the record says ${entry.sha256}`);
    if (gitRaw(['cat-file', '-e', `HEAD:${entry.acceptance_record}`]).status !== 0) errors.push(`${at}: acceptance_record ${entry.acceptance_record} does not exist at HEAD`);
  }
  if (errors.length) return fail(errors);
  return { entries: new Map(record.entries.map((entry) => [entry.provenance, entry])), errors: [] };
}

function repositoryRoot(cwd) {
  const result = childProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' });
  if (result.error || result.status !== 0) return null;
  return fs.realpathSync(result.stdout.trim());
}

function parseArgs(argv) {
  const [mode, ...rest] = argv;
  if (mode === '--check' && rest.length === 0) return { mode: 'check' };
  if (mode !== '--set') return null;
  const out = {};
  for (let index = 0; index < rest.length; index += 2) {
    const name = rest[index];
    const value = rest[index + 1];
    if (!['--provenance', '--commit', '--acceptance'].includes(name) || Object.prototype.hasOwnProperty.call(out, name) || value === undefined || value === '' || value.startsWith('--')) return null;
    out[name] = value;
  }
  if (!out['--provenance'] || !out['--commit'] || !out['--acceptance']) return null;
  return { mode: 'set', provenance: out['--provenance'], commit: out['--commit'], acceptance: out['--acceptance'] };
}

function run(argv, cwd = process.cwd()) {
  const args = parseArgs(argv);
  if (!args) return { code: 2, stdout: '', stderr: `${USAGE}\n` };
  const root = repositoryRoot(cwd);
  if (!root) return { code: 1, stdout: 'ERROR not inside a git work tree\n', stderr: '' };
  const gitRaw = defaultGit(root);
  if (args.mode === 'check') {
    const loaded = loadRecord(root, gitRaw);
    if (loaded.errors.length) return { code: 1, stdout: `${loaded.errors.map((message) => `ERROR ${message}`).join('\n')}\nACCEPTED RECORD REFUSED errors=${loaded.errors.length}\n`, stderr: '' };
    const lines = [...loaded.entries.values()].map((entry) => `entry ${entry.provenance} @ ${entry.accepted_commit.slice(0, 7)} sha256=${entry.sha256.slice(0, 12)}… (${entry.acceptance_record})`);
    return { code: 0, stdout: `${lines.join('\n')}\nACCEPTED RECORD OK entries=${loaded.entries.size}\n`, stderr: '' };
  }
  // --set: compute the entry from git, keep every other entry, refuse to move an entry backwards.
  const errors = [];
  if (!repoPath(args.provenance)) errors.push(`--provenance must be a path inside the repository: ${args.provenance}`);
  if (!repoPath(args.acceptance)) errors.push(`--acceptance must be a path inside the repository: ${args.acceptance}`);
  const resolved = gitRaw(['rev-parse', '--verify', '--quiet', `${args.commit}^{commit}`]);
  const commit = resolved.status === 0 ? resolved.stdout.toString('utf8').trim() : null;
  if (!commit) errors.push(`--commit ${args.commit} is not a commit in this repository`);
  if (errors.length === 0) {
    if (gitRaw(['merge-base', '--is-ancestor', commit, 'HEAD']).status !== 0) errors.push(`--commit ${commit} is not an ancestor of HEAD; merge first, then record the merge`);
    else {
      const chain = firstParentChain(gitRaw);
      if (chain.error) errors.push(chain.error);
      else if (!chain.commits.has(commit)) errors.push(`--commit ${commit} is not on the first-parent chain of HEAD; record the acceptance merge on main, not a commit from the merged branch`);
    }
    if (!fs.existsSync(path.join(root, ...args.acceptance.split('/')))) errors.push(`--acceptance ${args.acceptance} does not exist`);
  }
  const file = commit ? gitRaw(['show', `${commit}:${args.provenance}`]) : null;
  if (commit && (!file || file.status !== 0)) errors.push(`${args.provenance} cannot be read at ${commit}`);
  const recordFile = path.join(root, ...RECORD_PATH.split('/'));
  let record = { schema: RECORD_SCHEMA, note: 'P1-14: last accepted state of each provenance manifest; update with scripts/sam/accepted_provenance.js --set right after the acceptance merge.', entries: [] };
  if (fs.existsSync(recordFile)) {
    try { record = JSON.parse(fs.readFileSync(recordFile, 'utf8')); } catch (error) { errors.push(`cannot parse ${RECORD_PATH}: ${error.message}`); }
    if (errors.length === 0) {
      const problems = structureErrors(record);
      if (problems.length) errors.push(...problems.map((message) => `existing record: ${message}`));
    }
  }
  if (errors.length === 0) {
    const old = record.entries.find((entry) => entry.provenance === args.provenance);
    if (old && gitRaw(['merge-base', '--is-ancestor', old.accepted_commit, commit]).status !== 0) errors.push(`the recorded acceptance ${old.accepted_commit} is not an ancestor of ${commit}; an entry only moves forward (edit by hand if a correction is really needed)`);
  }
  if (errors.length) return { code: 1, stdout: `${errors.map((message) => `ERROR ${message}`).join('\n')}\nACCEPTED RECORD NOT CHANGED\n`, stderr: '' };
  const entry = { provenance: args.provenance, sha256: sha256(file.stdout), accepted_commit: commit, acceptance_record: args.acceptance };
  const index = record.entries.findIndex((item) => item.provenance === args.provenance);
  if (index === -1) record.entries.push(entry); else record.entries[index] = entry;
  record.entries.sort((a, b) => (a.provenance < b.provenance ? -1 : a.provenance > b.provenance ? 1 : 0));
  fs.mkdirSync(path.dirname(recordFile), { recursive: true });
  fs.writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
  return { code: 0, stdout: `set ${args.provenance} @ ${commit} sha256=${entry.sha256}\nnext: git add ${RECORD_PATH} && git commit -m "accepted-provenance: ${commit.slice(0, 7)}", then --check\n`, stderr: '' };
}

if (require.main === module) {
  const result = run(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

module.exports = { RECORD_PATH, RECORD_SCHEMA, loadRecord, structureErrors, run };
