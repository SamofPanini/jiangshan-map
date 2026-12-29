'use strict';

// P1-13 / P1-14 tests for scripts/sam/check_publish.js. Every case must be able to fail.
// All cases run in a temporary clone of this repository with the working copies of the code laid over it and committed.
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const OVERLAY = ['scripts/sam/check_publish.js', 'scripts/sam/export_evidence.js', 'scripts/sam/check_provenance.js', 'scripts/sam/research_contract.js', 'js/sam/research_layer_core.js', 'js/sam/legacy_fingerprint.js', 'scripts/sam/accepted_provenance.js', 'data/sam/accepted_provenance.json'];
const GIT_ID = ['-c', 'user.name=p113-test', '-c', 'user.email=p113-test@example.invalid', '-c', 'commit.gpgsign=false'];
const DEMO_DIR = 'scripts/sam/fixtures/research_demo';
const LEGACY = 'docs/sam/audit/hydro_inventory.json';
const sha = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`); };
let passed = 0;
const ok = (label) => { passed += 1; process.stdout.write(`ok ${passed} ${label}\n`); };

const tempDirs = [];
process.on('exit', () => { for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true }); });
const tempDir = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); tempDirs.push(dir); return dir; };

function git(dir, args) {
  const result = childProcess.spawnSync('git', [...GIT_ID, ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}
function commitAll(dir, message) {
  git(dir, ['add', '-A']);
  if (git(dir, ['status', '--porcelain']) !== '') git(dir, ['commit', '-q', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
}
const repo = path.join(tempDir('p113-repo-'), 'repo');
{
  const result = childProcess.spawnSync('git', ['clone', '--quiet', '--local', root, repo], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  for (const relative of OVERLAY) fs.copyFileSync(path.join(root, relative), path.join(repo, relative));
  commitAll(repo, 'overlay working code');
}
const outBase = tempDir('p113-out-');
let outCount = 0;
function exportPackage(args) {
  const out = path.join(outBase, `pkg-${outCount += 1}`);
  const result = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/export_evidence.js'), ...args, '--out', out], { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return out;
}
function publish(args, { env, script, cwd } = {}) {
  const result = childProcess.spawnSync(process.execPath, [script || path.join(repo, 'scripts/sam/check_publish.js'), ...args], { cwd: cwd || repo, encoding: 'utf8', env: env || process.env });
  return { code: result.status, out: result.stdout, err: result.stderr, lines: result.stdout.split('\n') };
}
const has = (result, prefix, code, pattern) => result.lines.some((line) => line.startsWith(`${prefix} ${code} `) && (!pattern || pattern.test(line)));
const codes = (result, prefix) => [...new Set(result.lines.filter((line) => line.startsWith(`${prefix} `)).map((line) => line.split(' ')[1]))].sort();
const refused = (result) => { assert.equal(result.code, 1, result.out + result.err); assert.match(result.out, /\nPUBLISH REFUSED errors=\d+ blocks=\d+\n$/); };
const worktrees = () => git(repo, ['worktree', 'list']).split('\n').length;

// A synthetic release dataset (demo_v04 made release-clean) and a provenance manifest whose facts the case sets.
const DATA = 'data/syn/pub.geojson';
const SOURCES = 'data/syn/pub_sources.json';
const PROV = 'docs/syn/pub_provenance.json';
const ARGS = ['--data', DATA, '--sources', SOURCES, '--legacy-inventory', LEGACY, '--provenance', PROV, '--year', '1938'];
{
  const data = readJson(path.join(repo, DEMO_DIR, 'demo_v04.geojson'));
  const sources = readJson(path.join(repo, DEMO_DIR, 'demo_sources.json'));
  data.meta.stage = 'release'; data.meta.synthetic = false; data.meta.dataset_id = 'syn-publish';
  sources[0].synthetic = false; sources[0].license_status = 'cleared';
  for (const feature of data.features) { const p = feature.properties; p.review_state = 'accepted'; p.license_status = 'cleared'; for (const claim of p.claims) claim.supports = ['dating', 'geometry', 'existence']; }
  writeJson(path.join(repo, DATA), data);
  writeJson(path.join(repo, SOURCES), sources);
  fs.mkdirSync(path.join(repo, 'docs/syn'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'docs/syn/record.md'), '# synthetic record\nSYNTHETIC record line\nSYNTHETIC older note, already there at the baseline\n');
}
const EV = [{ path: 'docs/syn/record.md', anchor: 'SYNTHETIC record line' }];
// Evidence written after the baseline: a new file with the verification note (the variant resets remove it again).
// Anchors carry a random token: the check searches the whole baseline tree, and this test file is in that tree.
const token = () => crypto.randomUUID();
const freshEvidence = () => {
  const anchor = `SYNTHETIC verification of the archive reference ${token()}`;
  fs.appendFileSync(path.join(repo, 'docs/syn/verify.md'), `${anchor}\n`);
  return { path: 'docs/syn/verify.md', anchor };
};
const OLD_ANCHOR = { path: 'docs/syn/record.md', anchor: 'SYNTHETIC older note, already there at the baseline' };
const CANDIDATE_B_EV = { url: 'https://example.org/candidate-b', accessed: '2099-01-01' };
const RECORD_AWAY_BYTES = 'the archived original record\n';
function provenance(edit) {
  const dataBuffer = fs.readFileSync(path.join(repo, DATA));
  const data = JSON.parse(dataBuffer.toString('utf8'));
  const recordSha = sha(fs.readFileSync(path.join(repo, 'docs/syn/record.md')));
  const fact = (value) => ({ value, status: 'present', reason: null, evidence: EV });
  const layer = (value) => ({ ...fact(value), export_label: `label ${value}` });
  const m = {
    provenance_schema: 'sam-provenance/0.1',
    dataset: { path: DATA, sha256: sha(dataBuffer), dataset_id: data.meta.dataset_id, dataset_revision: data.meta.dataset_revision },
    sources: {
      'source-synthetic-demo': {
        record: { path: null, sha256: sha(RECORD_AWAY_BYTES), status: 'not_in_repo', location: 'synthetic archive', reason: 'kept off the repository' },
        title: 'synthetic source', archive: fact('SYN ARCHIVE'), archive_ref: fact('SYN-REF-1'), document_date: fact('1939-07-07'), url: fact('https://example.org/syn'),
        license: { catalog: layer('cleared'), page_image: layer('cleared'), derived_geometry: layer('cleared'), gcp_coordinates: layer('CC0') },
      },
    },
    pages: {}, arms: {}, arbitrations: {}, gcp_sets: {}, builds: {},
    features: data.features.map((feature) => ({ feature_id: feature.id, claim_ids: feature.properties.claims.map((claim) => claim.claim_id), pages: [], locators: [], arms: [], arbitrations: [], gcp_set: null, build: null,
      gaps: ['L2', 'L3', 'L4', 'L5', 'L6'].map((ring) => ({ ring, status: 'known_absent', reason: 'synthetic fixture has no such ring' })) })),
  };
  if (edit) edit(m.sources['source-synthetic-demo'], m);
  writeJson(path.join(repo, PROV), m);
  return m;
}
const pending = (source) => {
  source.archive_ref = { value: 'SYN-REF-1', status: 'not_investigated', reason: 'archive reference matched by title only; check the original', evidence: EV };
  source.document_date = { value: null, status: 'conflict', reason: 'two records disagree', evidence: EV, candidates: [{ value: '1939-07-07', evidence: [OLD_ANCHOR] }, { value: '1939-10-07', evidence: [CANDIDATE_B_EV] }] };
};

// P1-14: record `commit` as the accepted state of a provenance manifest, with the tool, in the working tree (the
// caller commits it, as the acceptance thread does right after an acceptance merge).
const RECORD = 'data/sam/accepted_provenance.json';
function accept(commit, provenancePath = PROV) {
  const doc = path.join(repo, 'docs/syn/acceptance.md');
  if (!fs.existsSync(doc)) { fs.mkdirSync(path.dirname(doc), { recursive: true }); fs.writeFileSync(doc, '# synthetic acceptance record\n'); }
  const result = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/accepted_provenance.js'), '--set', '--provenance', provenancePath, '--commit', commit, '--acceptance', 'docs/syn/acceptance.md'], { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

// 1. A clean, cleared, fully verified package is publishable with the baseline taken from the record; the temporary
// worktree is removed. An explicit --baseline equal to the record is accepted.
provenance();
const clean = commitAll(repo, 'publishable fixture');
accept(clean);
const cleanAccepted = commitAll(repo, 'accepted-provenance: clean');
const before = worktrees();
const okResult = publish(['--export', exportPackage(ARGS)]);
assert.equal(okResult.code, 0, okResult.out + okResult.err);
assert.match(okResult.out, /re-export at [0-9a-f]{7} identical \(4 files\)\n/);
assert.ok(okResult.out.includes(`baseline ${clean} (`) && okResult.out.includes(`from ${RECORD}`), okResult.out);
assert.match(okResult.out, /\nPUBLISH OK\n$/);
assert.equal(worktrees(), before, 'temporary worktree removed');
const withInterpretation = publish(['--export', exportPackage([...ARGS, '--interpretation', 'demo-v04']), '--baseline', clean]);
assert.equal(withInterpretation.code, 0, withInterpretation.out + withInterpretation.err);
assert.match(withInterpretation.out, /, matches --baseline;/);
ok('clean, cleared, verified package: PUBLISH OK with the recorded baseline (also exported with --interpretation and an explicit matching --baseline); re-export identical; worktree removed');

// 2. Pending provenance blocks; unchanged pending items are blocks, not errors.
provenance(pending);
const base = commitAll(repo, 'baseline with a pending archive reference and a date conflict');
const baseDate = git(repo, ['show', '-s', '--format=%cs', base]);
accept(base);
commitAll(repo, 'accepted-provenance: base');
const pendingResult = publish(['--export', exportPackage(ARGS)]);
refused(pendingResult);
assert.deepEqual(codes(pendingResult, 'ERROR'), []);
assert.ok(has(pendingResult, 'BLOCK', 'B_UNVERIFIED', /archive_ref provenance status not_investigated/));
assert.ok(has(pendingResult, 'BLOCK', 'B_UNVERIFIED', /document_date provenance status conflict/));
ok('pending archive reference and date conflict block publication without errors');

// 3. Status changes since the baseline: each inconsistent combination is an error; the honest one passes.
function variant(label, edit) {
  git(repo, ['reset', '-q', '--hard', base]);
  provenance((source, m) => { pending(source); edit(source, m); });
  accept(base);
  commitAll(repo, label);
  return publish(['--export', exportPackage(ARGS)]);
}
const toPresent = (fact, value, reason, evidence) => Object.assign(fact, { value, status: 'present', reason, evidence });
{
  const r = variant('flip keeps reason', (s) => toPresent(s.archive_ref, 'SYN-REF-1', s.archive_ref.reason, [...EV, freshEvidence()]));
  refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_REASON', /archive_ref status changed not_investigated -> present but the not_investigated reason was kept/), r.out);
  assert.ok(!has(r, 'ERROR', 'E_FLIP_EVIDENCE'));
}
{ const r = variant('flip without new evidence', (s) => toPresent(s.archive_ref, 'SYN-REF-1', null, EV)); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /no evidence that was not already recorded/), r.out); }
{ const r = variant('flip with stale url', (s) => toPresent(s.archive_ref, 'SYN-REF-1', null, [...EV, { url: 'https://example.org/catalogue', accessed: '2000-01-01' }])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /no added evidence is from after the baseline/), r.out); }
{ const r = variant('flip with fresh url', (s) => toPresent(s.archive_ref, 'SYN-REF-1', null, [...EV, { url: 'https://example.org/catalogue', accessed: baseDate }])); assert.deepEqual(codes(r, 'ERROR'), [], r.out); }
{ const r = variant('url accessed in the future (s13)', (s) => toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, { url: 'https://example.org/catalogue', accessed: '2099-12-31' }])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /a url must be accessed between the baseline/), r.out); }
{ const r = variant('the provenance manifest as its own evidence (s11)', (s) => { const reason = `checked against the catalogue page ${token()}`; toPresent(s.archive_ref, 'SYN-REF-1', reason, [...EV, { path: PROV, anchor: reason }]); }); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /a path must not be the provenance manifest/), r.out); }
{
  const r = variant('old text copied into a new file (s8)', (s) => { fs.copyFileSync(path.join(repo, 'docs/syn/record.md'), path.join(repo, 'docs/syn/copy.md')); toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, { path: 'docs/syn/copy.md', anchor: OLD_ANCHOR.anchor }]); });
  refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /anchor text must not appear anywhere in the baseline tree/), r.out);
}
{ const r = variant('conflict to an outside value', (s) => toPresent(s.document_date, '1939-08-01', null, [...EV, freshEvidence()]) && delete s.document_date.candidates); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_CONFLICT', /not one of the recorded candidates \["1939-07-07","1939-10-07"\]/), r.out); }
{ const r = variant('conflict to a candidate', (s) => toPresent(s.document_date, '1939-10-07', null, [...EV, freshEvidence()]) && delete s.document_date.candidates); assert.deepEqual(codes(r, 'ERROR'), [], r.out); }
{ const r = variant('downgrade-sideways keeps reason', (s) => Object.assign(s.archive_ref, { status: 'known_absent', value: null })); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_REASON', /not_investigated -> known_absent/), r.out); }
{ const r = variant('silent value change', (s) => { s.url.value = 'https://example.org/other'; }); refused(r); assert.ok(has(r, 'ERROR', 'E_SILENT_CHANGE', /url present value changed/), r.out); }
{
  const r = variant('record link to a different file', (s) => { fs.writeFileSync(path.join(repo, 'docs/syn/rec2.md'), 'a different file\n'); s.record = { path: 'docs/syn/rec2.md', sha256: sha('a different file\n'), status: 'present' }; });
  refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_SHA', /record the file was recorded with sha256/), r.out);
}
{ const r = variant('record link to the same file', (s) => { fs.writeFileSync(path.join(repo, 'docs/syn/rec2.md'), RECORD_AWAY_BYTES); s.record = { path: 'docs/syn/rec2.md', sha256: sha(RECORD_AWAY_BYTES), status: 'present' }; }); assert.deepEqual(codes(r, 'ERROR'), [], r.out); }
{ const r = variant('reason kept with a trailing space', (s) => toPresent(s.archive_ref, 'SYN-REF-1', `${s.archive_ref.reason} `, [...EV, freshEvidence()])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_REASON'), r.out); }
{ const r = variant('reason kept with changed inner spacing', (s) => toPresent(s.archive_ref, 'SYN-REF-1', `  ${s.archive_ref.reason.replace(/ /g, '\t ')}\n`, [...EV, freshEvidence()])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_REASON'), r.out); }
{ const r = variant('old anchor in an old file (s4)', (s) => toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, OLD_ANCHOR])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /no added evidence is from after the baseline/), r.out); }
{
  const r = variant('new anchor appended to an old file', (s) => { const anchor = `SYNTHETIC archive reference checked ${token()}`; fs.appendFileSync(path.join(repo, 'docs/syn/record.md'), `${anchor}\n`); toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, { path: 'docs/syn/record.md', anchor }]); });
  assert.deepEqual(codes(r, 'ERROR'), [], r.out);
}
{ const r = variant('candidate evidence reused (s5)', (s) => { toPresent(s.document_date, '1939-10-07', 'took candidate B', [CANDIDATE_B_EV]); delete s.document_date.candidates; }); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /document_date .*no evidence that was not already recorded at the baseline \(on the fact or its candidates\)/), r.out); }
{ const r = variant('command evidence alone (s6)', (s) => toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, { command: 'echo ok', output: 'ok' }])); refused(r); assert.ok(has(r, 'ERROR', 'E_FLIP_EVIDENCE', /a command does not count on its own/), r.out); }
{ const r = variant('command beside a new file', (s) => toPresent(s.archive_ref, 'SYN-REF-1', 'checked', [...EV, { command: 'node verify.js', output: 'match' }, freshEvidence()])); assert.deepEqual(codes(r, 'ERROR'), [], r.out); }
{
  const r = variant('both resolved honestly', (s) => { toPresent(s.archive_ref, 'SYN-REF-1', null, [...EV, freshEvidence()]); toPresent(s.document_date, '1939-07-07', null, [...EV, freshEvidence()]); delete s.document_date.candidates; });
  assert.equal(r.code, 0, r.out); assert.match(r.out, /NOTE CHANGED \/sources\/source-synthetic-demo\/archive_ref not_investigated -> present/);
}
{
  git(repo, ['reset', '-q', '--hard', base]);
  const mixed = (m, reverse) => { const gaps = m.features[0].gaps; gaps[0].status = 'not_investigated'; gaps[0].reason = 'not looked at yet'; if (reverse) gaps.reverse(); };
  provenance((source, m) => { pending(source); mixed(m, false); });
  const mixedBase = commitAll(repo, 'mixed gap statuses');
  provenance((source, m) => { pending(source); mixed(m, true); });
  accept(mixedBase);
  commitAll(repo, 'same gaps, reordered');
  const r = publish(['--export', exportPackage(ARGS)]);
  assert.deepEqual(codes(r, 'ERROR'), [], r.out);
  assert.match(r.out, /provenance changes since baseline 0\n/, r.out);
}
ok('status changes: kept reason (also with changed whitespace), no new evidence, stale url, old anchor in an old file, old text copied into a new file, the manifest as its own evidence, future url, reused candidate evidence, command alone, outside conflict value, sideways move with old reason, silent value change, different file all fail; honest flips pass and are listed');

// 4. A tampered or incomplete package, a dirty export and a bad baseline are refused.
git(repo, ['reset', '-q', '--hard', cleanAccepted]);
const good = exportPackage(ARGS);
const copyPackage = () => { const dir = path.join(outBase, `copy-${outCount += 1}`); fs.cpSync(good, dir, { recursive: true }); return dir; };
{ const dir = copyPackage(); fs.writeFileSync(path.join(dir, 'notes.txt'), 'x'); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_PACKAGE_FILES')); }
{ const dir = copyPackage(); fs.rmSync(path.join(dir, 'sources.json')); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_PACKAGE_FILES')); }
{ const dir = copyPackage(); const m = readJson(path.join(dir, 'manifest.json')); m.features[0].spatial_error = { meters: 1, reason: 'tampered' }; writeJson(path.join(dir, 'manifest.json'), m); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_REPRODUCE', /^ERROR E_REPRODUCE \/manifest\.json /), r.out); }
{ const dir = copyPackage(); const f = readJson(path.join(dir, 'features.geojson')); f.features.pop(); writeJson(path.join(dir, 'features.geojson'), f); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_REPRODUCE', /features\.geojson differs/), r.out); }
{ const dir = copyPackage(); fs.appendFileSync(path.join(dir, 'provenance.json'), ' '); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_PROVENANCE_SHA'), r.out); }
{ const dir = copyPackage(); const m = readJson(path.join(dir, 'manifest.json')); m.code.git_head = 'f'.repeat(40); writeJson(path.join(dir, 'manifest.json'), m); const r = publish(['--export', dir]); refused(r); assert.ok(has(r, 'ERROR', 'E_GIT_HEAD'), r.out); }
{
  fs.appendFileSync(path.join(repo, 'README.md'), '\nlocal edit\n');
  const out = path.join(outBase, `dirty-${outCount += 1}`);
  const result = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/export_evidence.js'), ...ARGS, '--allow-dirty', '--out', out], { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  git(repo, ['checkout', '--', 'README.md']);
  const r = publish(['--export', out]); refused(r); assert.ok(has(r, 'ERROR', 'E_DIRTY_EXPORT', / M README\.md/), r.out);
}
{
  // A later acceptance than the export: the recorded baseline is not an ancestor of the package's commit.
  fs.writeFileSync(path.join(repo, 'docs/syn/later.md'), 'later\n'); const later = commitAll(repo, 'later commit'); accept(later); commitAll(repo, 'accepted-provenance: later');
  const r = publish(['--export', good]); refused(r); assert.ok(has(r, 'ERROR', 'E_BASELINE', /is not an ancestor of the export commit/), r.out);
  git(repo, ['reset', '-q', '--hard', cleanAccepted]);
}
ok('extra or missing file, edited manifest, edited features, edited provenance, unknown commit, dirty export, a recorded baseline later than the export are refused');

// 5. Arguments fail closed with exit 2.
for (const [args, pattern] of [[['--baseline', clean], /missing --export/], [['--export', good, '--baseline', clean, '--force'], /unknown argument/], [['--export', good, '--export', good, '--baseline', clean], /duplicate argument/], [['--export', good, '--baseline', 'no-such-rev'], /is not a commit/], [['--export', path.join(outBase, 'missing'), '--baseline', clean], /cannot read --export/]]) {
  const r = publish(args); assert.equal(r.code, 2, r.out + r.err); assert.match(r.err, pattern);
}
ok('missing --export, unknown or duplicate arguments, a non-commit baseline and an unreadable package exit 2');

// 6. Real v3 data: the committed P1-12 sample is refused for the expected reasons only; honest GCP mismatches block and
// a value change without new evidence is an error.
git(repo, ['reset', '-q', '--hard', cleanAccepted]);
const sample = path.join(repo, 'docs/sam/audit/P1-12_sample/1938-06-14');
{
  // No --baseline: the real record names e9145ff for provenance_v3.json (P1-13 ran these with --baseline e9145ff).
  const r = publish(['--export', sample]);
  assert.match(r.out, /baseline e9145ffde99852ee9a311bcf7bdf7eddee0d8c1f \(2026-12-28\) from data\/sam\/accepted_provenance\.json/, r.out);
  refused(r);
  assert.deepEqual(codes(r, 'ERROR'), [], r.out);
  assert.deepEqual(codes(r, 'BLOCK'), ['B_NOT_CLEARED', 'B_UNVERIFIED']);
  for (const pointer of ['/sources/src-jacar-d5-1939/archive_ref provenance status not_investigated', '/sources/src-jacar-d5-1939/document_date provenance status conflict']) assert.ok(r.out.includes(`BLOCK B_UNVERIFIED ${pointer}`), pointer);
  assert.ok(r.out.includes('BLOCK B_NOT_CLEARED /redistribution_reasons dataset stage is draft'));
}
{
  const file = path.join(repo, 'data/sam/huanghe1938/provenance_v3.json');
  const m = readJson(file);
  for (const point of m.gcp_sets['bmap-r2-dedup'].points.slice(0, 2)) {
    const v = point.wikidata_recheck.value;
    v.wikidata_lat = v.repo_lat + 0.001;
    v.dlat_arcsec = Math.abs(v.wikidata_lat - v.repo_lat) * 3600;
    const rad = (d) => d * Math.PI / 180;
    const h = Math.sin(rad(v.wikidata_lat - v.repo_lat) / 2) ** 2 + Math.cos(rad(v.repo_lat)) * Math.cos(rad(v.wikidata_lat)) * Math.sin(rad(v.wikidata_lon - v.repo_lon) / 2) ** 2;
    v.diff_m = 2 * 6371008.8 * Math.asin(Math.sqrt(h));
    v.verdict = 'mismatch';
  }
  fs.writeFileSync(file, JSON.stringify(m, null, 2) + '\n');
  commitAll(repo, 'two honest GCP mismatches');
  const D = 'data/sam/huanghe1938';
  const r = publish(['--export', exportPackage(['--data', `${D}/huanghe1938_bmap_v3.geojson`, '--sources', `${D}/fronts_sources.json`, '--legacy-inventory', LEGACY, '--provenance', `${D}/provenance_v3.json`, '--year', '1938', '--date', '1938-06-14'])]);
  refused(r);
  assert.equal(r.lines.filter((line) => line.startsWith('BLOCK B_GCP_MISMATCH ')).length, 2, r.out);
  assert.equal(r.lines.filter((line) => line.startsWith('ERROR E_SILENT_CHANGE ') && line.includes('/wikidata_recheck ')).length, 2, r.out);
}
ok('real v3 sample: refused with only B_UNVERIFIED (archive_ref, document_date, …) and B_NOT_CLEARED; GCP mismatches block, unexplained value changes are errors');

// 7. The provenance is re-checked with this checker, not only the one the export ran with: a string lastrevid that the
// P1-12-era checker accepted is an error here.
{
  git(repo, ['reset', '-q', '--hard', cleanAccepted]);
  const oldChecker = childProcess.spawnSync('git', ['show', 'de094a0:scripts/sam/check_provenance.js'], { cwd: repo, encoding: 'buffer' });
  assert.equal(oldChecker.status, 0);
  const newChecker = fs.readFileSync(path.join(repo, 'scripts/sam/check_provenance.js'));
  fs.writeFileSync(path.join(repo, 'scripts/sam/check_provenance.js'), oldChecker.stdout);
  const file = path.join(repo, 'data/sam/huanghe1938/provenance_v3.json');
  const m = readJson(file);
  const v = m.gcp_sets['bmap-r2-dedup'].points[0].wikidata_recheck.value;
  v.lastrevid = String(v.lastrevid);
  fs.writeFileSync(file, JSON.stringify(m, null, 2) + '\n');
  commitAll(repo, 'P1-12-era checker and a string lastrevid');
  const D = 'data/sam/huanghe1938';
  const pkg = exportPackage(['--data', `${D}/huanghe1938_bmap_v3.geojson`, '--sources', `${D}/fronts_sources.json`, '--legacy-inventory', LEGACY, '--provenance', `${D}/provenance_v3.json`, '--year', '1938']);
  fs.writeFileSync(path.join(repo, 'scripts/sam/check_provenance.js'), newChecker);
  commitAll(repo, 'current checker back');
  const r = publish(['--export', pkg]);
  refused(r);
  assert.match(r.out, /re-export at [0-9a-f]{7} identical/);
  assert.ok(has(r, 'ERROR', 'E_PROVENANCE', /E_RECHECK .*lastrevid must be a positive integer/), r.out);
}
ok('provenance accepted by the export-time checker is re-checked with the current one (string lastrevid is an error)');

// 8 (acceptance R-4). Fail closed: a failing git subcommand or a checker outside a git work tree refuses a package that
// would otherwise pass; only a run that reaches the end can say PUBLISH OK.
{
  const realGit = childProcess.spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  assert.ok(realGit, 'git on PATH');
  const wrapDir = tempDir('p113-gitwrap-');
  fs.writeFileSync(path.join(wrapDir, 'git'), `#!/bin/sh\nfor a in "$@"; do if [ "$a" = "$FAIL_ARG" ]; then echo "simulated failure" >&2; exit 128; fi; done\nexec ${realGit} "$@"\n`);
  fs.chmodSync(path.join(wrapDir, 'git'), 0o755);
  const failing = (arg) => ({ ...process.env, PATH: `${wrapDir}${path.delimiter}${process.env.PATH}`, FAIL_ARG: arg });
  const internal = (r) => { refused(r); assert.ok(has(r, 'ERROR', 'E_INTERNAL', /check stopped before finishing/), r.out + r.err); assert.doesNotMatch(r.out, /PUBLISH OK/); };

  git(repo, ['reset', '-q', '--hard', cleanAccepted]);
  const cleanPackage = exportPackage(ARGS);
  assert.equal(publish(['--export', cleanPackage]).code, 0, 'the clean package passes when git works');
  internal(publish(['--export', cleanPackage], { env: failing('--format=%cs') }));
  internal(publish(['--export', cleanPackage], { env: failing('worktree') }));
  assert.equal(worktrees(), before, 'no worktree left after a failed run');

  git(repo, ['reset', '-q', '--hard', base]);
  provenance((source) => { pending(source); toPresent(source.archive_ref, 'SYN-REF-1', null, [...EV, freshEvidence()]); toPresent(source.document_date, '1939-07-07', null, [...EV, freshEvidence()]); delete source.document_date.candidates; });
  accept(base);
  commitAll(repo, 'honest flips for the git grep failure case');
  const flipPackage = exportPackage(ARGS);
  assert.equal(publish(['--export', flipPackage]).code, 0, 'honest flips pass when git works');
  internal(publish(['--export', flipPackage], { env: failing('grep') }));

  const outside = tempDir('p113-outside-');
  for (const name of ['check_publish.js', 'check_provenance.js', 'accepted_provenance.js']) fs.copyFileSync(path.join(repo, 'scripts/sam', name), path.join(outside, name));
  internal(publish(['--export', cleanPackage], { script: path.join(outside, 'check_publish.js'), cwd: os.tmpdir() }));
}
ok('fail closed: git show, git worktree or git grep failing, or the checker outside a git work tree, refuse with E_INTERNAL');

// 9 (P1-14). The accepted-provenance record: fail closed on every defect; an explicit --baseline must equal the record.
{
  git(repo, ['reset', '-q', '--hard', cleanAccepted]);
  const pkg = exportPackage(ARGS);
  const recordFile = path.join(repo, RECORD);
  const recorded = readJson(recordFile);
  const entryOf = (record) => record.entries.find((entry) => entry.provenance === PROV);
  const recordCase = (label, edit, pattern) => {
    git(repo, ['reset', '-q', '--hard', cleanAccepted]);
    const record = JSON.parse(JSON.stringify(recorded));
    const text = edit(record);
    if (text === null) fs.rmSync(recordFile); else fs.writeFileSync(recordFile, typeof text === 'string' ? text : `${JSON.stringify(record, null, 2)}\n`);
    commitAll(repo, `record case: ${label}`);
    const r = publish(['--export', pkg]);
    refused(r);
    assert.ok(has(r, 'ERROR', 'E_BASELINE_RECORD', pattern), `${label}\n${r.out}`);
    assert.doesNotMatch(r.out, /re-export at/, `${label}: the check must stop before comparing`);
  };
  recordCase('record removed', () => null, /cannot read data\/sam\/accepted_provenance\.json at HEAD/);
  recordCase('record not JSON', () => '{"schema": ', /cannot parse/);
  recordCase('wrong schema', (record) => { record.schema = 'sam-accepted-provenance/0.2'; }, /schema must be sam-accepted-provenance\/0\.1/);
  recordCase('unknown top-level key', (record) => { record.baseline = clean; }, /top-level keys must be/);
  recordCase('no entries', (record) => { record.entries = []; }, /entries must be a non-empty array/);
  recordCase('extra entry key', (record) => { entryOf(record).accepted_on = '2026-12-28'; }, /must have exactly acceptance_record, accepted_commit, provenance, sha256/);
  recordCase('short commit id', (record) => { entryOf(record).accepted_commit = clean.slice(0, 7); }, /full 40-digit lowercase commit id/);
  recordCase('uppercase sha256', (record) => { entryOf(record).sha256 = entryOf(record).sha256.toUpperCase(); }, /64 lowercase hex digits/);
  recordCase('path outside the repository', (record) => { entryOf(record).acceptance_record = '../acceptance.md'; }, /acceptance_record must be a path inside the repository/);
  recordCase('duplicate entry', (record) => { record.entries.push({ ...entryOf(record) }); }, /has more than one entry/);
  recordCase('sha256 does not match the file at the commit', (record) => { entryOf(record).sha256 = 'a'.repeat(64); }, /sha256 at [0-9a-f]{40} is [0-9a-f]{64}, the record says a{64}/);
  recordCase('commit without the manifest', (record) => { entryOf(record).accepted_commit = git(repo, ['rev-parse', `${clean}^`]); }, /docs\/syn\/pub_provenance\.json cannot be read at/);
  recordCase('unknown commit', (record) => { entryOf(record).accepted_commit = 'e'.repeat(40); }, /is not a commit in this repository/);
  recordCase('acceptance record missing', (record) => { entryOf(record).acceptance_record = 'docs/syn/no-such-acceptance.md'; }, /acceptance_record docs\/syn\/no-such-acceptance\.md does not exist at HEAD/);
  recordCase('no entry for this manifest', (record) => { record.entries = record.entries.filter((entry) => entry.provenance !== PROV); }, /records no accepted baseline for docs\/syn\/pub_provenance\.json/);
  {
    // A commit on a side branch (same manifest bytes) is not merged here: refused even though its sha256 matches.
    git(repo, ['reset', '-q', '--hard', cleanAccepted]);
    git(repo, ['checkout', '-q', '-b', 'record-side']); fs.writeFileSync(path.join(repo, 'docs/syn/side.md'), 'side\n'); const side = commitAll(repo, 'side commit'); git(repo, ['checkout', '-q', '-']);
    recordCase('commit not an ancestor of HEAD', (record) => { entryOf(record).accepted_commit = side; }, /is not an ancestor of HEAD/);
  }
  {
    // Only the committed record counts: an uncommitted edit is refused, even one that would be valid.
    git(repo, ['reset', '-q', '--hard', cleanAccepted]);
    const record = JSON.parse(JSON.stringify(recorded));
    record.note = 'edited but not committed';
    fs.writeFileSync(recordFile, `${JSON.stringify(record, null, 2)}\n`);
    const r = publish(['--export', pkg]); refused(r); assert.ok(has(r, 'ERROR', 'E_BASELINE_RECORD', /has uncommitted changes/), r.out);
    git(repo, ['checkout', '--', RECORD]);
  }
  {
    // An explicit --baseline other than the record is refused, also when it names the same file content.
    git(repo, ['reset', '-q', '--hard', cleanAccepted]);
    const r = publish(['--export', pkg, '--baseline', cleanAccepted]); refused(r);
    assert.ok(has(r, 'ERROR', 'E_BASELINE_RECORD', /differs from the recorded acceptance/), r.out);
    assert.doesNotMatch(r.out, /re-export at/);
    assert.equal(publish(['--export', pkg, '--baseline', clean]).code, 0, 'the explicit --baseline equal to the record passes');
  }
  {
    // Acceptance S8 (P1-14 acceptance §3), now refused: on a branch, flip a status without new evidence and move the
    // record to that branch commit; merge the branch --no-ff into the mainline and run from the mainline.
    const mainline = git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
    git(repo, ['reset', '-q', '--hard', base]);
    accept(base);
    commitAll(repo, 'accepted-provenance: base (S8)');
    git(repo, ['checkout', '-q', '-b', 's8-branch']);
    provenance((source) => { pending(source); toPresent(source.archive_ref, 'SYN-REF-1', source.archive_ref.reason, EV); });
    const flip = commitAll(repo, 'S8: flip without new evidence');
    accept(flip);
    commitAll(repo, 'S8: move the record on the branch');
    git(repo, ['checkout', '-q', mainline]);
    fs.writeFileSync(path.join(repo, 'docs/syn/mainline.md'), `mainline ${token()}\n`);
    commitAll(repo, 'S8: a mainline commit');
    git(repo, ['merge', '--no-ff', '-q', '-m', 'S8: merge the branch', 's8-branch']);
    const r = publish(['--export', exportPackage(ARGS)]);
    refused(r);
    assert.ok(has(r, 'ERROR', 'E_BASELINE_RECORD', new RegExp(`accepted_commit ${flip} is not on the first-parent chain of HEAD`)), r.out);
    assert.doesNotMatch(r.out, /re-export at/);
    git(repo, ['reset', '-q', '--hard', cleanAccepted]);
  }
}
ok('accepted-provenance record: a record moved on a branch and merged --no-ff (acceptance S8), missing, unparsable, wrong schema or keys, bad ids, duplicate, sha256 mismatch, commit without the manifest, unknown or unmerged commit, missing acceptance record, no entry, uncommitted edit, explicit --baseline other than the record are all refused');

// 10 (P1-13 acceptance N-2). Worktrees left by killed runs are removed at the next start; live ones and others are kept.
{
  git(repo, ['reset', '-q', '--hard', cleanAccepted]);
  const pkg = exportPackage(ARGS);
  const listed = () => git(repo, ['worktree', 'list', '--porcelain']).split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice('worktree '.length));
  const leftover = (pid) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p113-head-'));
    tempDirs.push(dir);
    if (pid !== null) fs.writeFileSync(path.join(dir, 'owner.pid'), `${pid}\n`);
    git(repo, ['worktree', 'add', '--detach', '--quiet', path.join(dir, 'tree'), 'HEAD']);
    return path.join(dir, 'tree');
  };
  const deadPid = childProcess.spawnSync(process.execPath, ['-e', '0']).pid;
  const dead = leftover(deadPid);
  git(repo, ['worktree', 'lock', '--reason', 'initializing', dead]); // as left by a run killed inside `git worktree add`
  const legacy = leftover(null);
  const live = leftover(process.pid);
  const otherDir = tempDir('p114-other-');
  git(repo, ['worktree', 'add', '--detach', '--quiet', path.join(otherDir, 'tree'), 'HEAD']);
  const other = path.join(otherDir, 'tree');
  // Mis-deletion guards (P1-14 acceptance R-2): same name but outside the system temporary directory; under a
  // p113-head-XXXXXX directory but not named tree; a longer name with the same prefix. All without an owner, all kept.
  const outsideTmp = path.join(tempDir('p114-notmp-'), `p113-head-${crypto.randomBytes(3).toString('hex')}`, 'tree');
  git(repo, ['worktree', 'add', '--detach', '--quiet', outsideTmp, 'HEAD']);
  const subDir = fs.mkdtempSync(path.join(os.tmpdir(), 'p113-head-')); tempDirs.push(subDir);
  const notTree = path.join(subDir, 'sub');
  git(repo, ['worktree', 'add', '--detach', '--quiet', notTree, 'HEAD']);
  const longDir = path.join(os.tmpdir(), `p113-head-${crypto.randomBytes(4).toString('hex').slice(0, 7)}`); tempDirs.push(longDir);
  const longName = path.join(longDir, 'tree');
  git(repo, ['worktree', 'add', '--detach', '--quiet', longName, 'HEAD']);
  const r = publish(['--export', pkg]);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /removed 2 temporary worktree\(s\) left by interrupted runs/);
  const now = listed().map((p) => (fs.existsSync(p) ? fs.realpathSync(p) : p));
  assert.ok(!fs.existsSync(dead) && !fs.existsSync(path.dirname(dead)), 'dead owner: directory removed');
  assert.ok(!fs.existsSync(legacy), 'P1-13 leftover without owner.pid removed');
  assert.ok(now.includes(fs.realpathSync(live)), 'live owner kept');
  assert.ok(now.includes(fs.realpathSync(other)), 'unrelated worktree kept');
  assert.ok(now.includes(fs.realpathSync(outsideTmp)), 'same name outside the system temporary directory kept');
  assert.ok(now.includes(fs.realpathSync(notTree)), 'worktree under p113-head-XXXXXX not named tree kept');
  assert.ok(now.includes(fs.realpathSync(longName)), 'longer directory name with the same prefix kept');
  assert.equal(now.length, before + 5, now.join('\n'));
  for (const tree of [live, other, outsideTmp, notTree, longName]) git(repo, ['worktree', 'remove', '--force', tree]);
  assert.equal(worktrees(), before);
  // The running check marks its own temporary directory with its process id before it adds the worktree.
  const realGit = childProcess.spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const spyDir = tempDir('p114-gitspy-');
  const log = path.join(spyDir, 'owner.log');
  fs.writeFileSync(path.join(spyDir, 'git'), `#!/bin/sh\nif [ "$1" = worktree ] && [ "$2" = add ]; then cat "$(dirname "$5")/owner.pid" >> "${log}" 2>/dev/null || echo missing >> "${log}"; fi\nexec ${realGit} "$@"\n`);
  fs.chmodSync(path.join(spyDir, 'git'), 0o755);
  const spied = publish(['--export', pkg], { env: { ...process.env, PATH: `${spyDir}${path.delimiter}${process.env.PATH}` } });
  assert.equal(spied.code, 0, spied.out + spied.err);
  const owner = fs.readFileSync(log, 'utf8').trim();
  assert.match(owner, /^[1-9][0-9]*$/, `owner.pid when the worktree is added: ${owner}`);
  assert.notEqual(Number(owner), process.pid);
}
ok('worktrees left by killed runs (dead owner, also locked, or no owner.pid) are removed at the next start; a live run, other worktrees, the same name outside the temporary directory, a non-tree worktree and a longer name are kept; a run writes owner.pid before adding its worktree');

process.stdout.write(`check_publish.test.js: ${passed} cases passed\n`);
