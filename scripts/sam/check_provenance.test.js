'use strict';

// P1-11 required tests for scripts/sam/check_provenance.js. Every case must be able to fail.
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('./check_provenance.js');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(__dirname, 'check_provenance.js');
const realManifest = path.join(root, 'data/sam/huanghe1938/provenance_v3.json');
const realData = path.join(root, 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson');
// 0.0001 degree of latitude on the 6371008.8 m sphere.
const SYN_DIFF_M = 11.12;
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const clone = (value) => JSON.parse(JSON.stringify(value));
let passed = 0;
const ok = (label) => { passed += 1; process.stdout.write(`ok ${passed} ${label}\n`); };

// A small synthetic repository whose manifest has only present / not_in_repo statuses.
const tempDirs = [];
process.on('exit', () => { for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true }); });
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p111-'));
  tempDirs.push(dir);
  const write = (relative, text) => { const file = path.join(dir, relative); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return sha(text); };
  const data = { type: 'FeatureCollection', meta: { dataset_id: 'syn-ds', dataset_revision: 'r1', synthetic: true }, features: [
    { type: 'Feature', id: 'syn-1', geometry: { type: 'Point', coordinates: [114, 34] }, properties: { claims: [{ claim_id: 'c-1', source_id: 'src-a', locator: 'p01 (10,20)' }, { claim_id: 'c-2', source_id: 'src-b', locator: 'gcp' }], derivation: { gcp_set_id: 'set-1' } } },
    { type: 'Feature', id: 'syn-2', geometry: { type: 'Point', coordinates: [115, 34] }, properties: { claims: [{ claim_id: 'c-3', source_id: 'src-a', locator: 'p01 (30,40)' }], derivation: { gcp_set_id: 'set-1' } } },
  ] };
  const dataText = `${JSON.stringify(data, null, 1)}\n`;
  const shaData = write('data/syn.geojson', dataText);
  const shaDoc = write('docs/notes.md', '# notes\n## 3 裁定\nSYNTHETIC evidence line\n');
  const shaRead = write('docs/reads/p01_t.json', '{"places":[]}\n');
  const shaPrompt = write('docs/reads/prompt.md', 'synthetic prompt\n');
  const pageSha = sha('page-image-bytes');
  const page2Sha = sha('page-two-bytes');
  const shaLog = write('docs/input_run.log', `INPUT docs/reads/p01_t.json sha256=${shaRead} places=0\nINPUT pages/p01.jpg sha256=${pageSha} images=1\nINPUT pages/p02.jpg sha256=${page2Sha} images=1\n`);
  const analysisText = '{"synthetic":true}\n';
  const shaAnalysis = write('docs/analysis.json', analysisText);
  const shaGaz = write('docs/gaz.json', `${JSON.stringify([{ name_on_map: 'A縣', lat: 34.5, lon: 114.5, source_kind: 'wikidata', source_url: 'https://www.wikidata.org/wiki/Q1', checked_by_main_session: true }])}\n`);
  const shaAlias = write('tools/alias.py', "ALIASES={'A縣':'A'}\n");
  const shaGcp = write('docs/gcp.json', `${JSON.stringify({ gcp_set_id: 'set-1', source: { path: 'docs/analysis.json', sha256: shaAnalysis }, points: [{ name: 'A', lat: 34.5, lon: 114.5 }] })}\n`);
  const shaGen = write('tools/build.py', 'print("synthetic")\n');
  const link = (p, s) => ({ path: p, sha256: s, status: 'present' });
  const ev = [{ path: 'docs/notes.md', anchor: 'SYNTHETIC evidence line' }];
  const fact = (value) => ({ value, status: 'present', reason: null, evidence: ev });
  const away = (reason) => ({ path: null, sha256: null, status: 'not_in_repo', location: 'off-repo machine', reason });
  const licence = (value) => ({ ...fact(value), export_label: `label ${value}` });
  const manifest = {
    provenance_schema: 'sam-provenance/0.1',
    dataset: { path: 'data/syn.geojson', sha256: shaData, dataset_id: 'syn-ds', dataset_revision: 'r1' },
    sources: {
      'src-a': { record: link('docs/notes.md', shaDoc), title: 'synthetic archive', archive: fact('ARCH'), archive_ref: fact('REF-1'), document_date: fact('1939-01-01'), url: fact('https://example.org/'), license: { catalog: licence('cite'), page_image: licence('ask'), derived_geometry: licence('cc-by') } },
      'src-b': { record: link('docs/notes.md', shaDoc), title: 'synthetic coords', archive: fact('WD'), archive_ref: { value: null, status: 'known_absent', reason: 'per item', evidence: ev }, document_date: fact('n/a'), url: fact('https://example.org/wd'), license: { gcp_coordinates: licence('CC0') } },
    },
    pages: {
      'X-p01': { source_id: 'src-a', page_no: 'p01', image: { path: 'pages/p01.jpg', sha256: pageSha, status: 'not_in_repo', location: 'excluded dir', reason: 'third-party image' }, recorded_in: link('docs/input_run.log', shaLog), render: fact('render-x'), same_file_check: fact('same') },
      'X-p02': { source_id: 'src-a', page_no: 'p02', image: { path: 'pages/p02.jpg', sha256: page2Sha, status: 'not_in_repo', location: 'excluded dir', reason: 'third-party image' }, recorded_in: link('docs/input_run.log', shaLog), render: fact('render-x'), same_file_check: fact('same') },
    },
    arms: { 'reads/p01_t': { file: link('docs/reads/p01_t.json', shaRead), input_log: link('docs/input_run.log', shaLog), reader: { value: 'model-x', status: 'not_in_repo', reason: 'inferred from docs', evidence: ev, location: 'off-repo runs' }, prompt: link('docs/reads/prompt.md', shaPrompt), schema: away('schema kept off repo') } },
    arbitrations: { 'notes-s3': { doc: link('docs/notes.md', shaDoc), section: '§3', anchor: '## 3 裁定', decides: 'synthetic ruling' } },
    gcp_sets: { 'set-1': { file: link('docs/gcp.json', shaGcp), analysis: link('docs/analysis.json', shaAnalysis), gazetteer: link('docs/gaz.json', shaGaz), alias_rule: link('tools/alias.py', shaAlias), transform: fact('poly2'), loo_max_m: fact(10), points: [{ name: 'A', gazetteer_index: 0, gazetteer_name_on_map: 'A縣', source_kind: 'wikidata', source_url: 'https://www.wikidata.org/wiki/Q1', checked_by_main_session: true, wikidata_recheck: { value: { qid: 'Q1', lastrevid: 1, wikidata_lat: 34.5001, wikidata_lon: 114.5, repo_lat: 34.5, repo_lon: 114.5, diff_m: SYN_DIFF_M, verdict: 'match' }, status: 'present', reason: null, evidence: [{ url: 'https://www.wikidata.org/wiki/Q1', accessed: '2026-12-28' }] } }] } },
    builds: { 'build-1': { generator: link('tools/build.py', shaGen), generator_deps: [], inputs: [link('docs/gcp.json', shaGcp)], command: fact('python3 tools/build.py'), generated_at_commit: fact('abc'), rerun: fact('same') } },
    features: [
      { feature_id: 'syn-1', claim_ids: ['c-1', 'c-2'], pages: ['X-p01'], locators: [{ page_id: 'X-p01', x: 10, y: 20, coord_system: 'page_px', from: 'c-1' }], arms: ['reads/p01_t'], arbitrations: ['notes-s3'], gcp_set: 'set-1', build: 'build-1', gaps: [] },
      { feature_id: 'syn-2', claim_ids: ['c-3'], pages: ['X-p01'], locators: [{ page_id: 'X-p01', x: 30, y: 40, coord_system: 'page_px', from: 'c-3' }], arms: ['reads/p01_t'], arbitrations: ['notes-s3'], gcp_set: 'set-1', build: 'build-1', gaps: [] },
    ],
  };
  return { dir, manifest, dataPath: path.join(dir, 'data/syn.geojson'), write };
}

function check(repo, manifest, extra = []) {
  const file = path.join(repo.dir, `manifest-${crypto.randomUUID()}.json`);
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 1)}\n`);
  return run(['--provenance', file, '--data', repo.dataPath, ...extra]);
}
const fails = (result, code, line) => {
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.match(result.stdout, new RegExp(`^ERROR ${code} `, 'm'), result.stdout);
  if (line) assert.ok(result.stdout.split('\n').some((text) => text.startsWith(`ERROR ${code} `) && line.test(text)), `${code} ${line}\n${result.stdout}`);
  assert.match(result.stdout, /PROVENANCE FAILED errors=\d+\n$/);
};

// 1. Valid manifests pass; dataset sha256 mismatch fails.
const real = run(['--provenance', realManifest, '--data', realData]);
assert.equal(real.code, 0, real.stdout);
assert.match(real.stdout, /features=15 /);
assert.match(real.stdout, /\nPROVENANCE OK\n$/);
const repo = makeRepo();
const good = check(repo, repo.manifest);
assert.equal(good.code, 0, good.stdout);
assert.match(good.stdout, /PROVENANCE OK\n$/);
ok('valid real v3 manifest and synthetic manifest pass');
{
  const r2 = makeRepo();
  fs.appendFileSync(r2.dataPath, ' ');
  fails(check(r2, r2.manifest), 'E_DATASET_SHA');
  ok('dataset sha256 mismatch fails');
}

// 2. Missing feature, extra feature, claim id that the data does not have.
{ const m = clone(repo.manifest); m.features.pop(); fails(check(repo, m), 'E_FEATURE_MISSING'); ok('missing feature entry fails'); }
{ const m = clone(repo.manifest); m.features.push({ ...clone(m.features[1]), feature_id: 'syn-9' }); fails(check(repo, m), 'E_FEATURE_EXTRA'); ok('extra feature entry fails'); }
{ const m = clone(repo.manifest); m.features[0].claim_ids[1] = 'c-404'; fails(check(repo, m), 'E_CLAIM'); ok('claim id not in data fails'); }
{ const m = clone(repo.manifest); m.features[0].claim_ids.pop(); fails(check(repo, m), 'E_CLAIM'); ok('claim id dropped from manifest fails (one to one)'); }

// 3. present file missing; present sha256 mismatch.
{ const m = clone(repo.manifest); m.arms['reads/p01_t'].prompt.path = 'docs/reads/absent.md'; fails(check(repo, m), 'E_FILE_MISSING'); ok('present file missing fails'); }
{ const m = clone(repo.manifest); m.builds['build-1'].generator.sha256 = '0'.repeat(64); fails(check(repo, m), 'E_SHA_MISMATCH'); ok('present sha256 mismatch fails'); }

// 4. non-present without reason; conflict with one candidate.
{ const m = clone(repo.manifest); m.arms['reads/p01_t'].schema.reason = ''; fails(check(repo, m), 'E_REASON_MISSING'); ok('not_in_repo link without reason fails'); }
{ const m = clone(repo.manifest); m.sources['src-a'].document_date = { value: null, status: 'conflict', reason: 'two dates', evidence: m.sources['src-a'].archive.evidence, candidates: [{ value: '1939-07-07', evidence: m.sources['src-a'].archive.evidence }] }; fails(check(repo, m), 'E_CONFLICT'); ok('conflict with one candidate fails'); }
{ const m = clone(repo.manifest); const e = m.sources['src-a'].archive.evidence; m.sources['src-a'].document_date = { value: null, status: 'conflict', reason: 'two dates', evidence: e, candidates: [{ value: 'a', evidence: e }, { value: 'b', evidence: e }] };
  assert.equal(check(repo, m).code, 0, 'two-candidate conflict is allowed without --require-complete'); ok('conflict with two candidates passes in p1 mode'); }

// 5. Dangling id references.
{ const m = clone(repo.manifest); m.features[0].arms.push('reads/p99_t'); fails(check(repo, m), 'E_REF'); ok('dangling arm reference fails'); }
{ const m = clone(repo.manifest); m.pages['X-p01'].source_id = 'src-zz'; fails(check(repo, m), 'E_REF'); ok('dangling page source fails'); }
{ const m = clone(repo.manifest); m.features[1].gcp_set = 'set-2'; fails(check(repo, m), 'E_REF'); ok('dangling gcp set fails'); }

// Extra fail-closed cases (§10 and §1): logged sha256, gcp vs gazetteer, empty ring, licence layer, evidence anchor.
{ const r3 = makeRepo(); const shaRead = r3.write('docs/reads/p01_t.json', '{"places":[1]}\n'); const m = clone(r3.manifest); m.arms['reads/p01_t'].file.sha256 = shaRead; fails(check(r3, m), 'E_LOGGED_SHA'); ok('read file differing from input_run.log fails'); }
{ const m = clone(repo.manifest); m.pages['X-p01'].image.sha256 = '1'.repeat(64); fails(check(repo, m), 'E_LOGGED_SHA'); ok('page image sha256 not in input_run.log fails'); }
{ const r4 = makeRepo(); const analysisSha = sha('{"synthetic":true}\n'); const gcpSha = r4.write('docs/gcp.json', `${JSON.stringify({ gcp_set_id: 'set-1', source: { path: 'docs/analysis.json', sha256: analysisSha }, points: [{ name: 'A', lat: 34.6, lon: 114.5 }] })}\n`);
  const m = clone(r4.manifest); m.gcp_sets['set-1'].file.sha256 = gcpSha; m.builds['build-1'].inputs[0].sha256 = gcpSha; fails(check(r4, m), 'E_GCP'); ok('gcp coordinate differing from gazetteer fails'); }
{ const m = clone(repo.manifest); m.gcp_sets['set-1'].points[0].source_kind = 'wikipedia'; fails(check(repo, m), 'E_GCP'); ok('point metadata differing from gazetteer fails'); }
{ const m = clone(repo.manifest); m.features[0].locators = []; fails(check(repo, m), 'E_RING_EMPTY'); ok('empty L3 without a gap fails'); }
{ const m = clone(repo.manifest); m.features[0].locators = []; m.features[0].gaps = [{ ring: 'L3', status: 'not_investigated', reason: 'synthetic gap' }]; assert.equal(check(repo, m).code, 0); ok('empty L3 with a gap passes'); }
{ const m = clone(repo.manifest); delete m.sources['src-b'].license.gcp_coordinates; m.sources['src-b'].license = {}; fails(check(repo, m), 'E_LICENSE', /license must be a non-empty object/); ok('empty licence object fails'); }
{ const m = clone(repo.manifest); delete m.sources['src-a'].license.page_image; fails(check(repo, m), 'E_LICENSE', /licence layer page_image is not recorded by any source/); ok('one licence layer missing while others remain fails'); }
{ const m = clone(repo.manifest); m.sources['src-a'].archive.evidence = [{ path: 'docs/notes.md', anchor: 'not in the file' }]; fails(check(repo, m), 'E_ANCHOR'); ok('evidence anchor not in file fails'); }
{ const m = clone(repo.manifest); m.features[0].unexpected = true; fails(check(repo, m), 'E_KEY_UNKNOWN'); ok('unknown feature key fails'); }

// Acceptance R-3: cases for checks that had no failing test.
{ const m = clone(repo.manifest); m.sources['src-a'].url = { value: null, status: 'not_investigated', reason: '', evidence: m.sources['src-a'].archive.evidence }; fails(check(repo, m), 'E_REASON_MISSING', /\/sources\/src-a\/url\/reason /); ok('fact not_investigated without reason fails'); }
{ const m = clone(repo.manifest); const e = m.sources['src-a'].archive.evidence; m.sources['src-a'].document_date = { value: 'a', status: 'conflict', reason: 'two dates', evidence: e, candidates: [{ value: 'a', evidence: e }, { value: 'b', evidence: e }] }; fails(check(repo, m), 'E_CONFLICT', /conflict must not pick a value/); ok('conflict that picks a value fails'); }
{ const r5 = makeRepo(); const gazSha = r5.write('docs/gaz.json', `${JSON.stringify([{ name_on_map: 'A縣', lat: 34.5, lon: 114.5, source_kind: 'wikipedia', source_url: 'https://www.wikidata.org/wiki/Q1', checked_by_main_session: true }])}\n`);
  const m = clone(r5.manifest); m.gcp_sets['set-1'].gazetteer.sha256 = gazSha; m.gcp_sets['set-1'].points[0].source_kind = 'wikipedia';
  const result = check(r5, m); fails(result, 'E_GCP_NON_WIKIDATA', /control points not from Wikidata: A$/); assert.equal((result.stdout.match(/^ERROR /gm) || []).length, 1, result.stdout); ok('non-Wikidata control point fails on its own'); }
{ const m = clone(repo.manifest); m.features[0].locators[0].page_id = 'X-p02'; fails(check(repo, m), 'E_REF', /locator page X-p02 is not in this feature's pages/); ok('locator on a page outside the feature fails'); }
{ const m = clone(repo.manifest); m.arbitrations['notes-s3'].anchor = '## 9 不存在'; fails(check(repo, m), 'E_ANCHOR', /^ERROR E_ANCHOR \/arbitrations\/notes-s3\/anchor /); ok('arbitration anchor not in its document fails'); }
{ const m = clone(repo.manifest); m.arms['reads/p01_t'].schema.location = ''; fails(check(repo, m), 'E_LOCATION_MISSING', /\/arms\/reads\/p01_t\/schema\/location /); ok('not_in_repo link without location fails'); }
{ const m = clone(repo.manifest); m.arms['reads/p01_t'].prompt.path = '../outside/prompt.md'; fails(check(repo, m), 'E_PATH', /\/arms\/reads\/p01_t\/prompt\/path /); ok('present link with a .. path fails'); }
{ const m = clone(repo.manifest); m.sources['src-a'].archive.evidence = [{ path: 'docs/../docs/notes.md', anchor: 'SYNTHETIC evidence line' }]; fails(check(repo, m), 'E_PATH', /evidence path must be repository-relative/); ok('evidence path with .. fails'); }

// Acceptance R-1: a present Wikidata recheck must agree with the gazetteer, its QID and its own distance and verdict.
const recheckOf = (m) => m.gcp_sets['set-1'].points[0].wikidata_recheck;
{ const m = clone(repo.manifest); recheckOf(m).value.qid = 'Q2'; fails(check(repo, m), 'E_RECHECK', /qid Q2 does not match source_url/); ok('recheck qid differing from source_url fails'); }
{ const m = clone(repo.manifest); recheckOf(m).evidence = [{ url: 'https://www.wikidata.org/wiki/Q9', accessed: '2026-12-28' }]; fails(check(repo, m), 'E_RECHECK', /no evidence url for Q1/); ok('recheck without the item url as evidence fails'); }
{ const m = clone(repo.manifest); recheckOf(m).value.repo_lat = 34.6; fails(check(repo, m), 'E_RECHECK', /repo coordinates \(34\.6, 114\.5\) differ from gazetteer/); ok('recheck repo coordinates differing from gazetteer fail'); }
{ const m = clone(repo.manifest); recheckOf(m).value.diff_m = 900; fails(check(repo, m), 'E_RECHECK', /recomputed distance is 11\.12 m/); ok('recheck diff_m that does not match the coordinates fails'); }
{ const m = clone(repo.manifest); recheckOf(m).value.verdict = 'mismatch'; fails(check(repo, m), 'E_RECHECK', /gives match under the 31 m criterion/); ok('recheck verdict inconsistent with the criterion fails'); }
{ const m = clone(repo.manifest); Object.assign(recheckOf(m).value, { wikidata_lat: 34.5004, diff_m: 44.48 }); fails(check(repo, m), 'E_RECHECK', /gives mismatch under the 31 m criterion/); ok('a 44 m difference labelled match fails'); }
{ const m = clone(repo.manifest); Object.assign(recheckOf(m).value, { wikidata_lat: 34.5004, diff_m: 44.48, verdict: 'mismatch' }); assert.equal(check(repo, m).code, 0, 'an honest mismatch is recorded, not rejected'); ok('a recorded mismatch with the right verdict passes'); }
{ const m = clone(repo.manifest); delete recheckOf(m).value.lastrevid; fails(check(repo, m), 'E_KEY_MISSING', /wikidata_recheck\/value\/lastrevid/); ok('recheck value missing a key fails'); }

// Acceptance R-2: each locator must be written, with the same numbers, in the cited claim's locator text.
{ const m = clone(repo.manifest); m.features[0].locators[0].x = 510; fails(check(repo, m), 'E_LOCATOR_TEXT', /claim c-1 locator text has no p01 \(510,20\)/); ok('locator x not in the claim text fails'); }
{ const m = clone(repo.manifest); m.features[0].pages.push('X-p02'); m.features[0].locators[0].page_id = 'X-p02'; fails(check(repo, m), 'E_LOCATOR_TEXT', /has no p02 \(10,20\)/); ok('locator page not in the claim text fails'); }
{ const m = clone(repo.manifest); m.features[0].locators[0].from = 'c-2'; fails(check(repo, m), 'E_LOCATOR_TEXT', /claim c-2 locator text has no p01/); ok('locator citing a claim without that position fails'); }
{ const m = clone(repo.manifest); m.features[1].locators[0].y = 40.0001; fails(check(repo, m), 'E_LOCATOR_TEXT'); ok('locator y off by 1e-4 px fails'); }

// R-1 / R-2 on the real v3 manifest: the acceptance probes' edits must now fail.
{
  const realValue = JSON.parse(fs.readFileSync(realManifest, 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p111-')); tempDirs.push(tmp);
  const runReal = (m) => { const file = path.join(tmp, `m-${crypto.randomUUID()}.json`); fs.writeFileSync(file, JSON.stringify(m)); return run(['--provenance', file, '--data', realData]); };
  const point = (m) => m.gcp_sets['bmap-r2-dedup'].points.find((item) => item.wikidata_recheck.status === 'present');
  { const m = clone(realValue); point(m).wikidata_recheck.value.diff_m = 900; fails(runReal(m), 'E_RECHECK', /recomputed distance/); }
  { const m = clone(realValue); point(m).wikidata_recheck.value.repo_lat += 0.001; fails(runReal(m), 'E_RECHECK', /differ from gazetteer/); }
  { const m = clone(realValue); point(m).wikidata_recheck.value.qid = 'Q1'; fails(runReal(m), 'E_RECHECK', /does not match source_url/); }
  { const m = clone(realValue); m.features[0].locators[0].x += 500; fails(runReal(m), 'E_LOCATOR_TEXT'); }
  ok('real v3 manifest: recheck diff, repo coordinate, qid and locator edits all fail');
}

// 6. CLI: unknown or missing arguments exit non-zero; identical input gives identical bytes.
const cli = (args) => childProcess.spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
for (const args of [[], ['--provenance', realManifest], ['--data', realData], ['--provenance', realManifest, '--data', realData, '--bogus'], ['--provenance', realManifest, '--data', realData, 'extra'], ['--provenance', realManifest, '--provenance', realManifest, '--data', realData], ['--provenance', '--data', realData]]) {
  const r = cli(args);
  assert.equal(r.status, 2, `${args.join(' ')} -> ${r.status}`);
  assert.equal(r.stdout, '');
}
assert.equal(cli(['--provenance', path.join(os.tmpdir(), 'absent-provenance.json'), '--data', realData]).status, 2);
ok('unknown, duplicate, missing arguments and unreadable input exit 2');
const once = cli(['--provenance', 'data/sam/huanghe1938/provenance_v3.json', '--data', 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson']);
const twice = cli(['--provenance', 'data/sam/huanghe1938/provenance_v3.json', '--data', 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson']);
assert.equal(once.status, 0, once.stdout);
assert.equal(once.stdout, twice.stdout);
assert.match(once.stdout, /^check_provenance: provenance data\/sam\/huanghe1938\/provenance_v3\.json sha256=[0-9a-f]{64} features=15 /);
ok('two runs give identical output and the run reports what it read');

// 7. --require-complete fails on not_investigated / conflict and passes on present / not_in_repo only.
const strictReal = run(['--provenance', realManifest, '--data', realData, '--require-complete']);
assert.equal(strictReal.code, 1);
assert.match(strictReal.stdout, /^ERROR E_INCOMPLETE \/sources\/src-jacar-d5-1939\/document_date --require-complete: status conflict$/m);
assert.match(strictReal.stdout, /^ERROR E_INCOMPLETE \/sources\/src-jacar-d5-1939\/archive_ref --require-complete: status not_investigated$/m);
const strictSyn = check(repo, repo.manifest, ['--require-complete']);
assert.equal(strictSyn.code, 0, strictSyn.stdout);
assert.match(strictSyn.stdout, /not_in_repo=[1-9]/, 'synthetic manifest must actually contain not_in_repo entries');
ok('--require-complete fails on the real v3 manifest and passes on a present/not_in_repo-only manifest');

process.stdout.write(`check_provenance.test.js: ${passed} cases passed\n`);
