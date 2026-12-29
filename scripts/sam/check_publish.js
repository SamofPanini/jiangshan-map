#!/usr/bin/env node
'use strict';

// P1-13: fail-closed pre-publish check for a P1-12 evidence export package. Run it before a package is published or
// shared outside; anything but PUBLISH OK means do not publish.
// Usage: node scripts/sam/check_publish.js --export <package directory> [--baseline <git revision>]
//   The baseline is the last accepted state of the provenance manifest. P1-14: it is read from the committed record
//   data/sam/accepted_provenance.json (see scripts/sam/accepted_provenance.js); --baseline, if given, must name the same
//   commit. Every provenance status that changed between the baseline and the export's commit is checked against its
//   reason and evidence.
// Exit codes: 0 publishable; 1 refused (an error or a blocking condition); 2 usage or unreadable input.

const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validate: validateProvenance } = require('./check_provenance.js');
const { RECORD_PATH, loadRecord } = require('./accepted_provenance.js');

const USAGE = 'usage: node scripts/sam/check_publish.js --export <package directory> [--baseline <git revision>]';
// Temporary directories: <tmp>/p113-head-XXXXXX/ holds owner.pid (the running check's process id), tree/ (the temporary
// worktree) and out/ (the re-export). The prefix is kept from P1-13 so that its leftovers are found too.
const WORK_PREFIX = 'p113-head-';
const PACKAGE_FILES = ['features.geojson', 'manifest.json', 'provenance.json', 'sources.json'];
const EXPORT_SCHEMA = 'sam-evidence-export/0.1';

// A Stop with exit code 1 ends the check early. `recorded` is true when an ERROR line was already written for it;
// any other early end becomes ERROR E_INTERNAL. Whatever happens, only a run that reaches the end can say PUBLISH OK.
class Stop extends Error { constructor(code, message, recorded = false) { super(message); this.exitCode = code; this.recorded = recorded; } }
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function parseArgs(argv) {
  const out = {};
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (name !== '--export' && name !== '--baseline') throw new Stop(2, `unknown argument ${JSON.stringify(name)}\n${USAGE}`);
    if (Object.prototype.hasOwnProperty.call(out, name)) throw new Stop(2, `duplicate argument ${name}\n${USAGE}`);
    const value = argv[index + 1];
    if (value === undefined || value === '' || value.startsWith('--')) throw new Stop(2, `${name} needs a value\n${USAGE}`);
    out[name] = value;
    index += 1;
  }
  if (!out['--export']) throw new Stop(2, `missing --export\n${USAGE}`);
  return { exportDir: out['--export'], baseline: Object.prototype.hasOwnProperty.call(out, '--baseline') ? out['--baseline'] : null };
}

function gitRaw(root, args) {
  return childProcess.spawnSync('git', args, { cwd: root, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
}
function git(root, args) {
  const result = gitRaw(root, args);
  if (result.error || result.status !== 0) throw new Stop(1, `git ${args.join(' ')} failed: ${result.error ? result.error.message : result.stderr.toString('utf8').trim()}`);
  return result.stdout;
}
function repositoryRoot() {
  const result = childProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: __dirname, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Stop(1, `the checker at ${__dirname} is not inside a git work tree; refusing to check without git`);
  return fs.realpathSync(result.stdout.trim());
}

// Index every status-bearing node (facts, links, gaps) by a stable key. Array items are keyed by their name, ring or
// feature_id when they have one, so inserting an item elsewhere in a list does not re-key the rest.
function indexStatuses(tree) {
  const out = new Map();
  const walk = (value, keys) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        const id = isObject(item) ? (typeof item.feature_id === 'string' ? `feature:${item.feature_id}` : typeof item.ring === 'string' ? `ring:${item.ring}` : typeof item.name === 'string' ? `name:${item.name}` : null) : null;
        walk(item, [...keys, id === null ? `#${index}` : id]);
      });
      return;
    }
    if (!isObject(value)) return;
    if (typeof value.status === 'string') out.set(JSON.stringify(keys), { node: value, pointer: `/${keys.join('/')}` });
    for (const [key, child] of Object.entries(value)) if (key !== 'evidence' && key !== 'candidates') walk(child, [...keys, key]);
  };
  walk(tree, []);
  return out;
}

// Reasons are compared after trimming and collapsing whitespace, so a trailing space does not count as a new reason.
const normalizeReason = (reason) => (typeof reason === 'string' ? reason.replace(/\s+/g, ' ').trim() : reason);

// Is an evidence item that was not on the fact at the baseline really from after the baseline?
//   path: never the provenance manifest itself (its new reason would be its own evidence); otherwise only if the anchor
//         text appears nowhere in the baseline tree (old text in an old file, or old text copied into a new file, is old);
//   url: only if accessed on or after the baseline commit date and not after the export commit date;
//   command: never on its own (its output can be written at will); it needs a qualifying path or url beside it.
// ctx: { baselineDate, exportDate, provenancePath, baseTreeHas(anchor) -> boolean }.
function evidenceIsNew(item, ctx) {
  if (!isObject(item)) return false;
  if (Object.prototype.hasOwnProperty.call(item, 'path')) {
    if (typeof item.path !== 'string' || typeof item.anchor !== 'string' || item.anchor === '') return false;
    if (item.path === ctx.provenancePath) return false;
    return !ctx.baseTreeHas(item.anchor);
  }
  if (Object.prototype.hasOwnProperty.call(item, 'url')) return typeof item.accessed === 'string' && item.accessed >= ctx.baselineDate && item.accessed <= ctx.exportDate;
  return false;
}

// Compare the provenance manifest at the export's commit with the accepted baseline. Returns errors and notes.
function compareProvenance(base, current, ctx) {
  const baselineDate = ctx.baselineDate;
  const errors = [];
  const notes = [];
  const err = (code, pointer, message) => errors.push({ code, pointer, message });
  const before = indexStatuses(base);
  const after = indexStatuses(current);
  for (const [key, { node: c, pointer }] of after) {
    const entry = before.get(key);
    if (!entry) { notes.push(`NEW ${pointer} status=${c.status}`); continue; }
    const b = entry.node;
    const isFact = Object.prototype.hasOwnProperty.call(c, 'evidence');
    const isLink = Object.prototype.hasOwnProperty.call(c, 'sha256') && Object.prototype.hasOwnProperty.call(c, 'path');
    if (b.status !== c.status) {
      notes.push(`CHANGED ${pointer} ${b.status} -> ${c.status}`);
      const reasonKept = typeof b.reason === 'string' && normalizeReason(b.reason) !== '' && normalizeReason(c.reason) === normalizeReason(b.reason);
      if (reasonKept) err('E_FLIP_REASON', pointer, `status changed ${b.status} -> ${c.status} but the ${b.status} reason was kept unchanged: ${JSON.stringify(b.reason).slice(0, 120)}`);
      if (c.status === 'present' && b.status !== 'present') {
        if (isFact) {
          // Evidence already on the fact or on any of its conflict candidates at the baseline is old evidence.
          const oldEvidence = [...(Array.isArray(b.evidence) ? b.evidence : []), ...(Array.isArray(b.candidates) ? b.candidates.flatMap((candidate) => (isObject(candidate) && Array.isArray(candidate.evidence) ? candidate.evidence : [])) : [])];
          const added = (Array.isArray(c.evidence) ? c.evidence : []).filter((item) => !oldEvidence.some((old) => same(old, item)));
          if (added.length === 0) err('E_FLIP_EVIDENCE', pointer, `status changed ${b.status} -> present with no evidence that was not already recorded at the baseline (on the fact or its candidates)`);
          else if (!added.some((item) => evidenceIsNew(item, ctx))) err('E_FLIP_EVIDENCE', pointer, `status changed ${b.status} -> present but no added evidence is from after the baseline (${baselineDate}): a path must not be the provenance manifest and its anchor text must not appear anywhere in the baseline tree, a url must be accessed between the baseline (${baselineDate}) and the export commit (${ctx.exportDate}), a command does not count on its own`);
          if (b.status === 'conflict') {
            const candidates = Array.isArray(b.candidates) ? b.candidates.map((candidate) => (isObject(candidate) ? candidate.value : undefined)) : [];
            if (!candidates.some((value) => same(value, c.value))) err('E_FLIP_CONFLICT', pointer, `conflict resolved to ${JSON.stringify(c.value)}, which is not one of the recorded candidates ${JSON.stringify(candidates)}`);
          }
        }
        if (isLink && typeof b.sha256 === 'string' && c.sha256 !== b.sha256) err('E_FLIP_SHA', pointer, `the file was recorded with sha256 ${b.sha256} while ${b.status}; the present file has ${c.sha256}`);
      }
    } else if (c.status === 'present' && isFact && !same(b.value, c.value) && same(b.evidence, c.evidence)) {
      err('E_SILENT_CHANGE', pointer, `present value changed from ${JSON.stringify(b.value).slice(0, 80)} to ${JSON.stringify(c.value).slice(0, 80)} with the same evidence`);
    }
  }
  for (const [key, { pointer }] of before) if (!after.has(key)) notes.push(`REMOVED ${pointer}`);
  return { errors, notes };
}

// Re-export the package's state with the exporter at the package's commit, in a temporary worktree.
function reproduce(root, manifest, packageDir, work) {
  const errors = [];
  git(root, ['worktree', 'add', '--detach', '--quiet', work.tree, manifest.code.git_head]);
  work.added = true;
  const exporter = path.join(work.tree, 'scripts/sam/export_evidence.js');
  if (!fs.existsSync(exporter)) return { errors: [{ code: 'E_REPRODUCE', pointer: '/code/git_head', message: `commit ${manifest.code.git_head} has no scripts/sam/export_evidence.js` }], data: null };
  const args = ['--data', manifest.dataset.path, '--sources', manifest.sources_file.path, '--legacy-inventory', manifest.legacy_inventory.path, '--provenance', manifest.provenance.path, '--year', String(manifest.state.year)];
  if (manifest.state.date !== null) args.push('--date', manifest.state.date);
  if (manifest.state.interpretation_source === 'argument') args.push('--interpretation', manifest.state.interpretation_id);
  const out = path.join(work.out, 'package');
  const result = childProcess.spawnSync(process.execPath, [exporter, ...args, '--out', out], { cwd: work.tree, encoding: 'utf8' });
  if (result.status !== 0) {
    errors.push({ code: 'E_REPRODUCE', pointer: '/code/git_head', message: `the exporter at ${manifest.code.git_head} refused to re-export this state: ${result.stderr.trim().split('\n').slice(0, 3).join(' | ')}` });
    return { errors, data: null };
  }
  for (const name of PACKAGE_FILES) {
    if (!fs.readFileSync(path.join(out, name)).equals(fs.readFileSync(path.join(packageDir, name)))) errors.push({ code: 'E_REPRODUCE', pointer: `/${name}`, message: `${name} differs from a fresh export of the same state at ${manifest.code.git_head}` });
  }
  const dataPath = path.join(work.tree, ...manifest.dataset.path.split('/'));
  const buffer = fs.readFileSync(dataPath);
  return { errors, data: { real: fs.realpathSync(dataPath), buffer, value: JSON.parse(buffer.toString('utf8')) } };
}

function cleanup(root, work) {
  if (work.added) { gitRaw(root, ['worktree', 'remove', '--force', work.tree]); gitRaw(root, ['worktree', 'prune']); }
  fs.rmSync(work.base, { recursive: true, force: true });
}

// P1-13 acceptance N-2: a check killed mid-run leaves its temporary worktree registered. Before starting, remove the
// worktrees that this tool left in the system temporary directory and whose owner process is gone (or, for P1-13
// leftovers, never recorded). Live runs and every other worktree are left alone.
function processAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}
function removeStaleWorktrees(root) {
  const tmpRoots = new Set([path.resolve(os.tmpdir())]);
  try { tmpRoots.add(fs.realpathSync(os.tmpdir())); } catch (error) { /* the plain path is enough */ }
  const listed = git(root, ['worktree', 'list', '--porcelain']).toString('utf8').split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice('worktree '.length));
  const removed = [];
  for (const tree of listed) {
    const base = path.dirname(tree);
    if (path.basename(tree) !== 'tree' || !tmpRoots.has(path.dirname(base)) || !new RegExp(`^${WORK_PREFIX}[A-Za-z0-9]{6}$`).test(path.basename(base))) continue;
    let pid = null;
    try { pid = Number.parseInt(fs.readFileSync(path.join(base, 'owner.pid'), 'utf8').trim(), 10); } catch (error) { pid = null; }
    if (Number.isInteger(pid) && pid > 0 && processAlive(pid)) continue;
    // Twice --force: a run killed inside `git worktree add` leaves the worktree locked ("initializing").
    git(root, ['worktree', 'remove', '--force', '--force', tree]);
    fs.rmSync(base, { recursive: true, force: true });
    removed.push(tree);
  }
  if (removed.length) git(root, ['worktree', 'prune']);
  return removed;
}

function run(argv) {
  const lines = [];
  const errors = [];
  const blocks = [];
  const err = (code, pointer, message) => errors.push({ code, pointer, message });
  let completed = false;
  try {
    const args = parseArgs(argv);
    const packageDir = path.resolve(args.exportDir);
    let names;
    try { names = fs.readdirSync(packageDir).sort(); } catch (error) { throw new Stop(2, `cannot read --export ${args.exportDir}: ${error.code || error.message}`); }
    const root = repositoryRoot();
    const stale = removeStaleWorktrees(root);
    if (stale.length) lines.push(`check_publish: removed ${stale.length} temporary worktree(s) left by interrupted runs: ${stale.join(', ')}`);
    lines.push(`check_publish: package ${args.exportDir} files=${names.join(',')}`);
    if (!same(names, PACKAGE_FILES)) {
      err('E_PACKAGE_FILES', '/', `package must hold exactly ${PACKAGE_FILES.join(', ')}; it holds ${names.join(', ') || 'nothing'}`);
      throw new Stop(1, 'package incomplete', true);
    }
    const buffers = Object.fromEntries(PACKAGE_FILES.map((name) => [name, fs.readFileSync(path.join(packageDir, name))]));
    let manifest;
    try { manifest = JSON.parse(buffers['manifest.json'].toString('utf8')); } catch (error) { err('E_MANIFEST', '/manifest.json', `cannot parse: ${error.message}`); throw new Stop(1, 'manifest unreadable', true); }
    if (!isObject(manifest) || manifest.export_schema !== EXPORT_SCHEMA) { err('E_MANIFEST', '/export_schema', `must be ${EXPORT_SCHEMA}`); throw new Stop(1, 'unknown package format', true); }
    for (const name of PACKAGE_FILES) lines.push(`check_publish: ${name} sha256=${sha256(buffers[name])}`);
    if (sha256(buffers['provenance.json']) !== manifest.provenance.sha256) err('E_PROVENANCE_SHA', '/provenance/sha256', `provenance.json sha256 is ${sha256(buffers['provenance.json'])}`);
    if (manifest.code.dirty !== false) err('E_DIRTY_EXPORT', '/code/dirty', `the package was exported from a dirty work tree (${(manifest.code.dirty_files || []).join(', ')}); re-export from a clean commit`);
    const head = manifest.code.git_head;
    if (!(typeof head === 'string' && /^[0-9a-f]{40}$/.test(head)) || gitRaw(root, ['cat-file', '-e', `${head}^{commit}`]).status !== 0) { err('E_GIT_HEAD', '/code/git_head', `commit ${head} is not in this repository`); throw new Stop(1, 'unknown commit', true); }
    let explicit = null;
    if (args.baseline !== null) {
      const baselineResult = gitRaw(root, ['rev-parse', '--verify', '--quiet', `${args.baseline}^{commit}`]);
      if (baselineResult.status !== 0) throw new Stop(2, `--baseline ${args.baseline} is not a commit in this repository`);
      explicit = baselineResult.stdout.toString('utf8').trim();
    }
    // P1-14: the baseline is the recorded acceptance of this provenance manifest; the record must be fully valid.
    const record = loadRecord(root, (gitArgs) => gitRaw(root, gitArgs));
    for (const message of record.errors) err('E_BASELINE_RECORD', `/${RECORD_PATH}`, message);
    if (record.errors.length) throw new Stop(1, 'accepted-provenance record unusable', true);
    const accepted = record.entries.get(manifest.provenance.path);
    if (!accepted) { err('E_BASELINE_RECORD', '/provenance/path', `${RECORD_PATH} records no accepted baseline for ${manifest.provenance.path}`); throw new Stop(1, 'no accepted baseline', true); }
    if (explicit !== null && explicit !== accepted.accepted_commit) { err('E_BASELINE_RECORD', '/', `--baseline ${args.baseline} = ${explicit} differs from the recorded acceptance ${accepted.accepted_commit} of ${manifest.provenance.path} in ${RECORD_PATH}; leave --baseline out or fix the record`); throw new Stop(1, 'baseline differs from the record', true); }
    const baseline = accepted.accepted_commit;
    const baselineDate = git(root, ['show', '-s', '--format=%cs', baseline]).toString('utf8').trim();
    lines.push(`check_publish: export commit ${head}; baseline ${baseline} (${baselineDate}) from ${RECORD_PATH}${explicit !== null ? ', matches --baseline' : ''}; accepted provenance sha256=${accepted.sha256}; acceptance record ${accepted.acceptance_record}`);
    if (gitRaw(root, ['merge-base', '--is-ancestor', baseline, head]).status !== 0) { err('E_BASELINE', '/', `baseline ${baseline} is not an ancestor of the export commit ${head}`); throw new Stop(1, 'baseline not before export', true); }

    // 1. The package is what the exporter at that commit produces for that state, byte for byte.
    let current = null;
    const workBase = fs.mkdtempSync(path.join(os.tmpdir(), WORK_PREFIX));
    const work = { base: workBase, tree: path.join(workBase, 'tree'), out: path.join(workBase, 'out'), added: false };
    try {
      fs.writeFileSync(path.join(workBase, 'owner.pid'), `${process.pid}\n`);
      fs.mkdirSync(work.out);
      if (manifest.code.dirty === false) {
        const result = reproduce(root, manifest, packageDir, work);
        errors.push(...result.errors);
        lines.push(`check_publish: re-export at ${head.slice(0, 7)} ${result.errors.length ? 'DIFFERS' : 'identical (4 files)'}`);
        if (result.data) {
          // 2. Provenance passes the current checker (including the P1-13 additions) against the data at that commit.
          current = JSON.parse(buffers['provenance.json'].toString('utf8'));
          const checked = validateProvenance(current, result.data.value, { dataSha: sha256(result.data.buffer), dataReal: result.data.real, requireComplete: false });
          for (const item of checked.errors) err(`E_PROVENANCE ${item.code}`, item.pointer, item.message);
          lines.push(`check_publish: provenance check errors=${checked.errors.length} unverified=${checked.incomplete.length}`);
          for (const item of checked.incomplete) blocks.push({ code: 'B_UNVERIFIED', pointer: item.pointer, message: `provenance status ${item.status}` });
          for (const [setId, set] of Object.entries(isObject(current.gcp_sets) ? current.gcp_sets : {})) {
            for (const point of Array.isArray(set.points) ? set.points : []) {
              const recheck = point.wikidata_recheck;
              if (isObject(recheck) && recheck.status === 'present' && isObject(recheck.value) && recheck.value.verdict !== 'match') blocks.push({ code: 'B_GCP_MISMATCH', pointer: `/gcp_sets/${setId}/points/${point.name}`, message: 'control point does not match Wikidata' });
            }
          }
        }
      }
    } finally {
      cleanup(root, work);
    }

    // 3. Every status that changed since the baseline is backed by a new reason and new evidence.
    if (current !== null) {
      const baseBuffer = gitRaw(root, ['show', `${baseline}:${manifest.provenance.path}`]);
      if (baseBuffer.status !== 0) err('E_BASELINE', '/provenance/path', `${manifest.provenance.path} does not exist at the baseline ${baseline}`);
      else if (sha256(baseBuffer.stdout) !== accepted.sha256) err('E_BASELINE_RECORD', '/provenance/path', `${manifest.provenance.path} at the baseline ${baseline} has sha256 ${sha256(baseBuffer.stdout)}, the record says ${accepted.sha256}`);
      else {
        let base = null;
        try { base = JSON.parse(baseBuffer.stdout.toString('utf8')); } catch (error) { err('E_BASELINE', '/provenance/path', `cannot parse the baseline manifest: ${error.message}`); }
        if (base !== null) {
          const baseTreeHas = (anchor) => {
            // git grep -F: fixed string; a newline in the anchor splits it into several patterns, which can only find more.
            const found = gitRaw(root, ['grep', '-F', '-q', '-e', anchor, baseline, '--']);
            if (found.status !== 0 && found.status !== 1) throw new Stop(1, `git grep in the baseline failed: ${found.stderr.toString('utf8').trim()}`);
            return found.status === 0;
          };
          const exportDate = git(root, ['show', '-s', '--format=%cs', head]).toString('utf8').trim();
          const compared = compareProvenance(base, current, { baselineDate, exportDate, provenancePath: manifest.provenance.path, baseTreeHas });
          errors.push(...compared.errors);
          lines.push(`check_publish: provenance changes since baseline ${compared.notes.length}`);
          for (const note of compared.notes) lines.push(`NOTE ${note}`);
        }
      }
    }

    // 4. Licence: the package says whether it may be redistributed; anything but cleared blocks publication.
    if (manifest.redistribution !== 'cleared') {
      const reasons = Array.isArray(manifest.redistribution_reasons) ? manifest.redistribution_reasons : [];
      if (reasons.length === 0) blocks.push({ code: 'B_NOT_CLEARED', pointer: '/redistribution', message: `redistribution is ${manifest.redistribution}` });
      for (const reason of reasons) blocks.push({ code: 'B_NOT_CLEARED', pointer: '/redistribution_reasons', message: reason });
    }
    completed = true;
  } catch (error) {
    if (error instanceof Stop && error.exitCode === 2) return { code: 2, stdout: lines.length ? `${lines.join('\n')}\n` : '', stderr: `check_publish: ${error.message}\n` };
    // Fail closed: a git failure, a checker outside a repository or a bug ends the check as a refusal, never as OK.
    if (!(error instanceof Stop && error.recorded)) err('E_INTERNAL', '/', `check stopped before finishing: ${error instanceof Stop ? error.message : (error && error.stack ? error.stack.split('\n').slice(0, 2).join(' | ') : String(error))}`);
  }
  const order = (a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : a.pointer < b.pointer ? -1 : a.pointer > b.pointer ? 1 : 0);
  for (const item of [...errors].sort(order)) lines.push(`ERROR ${item.code} ${item.pointer || '/'} ${item.message}`);
  for (const item of [...blocks].sort(order)) lines.push(`BLOCK ${item.code} ${item.pointer || '/'} ${item.message}`);
  const ok = completed && errors.length === 0 && blocks.length === 0;
  lines.push(ok ? 'PUBLISH OK' : `PUBLISH REFUSED errors=${errors.length} blocks=${blocks.length}`);
  return { code: ok ? 0 : 1, stdout: `${lines.join('\n')}\n`, stderr: '' };
}

if (require.main === module) {
  const result = run(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

module.exports = { run, parseArgs, compareProvenance, indexStatuses, evidenceIsNew, normalizeReason, removeStaleWorktrees };
