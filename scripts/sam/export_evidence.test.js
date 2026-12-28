'use strict';

// P1-12 required tests for scripts/sam/export_evidence.js (task §7). Every case must be able to fail.
// The exporter reads git, so every CLI case runs in a temporary clone of this repository with the working copies of the
// code files laid over it and committed; the real work tree is never written to.
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('../../js/sam/research_layer_core.js');
const { NOTICE } = require('./export_evidence.js');

const root = path.resolve(__dirname, '..', '..');
const OVERLAY = ['scripts/sam/export_evidence.js', 'scripts/sam/check_provenance.js', 'scripts/sam/research_contract.js', 'js/sam/research_layer_core.js', 'js/sam/legacy_fingerprint.js'];
const D = 'data/sam/huanghe1938';
const REAL = ['--data', `${D}/huanghe1938_bmap_v3.geojson`, '--sources', `${D}/fronts_sources.json`, '--legacy-inventory', 'docs/sam/audit/hydro_inventory.json', '--provenance', `${D}/provenance_v3.json`];
const DEMO_DIR = 'scripts/sam/fixtures/research_demo';
const FILES = ['features.geojson', 'sources.json', 'provenance.json', 'manifest.json'];
const GIT_ID = ['-c', 'user.name=p112-test', '-c', 'user.email=p112-test@example.invalid', '-c', 'commit.gpgsign=false'];
const sha = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
let passed = 0;
const ok = (label) => { passed += 1; process.stdout.write(`ok ${passed} ${label}\n`); };

const tempDirs = [];
process.on('exit', () => { for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true }); });
const tempDir = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); tempDirs.push(dir); return dir; };

function git(dir, args) {
  const result = childProcess.spawnSync('git', [...GIT_ID, ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}
function commitAll(dir, message) {
  git(dir, ['add', '-A']);
  if (git(dir, ['status', '--porcelain']).trim() !== '') git(dir, ['commit', '-q', '-m', message]);
}
function makeClone() {
  const dir = path.join(tempDir('p112-repo-'), 'repo');
  const result = childProcess.spawnSync('git', ['clone', '--quiet', '--local', root, dir], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  for (const relative of OVERLAY) fs.copyFileSync(path.join(root, relative), path.join(dir, relative));
  commitAll(dir, 'overlay working code');
  return dir;
}
const outBase = tempDir('p112-out-');
let outCount = 0;
function exportIn(dir, args, { out } = {}) {
  const target = out || path.join(outBase, `out-${outCount += 1}`);
  const result = childProcess.spawnSync(process.execPath, [path.join(dir, 'scripts/sam/export_evidence.js'), ...args, '--out', target], { cwd: dir, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, out: target, json: (name) => readJson(path.join(target, name)) };
}
const exported = (run) => { assert.equal(run.code, 0, run.stdout + run.stderr); assert.match(run.stdout, /\nEXPORT OK /); return run; };
const refused = (run, pattern, code = 1) => {
  assert.equal(run.code, code, run.stdout + run.stderr);
  assert.match(run.stderr, pattern, run.stderr);
  if (code === 1) assert.match(run.stderr, /EXPORT REFUSED\n$/);
  assert.equal(fs.existsSync(run.out) && fs.readdirSync(run.out).length > 0, false, 'a refused export must write nothing');
};

// Minimal sam-provenance/0.1 manifest for a synthetic dataset: L1 from the claims, L2–L6 declared as gaps.
function writeProvenance(dir, dataRel, provRel, licence = {}) {
  const recordRel = 'docs/syn/record.md';
  fs.mkdirSync(path.join(dir, 'docs/syn'), { recursive: true });
  fs.writeFileSync(path.join(dir, recordRel), '# synthetic provenance record\nSYNTHETIC record line\n');
  const recordSha = sha(fs.readFileSync(path.join(dir, recordRel)));
  const dataBuffer = fs.readFileSync(path.join(dir, dataRel));
  const data = JSON.parse(dataBuffer.toString('utf8'));
  const ev = [{ path: recordRel, anchor: 'SYNTHETIC record line' }];
  const fact = (value) => ({ value, status: 'present', reason: null, evidence: ev });
  const layers = { catalog: 'cite only', page_image: 'ask the holder', derived_geometry: 'unknown', gcp_coordinates: 'CC0', ...licence };
  const sourceIds = [...new Set(data.features.flatMap((feature) => feature.properties.claims.map((claim) => claim.source_id)))];
  const sources = {};
  sourceIds.forEach((id, index) => {
    const license = {};
    if (index === 0) for (const [layer, value] of Object.entries(layers)) {
      license[layer] = value && typeof value === 'object' ? { evidence: ev, export_label: `label ${layer}`, ...value } : { ...fact(value), export_label: `label ${layer}` };
    }
    sources[id] = { record: { path: recordRel, sha256: recordSha, status: 'present' }, title: `synthetic ${id}`, archive: fact('SYN'), archive_ref: fact('SYN-1'), document_date: fact('1938-01-01'), url: fact('https://example.org/'), license };
  });
  const gaps = ['L2', 'L3', 'L4', 'L5', 'L6'].map((ring) => ({ ring, status: 'not_investigated', reason: 'synthetic fixture' }));
  const manifest = {
    provenance_schema: 'sam-provenance/0.1',
    dataset: { path: dataRel, sha256: sha(dataBuffer), dataset_id: data.meta.dataset_id, dataset_revision: data.meta.dataset_revision },
    sources, pages: {}, arms: {}, arbitrations: {}, gcp_sets: {}, builds: {},
    features: data.features.map((feature) => ({ feature_id: feature.id, claim_ids: feature.properties.claims.map((claim) => claim.claim_id), pages: [], locators: [], arms: [], arbitrations: [], gcp_set: null, build: null, gaps })),
  };
  fs.writeFileSync(path.join(dir, provRel), `${JSON.stringify(manifest, null, 1)}\n`);
}
function writeDataset(dir, relative, mutate) {
  const data = readJson(path.join(dir, DEMO_DIR, 'demo_v04.geojson'));
  const sources = readJson(path.join(dir, DEMO_DIR, 'demo_sources.json'));
  if (mutate) mutate(data, sources);
  fs.mkdirSync(path.dirname(path.join(dir, relative)), { recursive: true });
  fs.writeFileSync(path.join(dir, relative), `${JSON.stringify(data, null, 1)}\n`);
  const sourcesRel = relative.replace(/\.geojson$/, '_sources.json');
  fs.writeFileSync(path.join(dir, sourcesRel), `${JSON.stringify(sources, null, 1)}\n`);
  return { dataRel: relative, sourcesRel };
}
const synArgs = ({ dataRel, sourcesRel }, provRel) => ['--data', dataRel, '--sources', sourcesRel, '--legacy-inventory', 'docs/sam/audit/hydro_inventory.json', '--provenance', provRel];

const repo = makeClone();
const realData = readJson(path.join(root, D, 'huanghe1938_bmap_v3.geojson'));
const realSources = readJson(path.join(root, D, 'fronts_sources.json'));

// 1. Same as the screen: exported ids equal computeVisible for every state in the grid; 1937 and 1939 are empty.
const DATES = [null, '1938-06-09', '1938-06-10', '1938-06-13', '1938-06-14', '1938-06-25', '1938-06-26', '1938-06-28', '1938-07-08', '1938-07-09'];
let nonEmpty = 0;
for (const year of [1937, 1938, 1939]) {
  for (const date of DATES) {
    const run = exported(exportIn(repo, [...REAL, '--year', String(year), ...(date ? ['--date', date] : [])]));
    const expected = core.computeVisible(realData, year, date).map((feature) => feature.id);
    assert.deepEqual(run.json('manifest.json').features.map((entry) => entry.id), expected, `${year} ${date} manifest`);
    assert.deepEqual(run.json('features.geojson').features.map((feature) => feature.id), expected, `${year} ${date} features.geojson`);
    if (year !== 1938) assert.equal(expected.length, 0, `${year} must be empty`);
    if (expected.length) nonEmpty += 1;
  }
}
assert.ok(nonEmpty >= 8, `grid should exercise non-empty states, got ${nonEmpty}`);
ok(`exported ids equal computeVisible for 30 year/date states (${nonEmpty} non-empty; 1937, 1939 empty)`);

// 2. display_state comes from observedStateOn: demo_v04 on 06-26 has two possible features; without a date all unfiltered.
const demo = { dataRel: `${DEMO_DIR}/demo_v04.geojson`, sourcesRel: `${DEMO_DIR}/demo_sources.json` };
writeProvenance(repo, demo.dataRel, 'docs/syn/demo_v04_provenance.json');
commitAll(repo, 'synthetic provenance for demo_v04');
const states = exported(exportIn(repo, [...synArgs(demo, 'docs/syn/demo_v04_provenance.json'), '--year', '1938', '--date', '1938-06-26'])).json('manifest.json').features;
assert.deepEqual(Object.fromEntries(states.map((entry) => [entry.id, entry.display_state])), { 'demo-v04-1': 'observed', 'demo-v04-2': 'observed', 'demo-v04-3': 'possible', 'demo-v04-4': 'observed', 'demo-v04-5': 'possible' });
const undated = exported(exportIn(repo, [...synArgs(demo, 'docs/syn/demo_v04_provenance.json'), '--year', '1938'])).json('manifest.json').features;
assert.equal(undated.length, 5);
assert.ok(undated.every((entry) => entry.display_state === 'unfiltered'));
ok('display_state: some_day_within and unspecified possible on 06-26, the rest observed; no date gives unfiltered');

// 3. The exported features.geojson validates against the original sources file and is the data copied as read.
const state0614 = exported(exportIn(repo, [...REAL, '--year', '1938', '--date', '1938-06-14']));
for (const sourcesFile of [path.join(repo, D, 'fronts_sources.json'), path.join(state0614.out, 'sources.json')]) {
  const check = childProcess.spawnSync(process.execPath, [path.join(repo, 'scripts/sam/validate_research.js'), '--data', path.join(state0614.out, 'features.geojson'), '--sources', sourcesFile, '--legacy-inventory', path.join(repo, 'docs/sam/audit/hydro_inventory.json')], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);
  assert.doesNotMatch(check.stdout, /^ERROR /m);
}
const copied = state0614.json('features.geojson');
assert.deepEqual(copied.meta, realData.meta);
assert.deepEqual(Object.keys(copied), Object.keys(realData));
for (const feature of copied.features) assert.deepEqual(feature, realData.features.find((item) => item.id === feature.id), `${feature.id} copied field by field`);
const entry = state0614.json('manifest.json').features.find((item) => item.id === 'hh1938-v3-front-0612');
const original = realData.features.find((item) => item.id === 'hh1938-v3-front-0612').properties;
for (const key of ['valid', 'observed', 'dating_uncertainty', 'spatial_error', 'evidence_mode', 'review_state', 'license_status', 'segment_id', 'interpretation_id', 'feature_type']) assert.deepEqual(entry[key], original[key], key);
assert.equal(entry.observed_effective_span, 'single_day');
ok('features.geojson validates with the original and the exported sources file (0 errors) and equals the data per feature; manifest time fields equal the data');

// 4. sources.json is exactly the set of cited sources, verbatim.
const cited = new Set(copied.features.flatMap((feature) => feature.properties.claims.map((claim) => claim.source_id)));
assert.deepEqual(state0614.json('sources.json'), realSources.filter((source) => cited.has(source.source_id)));
assert.ok(cited.size >= 2 && cited.size < realSources.length, `cited ${[...cited]}`);
assert.deepEqual(state0614.json('manifest.json').sources_file.cited_source_ids, [...cited].sort((a, b) => realSources.findIndex((s) => s.source_id === a) - realSources.findIndex((s) => s.source_id === b)));
ok(`sources.json holds exactly the ${cited.size} cited sources of ${realSources.length}`);

// 5. Fail-closed inputs and arguments.
const broken = writeDataset(repo, 'data/syn/broken.geojson', (data) => { data.features[0].properties.evidence_mode = 'guessed'; });
writeProvenance(repo, broken.dataRel, 'docs/syn/broken_provenance.json');
const shaOff = writeDataset(repo, 'data/syn/shaoff.geojson');
writeProvenance(repo, shaOff.dataRel, 'docs/syn/shaoff_provenance.json');
const prov = readJson(path.join(repo, 'docs/syn/shaoff_provenance.json'));
prov.dataset.sha256 = '0'.repeat(64);
fs.writeFileSync(path.join(repo, 'docs/syn/shaoff_provenance.json'), `${JSON.stringify(prov, null, 1)}\n`);
commitAll(repo, 'broken fixtures');
refused(exportIn(repo, [...synArgs(broken, 'docs/syn/broken_provenance.json'), '--year', '1938']), /validation error.*\nERROR E_ENUM /s);
refused(exportIn(repo, [...synArgs(shaOff, 'docs/syn/shaoff_provenance.json'), '--year', '1938']), /provenance check failed.*\nERROR E_DATASET_SHA /s);
const existing = path.join(outBase, 'already-there');
fs.mkdirSync(existing);
refused(exportIn(repo, [...REAL, '--year', '1938'], { out: existing }), /already exists/);
assert.deepEqual(fs.readdirSync(existing), []);
const usageCases = [
  [[...REAL, '--year', '1938', '--colour', 'red'], /unknown argument/],
  [[...REAL.slice(2), '--year', '1938'], /missing --data/],
  [[...REAL, '--year', '1938', '--year', '1939'], /duplicate argument --year/],
  [[...REAL], /missing --year/],
  [[...REAL, '--year', '1938.5'], /--year must be an integer/],
  [[...REAL, '--year', '1938', '--date', '1938-02-30'], /--date research_date must be a real/],
  [[...REAL, '--year'], /--year needs a value/],
];
for (const [args, pattern] of usageCases) refused(exportIn(repo, args), pattern, 2);
const outside = path.join(tempDir('p112-outside-'), 'data.geojson');
fs.copyFileSync(path.join(repo, D, 'huanghe1938_bmap_v3.geojson'), outside);
refused(exportIn(repo, ['--data', outside, ...REAL.slice(2), '--year', '1938']), /outside the repository/);
ok(`refuses invalid dataset, provenance sha256 mismatch, existing --out, input outside the repository; ${usageCases.length} argument errors exit 2`);

// 6. Dirty work tree: refused without --allow-dirty; recorded with it. Untracked inputs count as dirty. No git: refused.
fs.appendFileSync(path.join(repo, 'README.md'), '\nlocal edit\n');
refused(exportIn(repo, [...REAL, '--year', '1938']), /work tree is dirty \(1 file\(s\)\).*\nDIRTY  M README\.md/s);
const dirty = exported(exportIn(repo, [...REAL, '--year', '1938', '--allow-dirty'])).json('manifest.json');
assert.equal(dirty.code.dirty, true);
assert.deepEqual(dirty.code.dirty_files, [' M README.md']);
git(repo, ['checkout', '--', 'README.md']);
const loose = writeDataset(repo, 'data/syn/untracked.geojson');
writeProvenance(repo, loose.dataRel, 'docs/syn/untracked_provenance.json');
refused(exportIn(repo, [...synArgs(loose, 'docs/syn/untracked_provenance.json'), '--year', '1938']), /DIRTY \?\? data\/syn\/untracked\.geojson/);
const looseManifest = exported(exportIn(repo, [...synArgs(loose, 'docs/syn/untracked_provenance.json'), '--year', '1938', '--allow-dirty'])).json('manifest.json');
assert.deepEqual(looseManifest.code.dirty_files, ['?? data/syn/untracked.geojson', '?? data/syn/untracked_sources.json', '?? docs/syn/untracked_provenance.json']);
commitAll(repo, 'track loose fixtures');
const clean = exported(exportIn(repo, [...REAL, '--year', '1938', '--allow-dirty'])).json('manifest.json');
assert.equal(clean.code.dirty, false);
assert.deepEqual(clean.code.dirty_files, []);
assert.equal(clean.code.git_head, git(repo, ['rev-parse', 'HEAD']).trim());
const noGit = tempDir('p112-nogit-');
for (const relative of [...OVERLAY, `${D}/huanghe1938_bmap_v3.geojson`, `${D}/fronts_sources.json`, `${D}/provenance_v3.json`, 'docs/sam/audit/hydro_inventory.json']) {
  fs.mkdirSync(path.dirname(path.join(noGit, relative)), { recursive: true });
  fs.copyFileSync(path.join(repo, relative), path.join(noGit, relative));
}
refused(exportIn(noGit, [...REAL, '--year', '1938']), /not inside a git work tree/);
ok('dirty tree refused, --allow-dirty records dirty: true and the files (tracked edit and untracked inputs); clean run records HEAD; no git refused');

// 7. Two interpretations: refused without --interpretation; only the chosen one with it; an unknown id refused.
const two = writeDataset(repo, 'data/syn/two.geojson', (data) => { data.features[1].properties.interpretation_id = 'demo-v04-alt'; data.features[3].properties.interpretation_id = 'demo-v04-alt'; });
writeProvenance(repo, two.dataRel, 'docs/syn/two_provenance.json');
commitAll(repo, 'two interpretations');
refused(exportIn(repo, [...synArgs(two, 'docs/syn/two_provenance.json'), '--year', '1938']), /2 interpretation_id values \(demo-v04, demo-v04-alt\)/);
const alt = exported(exportIn(repo, [...synArgs(two, 'docs/syn/two_provenance.json'), '--year', '1938', '--interpretation', 'demo-v04-alt'])).json('manifest.json');
assert.deepEqual(alt.features.map((item) => item.id), ['demo-v04-2', 'demo-v04-4']);
assert.deepEqual(alt.state, { year: 1938, date: null, interpretation_id: 'demo-v04-alt', interpretation_source: 'argument' });
refused(exportIn(repo, [...synArgs(two, 'docs/syn/two_provenance.json'), '--year', '1938', '--interpretation', 'demo-v04-typo']), /not an interpretation_id in the dataset/);
ok('two interpretation_id values: refused without --interpretation, exports only the chosen one, unknown id refused');

// 8. redistribution: cleared only when every layer, the dataset and the cited sources are cleared.
const releaseMutate = (data, sources) => {
  data.meta.stage = 'release'; data.meta.synthetic = false; data.meta.dataset_id = 'syn-release';
  sources[0].synthetic = false; sources[0].license_status = 'cleared';
  for (const feature of data.features) { const p = feature.properties; p.review_state = 'accepted'; p.license_status = 'cleared'; for (const claim of p.claims) claim.supports = ['dating', 'geometry', 'existence']; }
};
const allClear = writeDataset(repo, 'data/syn/release.geojson', releaseMutate);
writeProvenance(repo, allClear.dataRel, 'docs/syn/release_provenance.json', { catalog: 'cleared', page_image: 'cleared', derived_geometry: 'public_domain', gcp_coordinates: 'CC0' });
writeProvenance(repo, allClear.dataRel, 'docs/syn/release_unknown_provenance.json', { catalog: 'cleared', page_image: { value: null, status: 'not_investigated', reason: 'not asked yet' }, derived_geometry: 'public_domain', gcp_coordinates: 'CC0' });
writeProvenance(repo, allClear.dataRel, 'docs/syn/release_freetext_provenance.json', { catalog: 'cleared', page_image: 'cleared', derived_geometry: 'cleared for research use', gcp_coordinates: 'CC0' });
commitAll(repo, 'release fixtures');
const cleared = exported(exportIn(repo, [...synArgs(allClear, 'docs/syn/release_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.equal(cleared.redistribution, 'cleared');
assert.equal(cleared.notice, null);
assert.deepEqual(cleared.redistribution_reasons, []);
const unknownLayer = exported(exportIn(repo, [...synArgs(allClear, 'docs/syn/release_unknown_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.equal(unknownLayer.redistribution, 'not_cleared');
assert.equal(unknownLayer.notice, NOTICE);
assert.equal(unknownLayer.notice, '研究草稿，许可未清，不得转载或公开');
assert.deepEqual(unknownLayer.redistribution_reasons, ['licence layer page_image is not cleared (status not_investigated)']);
const freeText = exported(exportIn(repo, [...synArgs(allClear, 'docs/syn/release_freetext_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.equal(freeText.license.derived_geometry.state, 'not_cleared');
assert.equal(freeText.redistribution, 'not_cleared');
const draftDemo = exported(exportIn(repo, [...synArgs(demo, 'docs/syn/demo_v04_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.ok(draftDemo.redistribution_reasons.includes('dataset stage is draft') && draftDemo.redistribution_reasons.includes('dataset is synthetic'));
ok('redistribution cleared with notice null only when all cleared; a not_investigated layer, free-text licence, draft or synthetic give not_cleared with the fixed notice');

// 9. Same input twice: every file byte for byte the same.
const first = exported(exportIn(repo, [...REAL, '--year', '1938', '--date', '1938-06-26']));
const second = exported(exportIn(repo, [...REAL, '--year', '1938', '--date', '1938-06-26']));
for (const name of FILES) assert.ok(fs.readFileSync(path.join(first.out, name)).equals(fs.readFileSync(path.join(second.out, name))), name);
assert.deepEqual(fs.readdirSync(first.out).sort(), [...FILES].sort());
assert.ok(fs.readFileSync(path.join(first.out, 'provenance.json')).equals(fs.readFileSync(path.join(repo, D, 'provenance_v3.json'))));
ok('two exports of the same state are byte-identical (4 files); provenance.json is the manifest byte for byte');

// 10. Unverified provenance stays unverified: real archive_ref and document_date keep their status, never present.
const real = first.json('manifest.json');
const facts = real.provenance.source_facts['src-jacar-d5-1939'];
assert.equal(facts.archive_ref.status, 'not_investigated');
assert.equal(facts.document_date.status, 'conflict');
assert.equal(facts.document_date.value, null);
assert.equal(facts.document_date.candidates.length, 2);
for (const pointer of ['/sources/src-jacar-d5-1939/archive_ref', '/sources/src-jacar-d5-1939/document_date']) assert.ok(real.provenance.unverified.some((item) => item.pointer === pointer), pointer);
assert.equal(real.redistribution, 'not_cleared');
assert.equal(real.notice, NOTICE);
assert.ok(real.dataset.validation_warnings.length > 0 && real.dataset.validation_warnings.every((item) => item.code === 'W_LICENSE_UNKNOWN'));
for (const key of ['git_head', 'exporter_sha256', 'contract_sha256', 'layer_core_sha256']) assert.match(real.code[key], /^[0-9a-f]{40}([0-9a-f]{24})?$/, key);
ok('real export keeps archive_ref not_investigated and document_date conflict (two candidates), lists them as unverified, redistribution not_cleared');

// 11. Superseded legacy ids come from computeSuppressed over the exported features only.
const legacy = readJson(path.join(repo, 'docs/sam/audit/hydro_inventory.json')).entries.slice(0, 2).map((item) => item.legacy_id);
const sup = writeDataset(repo, 'data/syn/supersedes.geojson', (data) => { data.features[0].properties.supersedes = [legacy[1], legacy[0]]; });
writeProvenance(repo, sup.dataRel, 'docs/syn/supersedes_provenance.json');
commitAll(repo, 'supersedes fixture');
const supShown = exported(exportIn(repo, [...synArgs(sup, 'docs/syn/supersedes_provenance.json'), '--year', '1938', '--date', '1938-06-24'])).json('manifest.json');
assert.deepEqual(supShown.superseded_legacy_ids, [...legacy].sort());
const supHidden = exported(exportIn(repo, [...synArgs(sup, 'docs/syn/supersedes_provenance.json'), '--year', '1938', '--date', '1938-06-20'])).json('manifest.json');
assert.equal(supHidden.features.length, 0);
assert.deepEqual(supHidden.superseded_legacy_ids, []);
ok('superseded_legacy_ids: listed (sorted) when the superseding feature is exported, empty when it is not visible');

// 12 (acceptance R-1). The manifest ties itself to the inputs: four sha256 equal the files read, dataset identity equals meta.
function assertTies(run, dir, args) {
  const manifest = run.json('manifest.json');
  const arg = (name) => args[args.indexOf(name) + 1];
  const fileSha = (relative) => sha(fs.readFileSync(path.join(dir, relative)));
  assert.equal(manifest.dataset.path, arg('--data'));
  assert.equal(manifest.dataset.sha256, fileSha(arg('--data')), 'dataset sha256');
  assert.equal(manifest.sources_file.path, arg('--sources'));
  assert.equal(manifest.sources_file.sha256, fileSha(arg('--sources')), 'sources sha256');
  assert.equal(manifest.legacy_inventory.path, arg('--legacy-inventory'));
  assert.equal(manifest.legacy_inventory.sha256, fileSha(arg('--legacy-inventory')), 'legacy inventory sha256');
  assert.equal(manifest.provenance.path, arg('--provenance'));
  assert.equal(manifest.provenance.sha256, fileSha(arg('--provenance')), 'provenance sha256');
  const meta = readJson(path.join(dir, arg('--data'))).meta;
  for (const key of ['dataset_id', 'dataset_revision', 'schema_version', 'stage', 'synthetic']) assert.deepEqual(manifest.dataset[key], meta[key], `dataset.${key}`);
}
assertTies(state0614, repo, REAL);
const demoArgs = synArgs(demo, 'docs/syn/demo_v04_provenance.json');
assertTies(exported(exportIn(repo, [...demoArgs, '--year', '1938'])), repo, demoArgs);
const releaseArgs = synArgs(allClear, 'docs/syn/release_provenance.json');
assertTies(exported(exportIn(repo, [...releaseArgs, '--year', '1938'])), repo, releaseArgs);
ok('manifest sha256 of dataset, sources, legacy inventory and provenance equal the files; dataset id, revision, schema version, stage, synthetic equal meta (real, demo, release)');

// 13 (acceptance R-1). Each redistribution reason is written: an uncleared cited source, an uncleared feature licence.
const allLayers = { catalog: 'cleared', page_image: 'cleared', derived_geometry: 'cleared', gcp_coordinates: 'CC0' };
const sourceOpen = writeDataset(repo, 'data/syn/source_open.geojson', (data, sources) => {
  releaseMutate(data, sources); data.meta.stage = 'draft'; data.meta.dataset_id = 'syn-source-open'; sources[0].license_status = 'unknown';
});
writeProvenance(repo, sourceOpen.dataRel, 'docs/syn/source_open_provenance.json', allLayers);
const featureOpen = writeDataset(repo, 'data/syn/feature_open.geojson', (data, sources) => {
  releaseMutate(data, sources); data.meta.stage = 'draft'; data.meta.dataset_id = 'syn-feature-open'; data.features[2].properties.license_status = 'restricted';
});
writeProvenance(repo, featureOpen.dataRel, 'docs/syn/feature_open_provenance.json', allLayers);
commitAll(repo, 'redistribution reason fixtures');
const sourceReasons = exported(exportIn(repo, [...synArgs(sourceOpen, 'docs/syn/source_open_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.equal(sourceReasons.redistribution, 'not_cleared');
assert.ok(sourceReasons.redistribution_reasons.includes('cited source not cleared or synthetic: source-synthetic-demo'), sourceReasons.redistribution_reasons.join(' | '));
const featureReasons = exported(exportIn(repo, [...synArgs(featureOpen, 'docs/syn/feature_open_provenance.json'), '--year', '1938'])).json('manifest.json');
assert.equal(featureReasons.redistribution, 'not_cleared');
assert.ok(featureReasons.redistribution_reasons.includes('license_status is not cleared for 1 exported feature(s): demo-v04-3'), featureReasons.redistribution_reasons.join(' | '));
ok('redistribution_reasons names an uncleared cited source and an uncleared feature licence');

// 14. The provenance manifest must resolve to this repository's root, not a sub-directory that happens to end the path.
const rooted = writeDataset(repo, 'data/syn/rooted.geojson');
writeProvenance(repo, rooted.dataRel, 'docs/syn/rooted_provenance.json');
const shortProv = readJson(path.join(repo, 'docs/syn/rooted_provenance.json'));
shortProv.dataset.path = 'syn/rooted.geojson';
for (const source of Object.values(shortProv.sources)) {
  source.record = { path: null, sha256: null, status: 'not_in_repo', location: 'synthetic elsewhere', reason: 'synthetic: no repository link' };
  for (const fact of [source.archive, source.archive_ref, source.document_date, source.url, ...Object.values(source.license)]) fact.evidence = [{ url: 'https://example.org/evidence', accessed: '2026-12-28' }];
}
fs.writeFileSync(path.join(repo, 'docs/syn/rooted_provenance.json'), `${JSON.stringify(shortProv, null, 1)}\n`);
commitAll(repo, 'provenance with a shortened dataset path');
refused(exportIn(repo, [...synArgs(rooted, 'docs/syn/rooted_provenance.json'), '--year', '1938']), /resolves the repository root to .*\/data, not /);
ok('a provenance manifest whose dataset.path resolves to a sub-directory root is refused');

process.stdout.write(`export_evidence.test.js: ${passed} cases passed\n`);
