'use strict';

// P1-14 tests for scripts/sam/accepted_provenance.js (the --check and --set commands). Every case must be able to fail.
// The cases run in a temporary clone of this repository with the working copies of the tool and record laid over it.
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const OVERLAY = ['scripts/sam/accepted_provenance.js', 'data/sam/accepted_provenance.json'];
const RECORD = 'data/sam/accepted_provenance.json';
const REAL = 'data/sam/huanghe1938/provenance_v3.json';
const GIT_ID = ['-c', 'user.name=p114-test', '-c', 'user.email=p114-test@example.invalid', '-c', 'commit.gpgsign=false'];
const sha = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
let passed = 0;
const ok = (label) => { passed += 1; process.stdout.write(`ok ${passed} ${label}\n`); };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p114-repo-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const repo = path.join(dir, 'repo');
function git(args) {
  const result = childProcess.spawnSync('git', [...GIT_ID, ...args], { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}
const commitAll = (message) => { git(['add', '-A']); if (git(['status', '--porcelain']) !== '') git(['commit', '-q', '-m', message]); return git(['rev-parse', 'HEAD']); };
const tool = (args) => { const r = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/accepted_provenance.js'), ...args], { cwd: repo, encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const readRecord = () => JSON.parse(fs.readFileSync(path.join(repo, RECORD), 'utf8'));
{
  const result = childProcess.spawnSync('git', ['clone', '--quiet', '--local', root, repo], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  for (const relative of OVERLAY) fs.copyFileSync(path.join(root, relative), path.join(repo, relative));
  commitAll('overlay working code');
}

// 1. The real record checks out: provenance_v3.json accepted at e9145ff with the file's sha256 there.
{
  const r = tool(['--check']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /entry data\/sam\/huanghe1938\/provenance_v3\.json @ e9145ff /);
  assert.match(r.out, /\nACCEPTED RECORD OK entries=1\n$/);
  const entry = readRecord().entries[0];
  assert.equal(entry.accepted_commit, 'e9145ffde99852ee9a311bcf7bdf7eddee0d8c1f');
  assert.equal(entry.sha256, sha(childProcess.spawnSync('git', ['show', `e9145ff:${REAL}`], { cwd: repo }).stdout));
}
ok('the committed record is valid: provenance_v3.json @ e9145ff, sha256 equal to the file at that commit');

// 2. --set adds an entry with the sha256 computed from git, keeps the others, sorts by path, and only after commit
// does --check pass (the working copy alone does not count).
const PROV = 'docs/syn/prov.json';
fs.mkdirSync(path.join(repo, 'docs/syn'), { recursive: true });
fs.writeFileSync(path.join(repo, PROV), '{"v":1}\n');
fs.writeFileSync(path.join(repo, 'docs/syn/acceptance.md'), '# acceptance\n');
const first = commitAll('first accepted state');
{
  const r = tool(['--set', '--provenance', PROV, '--commit', first.slice(0, 9), '--acceptance', 'docs/syn/acceptance.md']);
  assert.equal(r.code, 0, r.out + r.err);
  const record = readRecord();
  assert.deepEqual(record.entries.map((entry) => entry.provenance), [REAL, PROV]);
  assert.deepEqual(record.entries[1], { provenance: PROV, sha256: sha('{"v":1}\n'), accepted_commit: first, acceptance_record: 'docs/syn/acceptance.md' });
  const pending = tool(['--check']);
  assert.equal(pending.code, 1); assert.match(pending.out, /has uncommitted changes/);
  commitAll(`accepted-provenance: ${first.slice(0, 7)}`);
  assert.equal(tool(['--check']).code, 0);
}
ok('--set adds an entry from git (full id, computed sha256), keeps and sorts the others; --check passes only once committed');

// 3. --set moves an entry forward, and refuses to move it back, to an unmerged commit, to a commit without the file or
// with a missing acceptance record; the record is then left as it was.
fs.writeFileSync(path.join(repo, PROV), '{"v":2}\n');
const second = commitAll('second accepted state');
{
  const r = tool(['--set', '--provenance', PROV, '--commit', second, '--acceptance', 'docs/syn/acceptance.md']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(readRecord().entries[1].sha256, sha('{"v":2}\n'));
  commitAll('accepted-provenance: second');
  const unchanged = fs.readFileSync(path.join(repo, RECORD));
  const refuse = (args, pattern) => { const x = tool(['--set', ...args]); assert.equal(x.code, 1, x.out); assert.match(x.out, pattern); assert.match(x.out, /ACCEPTED RECORD NOT CHANGED\n$/); assert.ok(fs.readFileSync(path.join(repo, RECORD)).equals(unchanged)); };
  refuse(['--provenance', PROV, '--commit', first, '--acceptance', 'docs/syn/acceptance.md'], /only moves forward/);
  git(['checkout', '-q', '-b', 'side']); fs.writeFileSync(path.join(repo, PROV), '{"v":3}\n'); const side = commitAll('side'); git(['checkout', '-q', '-']);
  refuse(['--provenance', PROV, '--commit', side, '--acceptance', 'docs/syn/acceptance.md'], /is not an ancestor of HEAD/);
  refuse(['--provenance', 'docs/syn/none.json', '--commit', second, '--acceptance', 'docs/syn/acceptance.md'], /docs\/syn\/none\.json cannot be read at/);
  refuse(['--provenance', PROV, '--commit', second, '--acceptance', 'docs/syn/missing.md'], /--acceptance docs\/syn\/missing\.md does not exist/);
  refuse(['--provenance', PROV, '--commit', 'no-such-rev', '--acceptance', 'docs/syn/acceptance.md'], /is not a commit/);
  refuse(['--provenance', '../outside.json', '--commit', second, '--acceptance', 'docs/syn/acceptance.md'], /must be a path inside the repository/);
  fs.writeFileSync(path.join(repo, RECORD), '{"schema": "sam-accepted-provenance/0.1", "entries": [], "extra": 1}\n');
  { const x = tool(['--set', '--provenance', PROV, '--commit', second, '--acceptance', 'docs/syn/acceptance.md']); assert.equal(x.code, 1); assert.match(x.out, /existing record: top-level keys/); }
  git(['checkout', '--', RECORD]);
}
ok('--set moves an entry forward; refuses backwards, unmerged commit, missing file, missing acceptance record, bad commit or path, broken existing record');

// 4. --check refuses a committed record whose sha256 no longer matches; usage errors exit 2; outside git exit 1.
{
  const record = readRecord();
  record.entries[1].sha256 = sha('{"v":1}\n');
  fs.writeFileSync(path.join(repo, RECORD), `${JSON.stringify(record, null, 2)}\n`);
  commitAll('record with a stale sha256');
  const r = tool(['--check']);
  assert.equal(r.code, 1); assert.match(r.out, /sha256 at [0-9a-f]{40} is [0-9a-f]{64}, the record says/); assert.match(r.out, /ACCEPTED RECORD REFUSED errors=1\n$/);
  for (const args of [[], ['--check', 'extra'], ['--set', '--provenance', PROV], ['--set', '--provenance', PROV, '--provenance', PROV, '--commit', second, '--acceptance', 'x'], ['--frob']]) {
    const x = tool(args); assert.equal(x.code, 2, args.join(' ')); assert.match(x.err, /^usage:/);
  }
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'p114-outside-'));
  fs.copyFileSync(path.join(repo, 'scripts/sam/accepted_provenance.js'), path.join(outside, 'accepted_provenance.js'));
  const x = childProcess.spawnSync(process.execPath, [path.join(outside, 'accepted_provenance.js'), '--check'], { cwd: outside, encoding: 'utf8' });
  fs.rmSync(outside, { recursive: true, force: true });
  assert.equal(x.status, 1); assert.match(x.stdout, /not inside a git work tree/);
}
ok('--check refuses a stale sha256; usage errors exit 2; outside a git work tree exit 1');

// 5 (P1-14 acceptance R-3). --set hashes the manifest at --commit, not at HEAD; a deleted working copy of the record is
// refused; a failing `git merge-base` in the record check refuses instead of counting as merged.
{
  git(['checkout', '--', RECORD]);
  const record = readRecord();
  record.entries[1].sha256 = sha('{"v":2}\n');
  fs.writeFileSync(path.join(repo, RECORD), `${JSON.stringify(record, null, 2)}\n`);
  commitAll('record back to the second state');
  assert.equal(tool(['--check']).code, 0);
  fs.writeFileSync(path.join(repo, PROV), '{"v":4}\n');
  commitAll('a later, not yet accepted state at HEAD');
  const r = tool(['--set', '--provenance', PROV, '--commit', second, '--acceptance', 'docs/syn/acceptance.md']);
  assert.equal(r.code, 0, r.out);
  assert.equal(readRecord().entries[1].sha256, sha('{"v":2}\n'), 'hash of the file at --commit, not at HEAD');
  git(['checkout', '--', RECORD]);

  fs.rmSync(path.join(repo, RECORD));
  { const x = tool(['--check']); assert.equal(x.code, 1, x.out); assert.match(x.out, /cannot read the working copy of data\/sam\/accepted_provenance\.json/); }
  git(['checkout', '--', RECORD]);
  assert.equal(tool(['--check']).code, 0);

  const realGit = childProcess.spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const wrap = fs.mkdtempSync(path.join(os.tmpdir(), 'p114-gitwrap-'));
  fs.writeFileSync(path.join(wrap, 'git'), `#!/bin/sh\nif [ "$1" = merge-base ]; then echo "simulated failure" >&2; exit 128; fi\nexec ${realGit} "$@"\n`);
  fs.chmodSync(path.join(wrap, 'git'), 0o755);
  const x = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/accepted_provenance.js'), '--check'], { cwd: repo, encoding: 'utf8', env: { ...process.env, PATH: `${wrap}${path.delimiter}${process.env.PATH}` } });
  fs.rmSync(wrap, { recursive: true, force: true });
  assert.equal(x.status, 1, x.stdout); assert.match(x.stdout, /is not an ancestor of HEAD/);
}
ok('--set hashes the file at --commit (not HEAD); a deleted working copy and a failing git merge-base are refused');

// 6 (P1-14 acceptance R-1, Sam「加第一父链约束」). An accepted commit must be on the first-parent chain of HEAD: a commit
// that came in from a --no-ff merged branch is refused by --set and by --check; the merge commit itself is accepted;
// a failing `git rev-list --first-parent` refuses.
{
  const mainline = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  git(['checkout', '-q', '-b', 'fp-branch']);
  fs.writeFileSync(path.join(repo, PROV), '{"v":5}\n');
  const onBranch = commitAll('state on a branch');
  git(['checkout', '-q', mainline]);
  fs.writeFileSync(path.join(repo, 'docs/syn/mainline.md'), 'mainline\n');
  commitAll('mainline commit');
  git(['merge', '--no-ff', '-q', '-m', 'merge fp-branch', 'fp-branch']);
  const merge = git(['rev-parse', 'HEAD']);
  const before = fs.readFileSync(path.join(repo, RECORD));
  { const x = tool(['--set', '--provenance', PROV, '--commit', onBranch, '--acceptance', 'docs/syn/acceptance.md']); assert.equal(x.code, 1, x.out); assert.match(x.out, /is not on the first-parent chain of HEAD/); assert.ok(fs.readFileSync(path.join(repo, RECORD)).equals(before)); }
  { const x = tool(['--set', '--provenance', PROV, '--commit', merge, '--acceptance', 'docs/syn/acceptance.md']); assert.equal(x.code, 0, x.out); }
  commitAll('accepted-provenance: merge');
  assert.equal(tool(['--check']).code, 0, 'the merge commit on the mainline is accepted');
  const record = readRecord();
  Object.assign(record.entries[1], { accepted_commit: onBranch, sha256: sha('{"v":5}\n') });
  fs.writeFileSync(path.join(repo, RECORD), `${JSON.stringify(record, null, 2)}\n`);
  commitAll('record moved by hand to the branch commit');
  { const x = tool(['--check']); assert.equal(x.code, 1, x.out); assert.match(x.out, /accepted_commit [0-9a-f]{40} is not on the first-parent chain of HEAD/); }
  git(['reset', '-q', '--hard', 'HEAD^']);
  assert.equal(tool(['--check']).code, 0);
  const realGit = childProcess.spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const wrap = fs.mkdtempSync(path.join(os.tmpdir(), 'p114-gitwrap-'));
  fs.writeFileSync(path.join(wrap, 'git'), `#!/bin/sh\nif [ "$1" = rev-list ]; then echo "simulated failure" >&2; exit 128; fi\nexec ${realGit} "$@"\n`);
  fs.chmodSync(path.join(wrap, 'git'), 0o755);
  const env = { ...process.env, PATH: `${wrap}${path.delimiter}${process.env.PATH}` };
  const run = (args) => childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/accepted_provenance.js'), ...args], { cwd: repo, encoding: 'utf8', env });
  const c = run(['--check']);
  const sset = run(['--set', '--provenance', PROV, '--commit', merge, '--acceptance', 'docs/syn/acceptance.md']);
  fs.rmSync(wrap, { recursive: true, force: true });
  assert.equal(c.status, 1, c.stdout); assert.match(c.stdout, /git rev-list --first-parent HEAD failed/);
  assert.equal(sset.status, 1, sset.stdout); assert.match(sset.stdout, /git rev-list --first-parent HEAD failed/);
}
ok('first-parent chain: a merged branch commit is refused by --set and --check, the merge commit is accepted, a failing rev-list refuses');

process.stdout.write(`accepted_provenance.test.js: ${passed} cases passed\n`);
