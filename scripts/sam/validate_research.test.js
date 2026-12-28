'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const contract = require('./research_contract.js');
const { validateDataset } = contract;

const root = path.resolve(__dirname, '..', '..');
const fixtures = path.join(__dirname, 'fixtures', 'contract');
const cli = path.join(__dirname, 'validate_research.js');
const data = path.join(fixtures, 'valid_draft.geojson');
const sources = path.join(fixtures, 'sources.json');
const legacy = path.join(fixtures, 'legacy_inventory_min.json');
const realLegacy = path.join(root, 'docs', 'sam', 'audit', 'hydro_inventory.json');

function run(args) {
  return childProcess.spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' });
}
function standardArgs(dataset, inventory = legacy) {
  return ['--data', dataset, '--sources', sources, '--legacy-inventory', inventory];
}
function codes(stdout) {
  return new Set([...stdout.matchAll(/^ERROR (E_[A-Z_]+) /gm)].map((match) => match[1]));
}
function resultCodes(dataset, sourceList = JSON.parse(fs.readFileSync(sources, 'utf8'))) {
  return new Set(validateDataset({ dataset, sources: sourceList, legacyInventory: memoryLegacy }).errors.map((error) => error.code));
}
function v02Dataset() {
  const dataset = JSON.parse(fs.readFileSync(data, 'utf8'));
  dataset.meta.schema_version = '0.2.0';
  for (const feature of dataset.features) {
    feature.properties.observed = null;
    feature.properties.derivation = feature.geometry === null ? null : { method: 'place_anchor', gcp_set_id: null, note: null };
  }
  return dataset;
}

const valid = run(standardArgs(data));
assert.equal(valid.status, 0, valid.stderr || valid.stdout);
assert.equal(codes(valid.stdout).size, 0, valid.stdout);
assert.match(valid.stdout, /^READ data=.* features=3 .*source_count=1 .*legacy_count=3 stage=draft synthetic=true$/m);

for (const name of fs.readdirSync(fixtures).filter((name) => /^invalid_e_[a-z_]+\.geojson$/.test(name)).sort()) {
  const expected = name.slice('invalid_'.length, -'.geojson'.length).toUpperCase();
  const result = run(standardArgs(path.join(fixtures, name)));
  assert.equal(result.status, 1, `${name}: ${result.stderr || result.stdout}`);
  assert.deepEqual(codes(result.stdout), new Set([expected]), `${name}: ${result.stdout}`);
}

const realInventory = run(standardArgs(data, realLegacy));
assert.equal(realInventory.status, 0, realInventory.stderr || realInventory.stdout);

assert.equal(run([]).status, 2, 'missing arguments must exit 2');
assert.equal(run([...standardArgs(data), '--unexpected']).status, 2, 'unknown argument must exit 2');
const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'jsm-p0a2-'));
const malformedLegacy = path.join(tempDirectory, 'legacy.json');
fs.writeFileSync(malformedLegacy, JSON.stringify({ meta: {}, entries: [{}] }));
assert.equal(run(standardArgs(data, malformedLegacy)).status, 2, 'invalid legacy inventory must exit 2');
fs.rmSync(tempDirectory, { recursive: true, force: true });

const repeatOne = run(standardArgs(data));
const repeatTwo = run(standardArgs(data));
assert.equal(repeatOne.stdout, repeatTwo.stdout, 'stdout must be byte-for-byte deterministic');

const memoryDataset = JSON.parse(fs.readFileSync(data, 'utf8'));
const memorySources = JSON.parse(fs.readFileSync(sources, 'utf8'));
const memoryLegacy = JSON.parse(fs.readFileSync(legacy, 'utf8'));
const nodeValid = validateDataset({ dataset: memoryDataset, sources: memorySources, legacyInventory: memoryLegacy });
assert.throws(() => validateDataset({ dataset: memoryDataset, sources: memorySources, legacyInventory: { bad: true } }), TypeError, 'direct API must reject malformed legacy inventory');
memoryDataset.features[0].geometry.coordinates[0] = [200, 35];
const direct = validateDataset({ dataset: memoryDataset, sources: memorySources, legacyInventory: memoryLegacy });
assert.deepEqual(new Set(direct.errors.map((error) => error.code)), new Set(['E_COORD']));

const v01Observed = JSON.parse(fs.readFileSync(data, 'utf8'));
v01Observed.features[0].properties.observed = null;
assert.deepEqual(resultCodes(v01Observed), new Set(['E_UNKNOWN_KEY']), 'v0.1 observed must stay an unknown key');
const v01Point = JSON.parse(fs.readFileSync(data, 'utf8'));
v01Point.features[0].geometry = { type: 'Point', coordinates: [114, 35] };
assert.deepEqual(resultCodes(v01Point), new Set(['E_GEOM_TYPE']), 'v0.1 Point must stay unsupported');
const v01Front = JSON.parse(fs.readFileSync(data, 'utf8'));
v01Front.features[0].properties.feature_type = 'flood_front';
assert.deepEqual(resultCodes(v01Front), new Set(['E_ENUM']), 'v0.1 flood_front must stay outside the enum');

const v02MissingObserved = v02Dataset();
delete v02MissingObserved.features[0].properties.observed;
assert.ok(resultCodes(v02MissingObserved).has('E_REQUIRED'), 'v0.2 observed key is required');
const v02MissingDerivation = v02Dataset();
delete v02MissingDerivation.features[0].properties.derivation;
assert.ok(resultCodes(v02MissingDerivation).has('E_REQUIRED'), 'v0.2 derivation key is required');
const v02FrontNullObserved = v02Dataset();
v02FrontNullObserved.features[0].properties.feature_type = 'flood_front';
assert.ok(resultCodes(v02FrontNullObserved).has('E_OBSERVED'), 'flood_front needs observed');

const observedDataset = v02Dataset();
const observedFeature = observedDataset.features[0];
observedFeature.properties.feature_type = 'flood_front';
observedFeature.properties.valid = { from: 1938, to: 1939, interval: 'half_open', from_status: 'known', to_status: 'known' };
observedFeature.properties.observed = { date_from: '1938-06-13', date_to: '1938-06-14', part_of_day: null, as_written: '13日' };
assert.ok(!resultCodes(observedDataset).has('E_OBSERVED'), 'a one-day observed interval must pass');
for (const [dateFrom, dateTo, from, to] of [
  ['0001-06-13', '0001-06-14', 1, 2],
  ['0099-12-31', '0100-01-01', 99, 100],
  ['0100-01-01', '0100-01-02', 100, 101],
  ['1938-06-13', '1938-06-14', 1938, 1939],
  ['2000-02-29', '2000-03-01', 2000, 2001],
]) {
  const acceptedDate = structuredClone(observedDataset);
  acceptedDate.features[0].properties.valid = { from, to, interval: 'half_open', from_status: 'known', to_status: 'known' };
  acceptedDate.features[0].properties.observed = { date_from: dateFrom, date_to: dateTo, part_of_day: null, as_written: dateFrom };
  assert.ok(!resultCodes(acceptedDate).has('E_OBSERVED'), `${dateFrom} must be accepted as a real Gregorian date`);
}
const invalidCalendar = structuredClone(observedDataset);
invalidCalendar.features[0].properties.observed = { date_from: '1938-02-30', date_to: '1938-03-02', part_of_day: null, as_written: '2月30日' };
assert.ok(resultCodes(invalidCalendar).has('E_OBSERVED'), 'isolated invalid calendar date must fail');
const nonLeapCentury = structuredClone(observedDataset);
nonLeapCentury.features[0].properties.valid = { from: 1900, to: 1901, interval: 'half_open', from_status: 'known', to_status: 'known' };
nonLeapCentury.features[0].properties.observed = { date_from: '1900-02-29', date_to: '1900-03-01', part_of_day: null, as_written: '2月29日' };
assert.ok(resultCodes(nonLeapCentury).has('E_OBSERVED'), '1900-02-29 must fail');
const emptyObservedInterval = structuredClone(observedDataset);
emptyObservedInterval.features[0].properties.observed.date_to = '1938-06-13';
assert.ok(resultCodes(emptyObservedInterval).has('E_OBSERVED'), 'empty observed interval must fail');
const observedOutsideValid = structuredClone(observedDataset);
observedOutsideValid.features[0].properties.valid = { from: 1939, to: 1940, interval: 'half_open', from_status: 'known', to_status: 'known' };
assert.ok(resultCodes(observedOutsideValid).has('E_OBSERVED'), 'observed year outside valid must fail');
const observedCrossesValidEnd = structuredClone(observedDataset);
observedCrossesValidEnd.features[0].properties.observed = { date_from: '1938-12-31', date_to: '1939-01-02', part_of_day: null, as_written: '年末' };
assert.ok(resultCodes(observedCrossesValidEnd).has('E_OBSERVED'), 'observed interval crossing a known valid end must fail');
const openEndKnownStart = structuredClone(observedDataset);
openEndKnownStart.features[0].properties.valid = { from: 1938, to: null, interval: 'half_open', from_status: 'known', to_status: 'open' };
openEndKnownStart.features[0].properties.observed = { date_from: '1937-12-31', date_to: '1938-01-01', part_of_day: null, as_written: '年末' };
assert.ok(resultCodes(openEndKnownStart).has('E_OBSERVED'), 'known valid start must still constrain observed when end is open');
const unknownStartKnownEnd = structuredClone(observedDataset);
unknownStartKnownEnd.features[0].properties.valid = { from: null, to: 1939, interval: 'half_open', from_status: 'unknown', to_status: 'known' };
unknownStartKnownEnd.features[0].properties.observed = { date_from: '1938-12-31', date_to: '1939-01-02', part_of_day: null, as_written: '年末' };
assert.ok(resultCodes(unknownStartKnownEnd).has('E_OBSERVED'), 'known valid end must still constrain observed when start is unknown');

const missingGcp = structuredClone(observedDataset);
missingGcp.features[0].properties.derivation = { method: 'georef_affine', gcp_set_id: null, note: null };
assert.ok(resultCodes(missingGcp).has('E_DERIVATION'), 'georef derivation needs gcp_set_id');
const placeAnchor = structuredClone(observedDataset);
placeAnchor.features[0].properties.derivation = { method: 'place_anchor', gcp_set_id: null, note: null };
assert.ok(!resultCodes(placeAnchor).has('E_DERIVATION'), 'place_anchor permits null gcp_set_id');
const noDerivationDraft = structuredClone(observedDataset);
noDerivationDraft.features[0].properties.derivation = null;
assert.ok(validateDataset({ dataset: noDerivationDraft, sources: memorySources, legacyInventory: memoryLegacy }).warnings.some((warning) => warning.code === 'W_NO_DERIVATION'), 'draft null derivation must warn');
const noDerivationRelease = structuredClone(noDerivationDraft);
noDerivationRelease.meta.stage = 'release';
assert.ok(validateDataset({ dataset: noDerivationRelease, sources: memorySources, legacyInventory: memoryLegacy }).errors.some((error) => error.code === 'E_RELEASE' && error.path === '/features/0/properties/derivation'), 'release null derivation must fail');

const duplicatePoints = structuredClone(observedDataset);
duplicatePoints.features[0].geometry = { type: 'MultiPoint', coordinates: [[114, 35], [114, 35]] };
assert.ok(resultCodes(duplicatePoints).has('E_POINT_DUP'), 'duplicate MultiPoint coordinates must fail');
const outsideRegionPoint = structuredClone(observedDataset);
outsideRegionPoint.features[0].geometry = { type: 'Point', coordinates: [141, 35] };
assert.ok(resultCodes(outsideRegionPoint).has('E_REGION_BBOX'), 'points outside cn bbox must fail');
const nanPoint = structuredClone(observedDataset);
nanPoint.features[0].geometry = { type: 'Point', coordinates: [NaN, 35] };
assert.deepEqual(resultCodes(nanPoint), new Set(['E_COORD']), 'NaN point must report only E_COORD');
const frontPolygon = structuredClone(observedDataset);
frontPolygon.features[0].geometry = { type: 'Polygon', coordinates: [[[114, 35], [115, 35], [115, 36], [114, 35]]] };
assert.deepEqual(resultCodes(frontPolygon), new Set(['E_GEOM_FEATURE']), 'v0.2 flood_front Polygon must fail with E_GEOM_FEATURE');
const nullFront = structuredClone(observedDataset);
nullFront.features[0].geometry = null;
nullFront.features[0].properties.geometry_absent_reason = 'not_located';
assert.ok(!resultCodes(nullFront).has('E_GEOM_FEATURE'), 'v0.2 flood_front null geometry remains allowed with an absent reason');

// P1-7: isolate each type/version so unrelated errors cannot mask failures.
for (const version of ['0.1.0', '0.2.0']) for (const type of ['breach', 'flood_mainstream']) {
  const item = version === '0.2.0' ? v02Dataset() : JSON.parse(fs.readFileSync(data, 'utf8'));
  item.features[0].properties.feature_type = type;
  assert.deepEqual(resultCodes(item), new Set(['E_ENUM']), `${version} ${type} must be rejected`);
}
const v02ExtentPoint = v02Dataset();
v02ExtentPoint.features[0].properties.feature_type = 'flood_extent';
v02ExtentPoint.features[0].geometry = { type: 'Point', coordinates: [114, 35] };
assert.deepEqual(resultCodes(v02ExtentPoint), new Set(), 'v0.2 extent Point remains valid');
function v03Feature(type, geometry, observed = { date_from: '1938-06-14', date_to: '1938-06-15', part_of_day: null, as_written: '14日' }) {
  const item = structuredClone(observedDataset);
  item.meta.schema_version = '0.3.0';
  item.features[0].properties.feature_type = type;
  item.features[0].geometry = geometry;
  item.features[0].properties.observed = observed;
  return item;
}
assert.deepEqual(resultCodes(v03Feature('__proto__', { type: 'Point', coordinates: [114, 35] })), new Set(['E_ENUM']), 'unknown inherited property name must fail closed');
const point03 = { type: 'Point', coordinates: [114, 35] };
const line03 = { type: 'LineString', coordinates: [[114, 35], [115, 35]] };
const multi03 = { type: 'MultiLineString', coordinates: [[[114, 35], [115, 35]]] };
for (const [type, geometry] of [['breach', line03], ['flood_mainstream', point03], ['flood_extent', point03]]) {
  assert.deepEqual(resultCodes(v03Feature(type, geometry)), new Set(['E_GEOM_FEATURE']), `${type} invalid geometry`);
}
for (const [type, geometry] of [['breach', point03], ['flood_mainstream', line03]]) {
  assert.deepEqual(resultCodes(v03Feature(type, geometry, null)), new Set(['E_OBSERVED']), `${type} needs observed`);
  assert.deepEqual(resultCodes(v03Feature(type, geometry)), new Set(), `${type} valid geometry`);
}
assert.deepEqual(resultCodes(v03Feature('flood_extent', multi03)), new Set());
assert.deepEqual(resultCodes(v03Feature('flood_extent', multi03, null)), new Set());
process.stdout.write('PASS P1-7 version enums + v0.2 extent Point + v0.3 geometry and observed negative/positive cases\n');

// P1-10: contract v0.4 observed span. Each case isolates one rule so unrelated errors cannot mask it.
const realSources = JSON.parse(fs.readFileSync(path.join(root, 'data', 'sam', 'huanghe1938', 'fronts_sources.json'), 'utf8'));
const realInventory04 = JSON.parse(fs.readFileSync(realLegacy, 'utf8'));
function v04Feature(dateTo, span, spanBasis, extra = {}) {
  const item = v03Feature('flood_front', point03, { date_from: '1938-06-25', date_to: dateTo, part_of_day: null, as_written: '25日', span, span_basis: spanBasis, ...extra });
  item.meta.schema_version = '0.4.0';
  return item;
}
function v04Result(dataset) {
  return validateDataset({ dataset, sources: memorySources, legacyInventory: memoryLegacy });
}
const v03WithSpan = v03Feature('flood_front', point03, { date_from: '1938-06-25', date_to: '1938-06-26', part_of_day: null, as_written: '25日', span: 'single_day', span_basis: null });
assert.deepEqual(resultCodes(v03WithSpan), new Set(['E_UNKNOWN_KEY']), '0.3.0 must keep span/span_basis unknown');
assert.equal(v04Result(v03WithSpan).errors.filter((error) => error.code === 'E_UNKNOWN_KEY').length, 2, '0.3.0 must report both new keys as unknown');
assert.deepEqual(resultCodes(v04Feature('1938-06-26', 'single_day', null)), new Set(), 'one-day single_day must pass');
const missingSpan = v04Feature('1938-06-26', 'single_day', null); delete missingSpan.features[0].properties.observed.span;
assert.deepEqual(resultCodes(missingSpan), new Set(['E_REQUIRED']), '0.4.0 span is required');
const missingBasis = v04Feature('1938-06-26', 'single_day', null); delete missingBasis.features[0].properties.observed.span_basis;
assert.deepEqual(resultCodes(missingBasis), new Set(['E_REQUIRED']), '0.4.0 span_basis is required');
assert.deepEqual(resultCodes(v04Feature('1938-06-26', 'daily', null)), new Set(['E_ENUM']), 'unknown span must fail');
assert.deepEqual(resultCodes(v04Feature('1938-06-26', 'single_day', 3)), new Set(['E_TYPE']), 'non-string span_basis must fail');
assert.deepEqual(resultCodes(v04Feature('1938-06-26', 'some_day_within', 'basis')), new Set(['E_OBSERVED']), 'one day cannot be some_day_within');
assert.deepEqual(resultCodes(v04Feature('1938-06-29', 'single_day', null)), new Set(['E_OBSERVED']), 'four days cannot be single_day');
for (const span of ['some_day_within', 'throughout', 'unspecified']) assert.deepEqual(resultCodes(v04Feature('1938-06-29', span, 'legend note p10')), new Set(), `four-day ${span} with basis must pass`);
assert.deepEqual(resultCodes(v04Feature('1938-06-29', 'throughout', null)), new Set(['E_OBSERVED']), 'throughout needs a basis');
assert.deepEqual(resultCodes(v04Feature('1938-06-29', 'some_day_within', '  ')), new Set(['E_OBSERVED']), 'blank basis is not a basis');
assert.deepEqual(resultCodes(v04Feature('1938-06-26', 'single_day', 'x')), new Set(['E_OBSERVED']), 'single_day forbids a basis');
assert.deepEqual(resultCodes(v04Feature('1938-06-29', 'unspecified', null)), new Set(), 'unspecified permits null basis');
assert.deepEqual(resultCodes(v04Feature('1938-06-29', 'unspecified', 'x')), new Set(), 'unspecified permits a string basis');
assert.deepEqual(resultCodes(v04Feature('1938-02-30', 'single_day', null)), new Set(['E_OBSERVED']), 'invalid dates still fail without a duplicate span error');
const partDraft = v04Feature('1938-06-29', 'unspecified', null, { part_of_day: '06.28', as_written: '25～28日' });
assert.deepEqual(v04Result(partDraft).warnings.filter((item) => item.code === 'W_PART_OF_DAY').map((item) => item.path), ['/features/0/properties/observed/part_of_day'], 'draft part_of_day outside as_written must warn');
const partWritten = v04Feature('1938-06-26', 'single_day', null, { part_of_day: '夕', as_written: '25日夕' });
assert.equal(v04Result(partWritten).warnings.filter((item) => item.code === 'W_PART_OF_DAY').length, 0, 'part_of_day inside as_written must not warn');
const partRelease = structuredClone(partDraft); partRelease.meta.stage = 'release';
assert.ok(v04Result(partRelease).errors.some((error) => error.code === 'E_RELEASE' && error.path === '/features/0/properties/observed/part_of_day'), 'release part_of_day outside as_written must fail');
const partV03 = v03Feature('flood_front', point03, { date_from: '1938-06-25', date_to: '1938-06-29', part_of_day: '06.28', as_written: '25～28日' });
assert.equal(v04Result(partV03).warnings.filter((item) => item.code === 'W_PART_OF_DAY').length, 0, '0.3.0 must not gain the new warning');

// Migration rule (task §4.2): v3 copied to 0.4.0 with spans filled by interval length.
const v3Real = JSON.parse(fs.readFileSync(path.join(root, 'data', 'sam', 'huanghe1938', 'huanghe1938_bmap_v3.geojson'), 'utf8'));
const migrated = structuredClone(v3Real);
migrated.meta.schema_version = '0.4.0';
let multiDay = 0;
for (const item of migrated.features) {
  const observed = item.properties.observed;
  if (!observed) continue;
  const days = Math.round((Date.parse(`${observed.date_to}T00:00:00Z`) - Date.parse(`${observed.date_from}T00:00:00Z`)) / 86400000);
  observed.span = days === 1 ? 'single_day' : 'unspecified';
  observed.span_basis = null;
  if (days !== 1) multiDay += 1;
}
assert.equal(multiDay, 1, 'v3 has exactly one multi-day interval');
const migratedResult = validateDataset({ dataset: migrated, sources: realSources, legacyInventory: realInventory04 });
assert.deepEqual(migratedResult.errors, [], 'migrated v3 must validate as 0.4.0');
const partWarnings = migratedResult.warnings.filter((item) => item.code === 'W_PART_OF_DAY');
assert.equal(partWarnings.length, 1, 'migrated v3 must expose exactly one part_of_day defect');
const warnedIndex = Number(partWarnings[0].path.split('/')[2]);
assert.equal(migrated.features[warnedIndex].properties.segment_id, 'front-0625-0628');
assert.equal(migrated.features[warnedIndex].properties.observed.part_of_day, '06.28');
migrated.features[warnedIndex].properties.observed.part_of_day = null;
assert.equal(validateDataset({ dataset: migrated, sources: realSources, legacyInventory: realInventory04 }).warnings.filter((item) => item.code === 'W_PART_OF_DAY').length, 0, 'fixed part_of_day must clear the warning');
process.stdout.write('PASS P1-10 v0.3 compatibility + v0.4 span keys, enum, length rule, basis rule, W_PART_OF_DAY + v3 migration rule\n');

const releaseWithNullClaim = JSON.parse(fs.readFileSync(data, 'utf8'));
const releaseSources = JSON.parse(fs.readFileSync(sources, 'utf8'));
releaseWithNullClaim.meta.stage = 'release';
releaseWithNullClaim.meta.synthetic = false;
releaseSources[0].synthetic = false;
for (const feature of releaseWithNullClaim.features) feature.properties.review_state = 'accepted';
releaseWithNullClaim.features[0].properties.claims = [null];
const releaseResult = validateDataset({ dataset: releaseWithNullClaim, sources: releaseSources, legacyInventory: memoryLegacy });
assert.ok(releaseResult.errors.some((error) => error.code === 'E_TYPE' && error.path === '/features/0/properties/claims/0'), 'release null claim must be reported structurally');

const browserSandbox = {};
vm.createContext(browserSandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'research_contract.js'), 'utf8'), browserSandbox, { filename: 'research_contract.js' });
assert.equal(typeof browserSandbox.SamResearchContract.validateDataset, 'function', 'browser export must expose validateDataset');
const browserValid = browserSandbox.SamResearchContract.validateDataset({ dataset: JSON.parse(fs.readFileSync(data, 'utf8')), sources: memorySources, legacyInventory: memoryLegacy });
assert.deepEqual(JSON.parse(JSON.stringify(browserValid)), nodeValid, 'browser and Node validation results must match');

const contractDocument = fs.readFileSync(path.join(root, 'docs', 'sam', 'CONTRACT.md'), 'utf8');
const documented = new Set([...contractDocument.matchAll(/`(E_[A-Z_]+)`/g)].map((match) => match[1]));
const implemented = new Set(['E_TOP_SHAPE', 'E_SCHEMA_VERSION', 'E_REQUIRED', 'E_UNKNOWN_KEY', 'E_TYPE', 'E_ENUM', 'E_REGION', 'E_DUP_ID', 'E_INTERVAL', 'E_NULL_REASON', 'E_GEOM_ABSENT', 'E_GEOM_TYPE', 'E_GEOM_FEATURE', 'E_EMPTY', 'E_COORD', 'E_REGION_BBOX', 'E_LINE', 'E_POINT_DUP', 'E_RING', 'E_SELF_INTERSECT', 'E_SOURCE_REF', 'E_LEGACY_REF', 'E_OBSERVED', 'E_DERIVATION', 'E_RELEASE']);
assert.deepEqual(documented, implemented, 'CONTRACT.md error-code table must match the implementation');

const enumNames = ['STAGES', 'INTERVALS', 'ENDPOINT_STATUSES', 'FEATURE_TYPES', 'EVIDENCE_MODES', 'REVIEW_STATES', 'LICENSE_STATUSES', 'SOURCE_KINDS', 'ABSENT_REASONS', 'SUPPORTS', 'GEOMETRY_TYPES', 'DERIVATION_METHODS', 'OBSERVED_SPANS'];
for (const name of enumNames) {
  const row = contractDocument.match(new RegExp(`^\\| \`${name}\` \\| (.+) \\|$`, 'm'));
  assert.ok(row, `CONTRACT.md must document ${name}`);
  const documentedValues = new Set([...row[1].matchAll(/`([^`]+)`/g)].map((match) => match[1]));
  assert.deepEqual(documentedValues, new Set(contract[name]), `CONTRACT.md ${name} must match exported enum`);
}
const supportedVersions = contractDocument.match(/^\| `SUPPORTED_SCHEMA_VERSIONS` \| (.+) \|$/m);
assert.ok(supportedVersions, 'CONTRACT.md must document SUPPORTED_SCHEMA_VERSIONS');
assert.deepEqual(new Set([...supportedVersions[1].matchAll(/`([^`]+)`/g)].map((match) => match[1])), new Set(contract.SUPPORTED_SCHEMA_VERSIONS), 'CONTRACT.md SUPPORTED_SCHEMA_VERSIONS must match export');

const miniLegacy = JSON.parse(fs.readFileSync(legacy, 'utf8'));
const fullLegacy = JSON.parse(fs.readFileSync(realLegacy, 'utf8'));
assert.deepEqual(miniLegacy.meta.inputs, fullLegacy.meta.inputs, 'mini legacy meta.inputs must match the real inventory');
for (const entry of miniLegacy.entries) assert.deepEqual(fullLegacy.entries.find((candidate) => candidate.legacy_id === entry.legacy_id), entry, `mini legacy entry ${entry.legacy_id} must match the real inventory`);

process.stdout.write(`PASS valid + ${implemented.size} error codes + v0.1 compatibility + v0.2 observed/derivation/point validation + CLI fail-closed + determinism + direct API + browser export + documentation parity\n`);
