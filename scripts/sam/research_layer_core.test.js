'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../../js/sam/research_layer_core.js');
const LegacyFingerprint = require('../../js/sam/legacy_fingerprint.js');
const Contract = require('./research_contract.js');

const root = path.resolve(__dirname, '..', '..');
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'docs/sam/audit/hydro_inventory.json'), 'utf8'));
const demo = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_synthetic.geojson'), 'utf8'));
const fronts = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_fronts_v02.geojson'), 'utf8'));
const sources = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_sources.json'), 'utf8'));

function loadHydro(geoPath = path.join(__dirname, 'fixtures/china_geo_data_dda2fd2.js')) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(geoPath, 'utf8'), sandbox, { filename: 'china_geo_data.js' });
  return sandbox.window.HYDRO_DATA;
}

function feature(id, geometry, supersedes = []) {
  return { id, geometry, properties: { valid: { from: 1900, to: 2000, from_status: 'known', to_status: 'known' }, review_state: 'proposed', supersedes } };
}

function node(name) {
  const value = {
    name, attributes: {}, children: [], style: {}, parentNode: null,
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    append(...children) { children.forEach((child) => typeof child === 'string' ? this.children.push(child) : this.appendChild(child)); },
    replaceChildren(...children) { this.children = []; children.forEach((child) => this.appendChild(child)); },
    setAttribute(key, value) { this.attributes[key] = String(value); },
    addEventListener(type, callback) { this["on" + type] = callback; },
  };
  value.querySelectorAll = (selector) => {
    const className = selector.startsWith('.') ? selector.slice(1) : null;
    const descendants = [];
    const visit = (item) => {
      for (const child of item.children || []) {
        if (className && (child.attributes.class || '').split(/\s+/).includes(className)) descendants.push(child);
        visit(child);
      }
    };
    visit(value);
    return descendants;
  };
  return value;
}

function makeGlueHarness({ dataset = demo, failInsert = false, deferredFetch = false, search = '?research=demo.geojson&research_sources=sources.json', sourceList = sources, provenance, hydroData = loadHydro(), legacyInventory = inventory, missingDependency = null } = {}) {
  const errors = [];
  const document = { head: node('head'), body: node('body'), createElement: (name) => node(name), createElementNS: (_namespace, name) => node(name) };
  const svg = node('svg');
  svg.screenScale = 1;
  svg.querySelector = (selector) => svg.children.find((child) => selector === '#grp-sam-research' && child.id === 'grp-sam-research') || null;
  const riverParent = node('river-parent');
  riverParent.insertBefore = (child) => {
    if (failInsert) throw new Error('insert failed after legacy draw');
    child.getScreenCTM = () => ({ a: svg.screenScale, b: 0, c: 0, d: svg.screenScale });
    child.parentNode = riverParent; svg.appendChild(child); return child;
  };
  const rivers = node('rivers');
  rivers.ownerSVGElement = svg; rivers.parentNode = riverParent; rivers.nextSibling = null;
  function Controller() {}
  Controller.prototype._urlStateParams = function originalUrlStateParams() { return new URLSearchParams('year=' + this.year); };
  Controller.prototype._hydroMask = function originalHydroMask() { return 'legacy-mask'; };
  Controller.prototype._buildTerrainRivers = function originalBuildTerrainRivers() {
    this.renderedLegacy = this.hydroData.rivers.map((item) => item.name);
    this.renderedHydro = this.hydroData;
    this.activeHydroMask = this._hydroMask(this.year);
  };
  Controller.prototype._rescaleSvgTypography = function originalRescaleSvgTypography() { this.rescaleCalls = (this.rescaleCalls || 0) + 1; };
  // P1-S: camera and timeline methods the layer wraps (stubs record calls).
  Controller.prototype._finishCameraMotion = function originalFinishCameraMotion() { this.finishCalls = (this.finishCalls || 0) + 1; };
  Controller.prototype._scheduleUrlSync = function originalScheduleUrlSync() { this.urlSyncCalls = (this.urlSyncCalls || 0) + 1; };
  Controller.prototype._writeUrlState = function originalWriteUrlState() { this.urlWrites = (this.urlWrites || 0) + 1; };
  Controller.prototype._applyCamera = function originalApplyCamera() { this.applyCalls = (this.applyCalls || 0) + 1; };
  Controller.prototype._cancelCameraAnimation = function originalCancelCameraAnimation() { this.cancelCalls = (this.cancelCalls || 0) + 1; };
  Controller.prototype._animateCameraTo = function originalAnimateCameraTo(target) { this.camera = { ...target }; this.animateCalls = (this.animateCalls || 0) + 1; };
  Controller.prototype._frameMilestoneAnchors = function originalFrameMilestoneAnchors() { this._animateCameraTo({ x: 1, y: 2, w: 300, h: 200 }); return true; };
  Controller.prototype.stepTimelineNode = function originalStepTimelineNode(dir) { this.year += dir; this._animateCameraTo({ x: 9, y: 9, w: 400, h: 300 }); };
  const app = Object.assign(Object.create(Controller.prototype), { year: 1938, camera: { w: 1000 }, hydroData, grpRivers: rivers, projector: { toScreen: (x, y) => [x, y] } });
  const responses = provenance === undefined ? [dataset, sourceList, legacyInventory] : [dataset, sourceList, legacyInventory, provenance];
  const fetched = [];
  let release;
  const gate = deferredFetch ? new Promise((resolve) => { release = resolve; }) : Promise.resolve();
  let responseIndex = 0;
  const window = {
    location: { search, href: 'https://example.test/atlas/' }, innerWidth: 1280,
    HistoricalAtlasController: Controller, atlasApp: app, HYDRO_DATA: app.hydroData,
    SamResearchLayerCore: Core, SamResearchContract: Contract, SamLegacyFingerprint: LegacyFingerprint,
    addEventListener() {},
  };
  if (missingDependency) delete window[missingDependency];
  const originalRivers = Controller.prototype._buildTerrainRivers;
  const context = { window, document, URL, URLSearchParams, Map, Set, Symbol, Promise, console: { error: (...args) => errors.push(args.map((value) => typeof value === 'object' ? JSON.stringify(value) : value).join(' ')) }, fetch: (url) => { fetched.push(url); return gate.then(() => { const value = responses[responseIndex++]; return { ok: true, url: 'https://example.test/data', json: async () => value, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(value)).buffer }; }); }, TextDecoder, TextEncoder };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/sam/research_layer.js'), 'utf8'), context, { filename: 'research_layer.js' });
  return { app, Controller, document, errors, release, svg, window, rivers, fetched, originalRivers };
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

async function main() {
  assert.deepEqual(Core.parseResearchParams(''), { enabled: false, error: null });
  assert.match(Core.parseResearchParams('?research=a.geojson').error, /together/);
  for (const bad of ['https://x.geojson', 'HTTP://evil.example/demo.geojson', '\\\\evil.example/demo.geojson', 'data:application/json,{}', '/abs.geojson', 'a/../b.geojson', 'a//b.geojson', 'a%2fb.geojson', 'a.txt']) assert.ok(Core.parseResearchParams(`?research=${encodeURIComponent(bad)}&research_sources=s.json`).error, bad);
  assert.deepEqual(Core.parseResearchParams('?research=a/b.geojson&research_sources=c/d.json'), { enabled: true, dataPath: 'a/b.geojson', sourcesPath: 'c/d.json', error: null });
  assert.equal(Core.parseResearchDate(''), null);
  for (const isoDate of ['0001-06-13', '0099-12-31', '0100-01-01', '1938-06-13', '2000-02-29']) assert.equal(Core.parseResearchDate(`?research_date=${isoDate}`), isoDate);
  assert.throws(() => Core.parseResearchDate('?research_date=1938-6-1'), /YYYY-MM-DD/);
  assert.throws(() => Core.parseResearchDate('?research_date=1938-13-01'), /YYYY-MM-DD/);
  assert.throws(() => Core.parseResearchDate('?research_date=1900-02-29'), /YYYY-MM-DD/);
  assert.equal(Core.researchMarkerScale(1000, 1280), 1);
  assert.ok(Math.abs(Core.researchMarkerScale(100, 1280) - (1 / Math.sqrt(10))) < 1e-12);
  assert.equal(Core.researchMarkerScale(1000, 900), 1.22);

  const front = { properties: { feature_type: 'flood_front', observed: { date_from: '1938-06-13', as_written: '13日夕', part_of_day: '夕' } } };
  assert.equal(Core.isFrontVisibleOn(front, '1938-06-12'), false);
  assert.equal(Core.isFrontVisibleOn(front, '1938-06-13'), true);
  assert.equal(Core.isFrontVisibleOn({ properties: { feature_type: 'river_course' } }, '1938-06-12'), true);
  assert.equal(Core.frontLabel(front), '13日夕');
  assert.equal(Core.frontLabel({ properties: { observed: { as_written: '18日', part_of_day: '15:00' } } }), '18日 15:00');
  assert.deepEqual(Core.pointMarks({ type: 'Point', coordinates: [114, 35] }, (x, y) => [x + 1, y + 2]), [[115, 37]]);
  assert.deepEqual(Core.pointMarks({ type: 'MultiPoint', coordinates: [[114, 35], [115, 36]] }, (x, y) => [x + 1, y + 2]), [[115, 37], [116, 38]]);
  assert.deepEqual(Core.featureLabelAnchor({ type: 'LineString', coordinates: [[114, 35], [115, 36]] }, (x, y) => [x + 1, y + 2]), [115, 37]);

  for (const type of ['flood_front', 'flood_extent', 'flood_mainstream', 'breach']) {
    const f = { properties: { feature_type: type, observed: { date_from: '1938-06-14', as_written: '14日', part_of_day: null } } };
    assert.equal(Core.isObservedVisibleOn(f, '1938-06-13'), false, type);
    assert.equal(Core.isObservedVisibleOn(f, '1938-06-14'), true, type);
  }
  assert.equal(Core.isObservedVisibleOn({ properties: { feature_type: 'flood_extent', observed: null } }, '1938-06-13'), true);
  assert.equal(Core.isObservedVisibleOn({ properties: { feature_type: 'river_course', observed: { date_from: '1938-06-14' } } }, '1938-06-13'), true);
  assert.equal(Core.isFrontVisibleOn, Core.isObservedVisibleOn);
  assert.equal(Core.frontLabel, Core.observedLabel);
  assert.equal(Core.observedLabel(front), '13日夕');
  assert.equal(Core.observedLabel({ properties: { observed: { as_written: '18日', part_of_day: '15:00' } } }), '18日 15:00');
  assert.equal(Core.observedLabel({ properties: { feature_type: 'flood_mainstream', observed: { as_written: '15日', part_of_day: '夕' } } }), '15日 夕');
  const v03 = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_v03.geojson'), 'utf8'));
  const v03Harness = makeGlueHarness({ dataset: v03, search: '?research=demo.geojson&research_sources=sources.json&research_date=1938-06-14' });
  await flush();
  const v03Group = v03Harness.svg.querySelector('#grp-sam-research');
  assert.ok(v03Group, v03Harness.errors.join('\n'));
  assert.deepEqual(v03Group.children.filter((child) => child.attributes['data-feature-id']).map((child) => child.attributes['data-feature-id']), ['demo-v03-1', 'demo-v03-3', 'demo-v03-5']);
  assert.equal(v03Group.children.find((child) => child.attributes['data-feature-id'] === 'demo-v03-1').attributes.class, 'sam-research-breach');
  assert.equal(v03Group.children.filter((child) => child.name === 'text').length, 3);
  assert.match(v03Harness.document.body.children[0].children[0].textContent, /flood_front 1 个；flood_extent 2 个；flood_mainstream 1 个；breach 1 个/);
  const all03 = makeGlueHarness({ dataset: v03 }); await flush();
  const allGroup = all03.svg.querySelector('#grp-sam-research');
  assert.match(allGroup.children.find((child) => child.attributes['data-feature-id'] === 'demo-v03-2').attributes.class, /sam-research-line.*sam-type-flood_mainstream/);
  assert.match(allGroup.children.find((child) => child.attributes['data-feature-id'] === 'demo-v03-3').attributes.class, /sam-research-line.*sam-type-flood_extent/);
  assert.equal(allGroup.children.filter((child) => child.name === 'text').length, 5);
  const css = all03.document.head.children.map((child) => child.textContent).join(' ');
  assert.match(css, /sam-type-flood_extent\{[^}]*stroke-width:1\.2;stroke-dasharray:none/);
  assert.match(css, /sam-type-flood_mainstream\{[^}]*stroke-dasharray:5 3/);
  const baseRule = css.match(/\.sam-research-line,\.sam-research-polygon\{([^}]*)\}/);
  const breachRule = css.match(/\.sam-research-breach\{([^}]*)\}/);
  assert.ok(baseRule && /stroke-width:2;/.test(baseRule[1]) && /vector-effect:non-scaling-stroke/.test(baseRule[1]), 'line and polygon must have 2px non-scaling stroke');
  assert.ok(breachRule && /stroke-width:1\.2;/.test(breachRule[1]) && /vector-effect:non-scaling-stroke/.test(breachRule[1]), 'breach must have 1.2px non-scaling stroke');
  assert.match(css, /sam-type-flood_mainstream\{[^}]*stroke-width:1\.6;stroke-dasharray:5 3/);
  const breach = allGroup.children.find((child) => child.attributes['data-feature-id'] === 'demo-v03-1');
  assert.equal(breach.attributes.d, 'M-4 -4L4 4M-4 4L4 -4', 'unit screen CTM must give 4px half-size');
  all03.svg.screenScale = 13; all03.app.camera.w = 72; all03.app._rescaleSvgTypography();
  const half = 4 / 13;
  assert.equal(breach.attributes.d, `M${-half} ${-half}L${half} ${half}M${-half} ${half}L${half} ${-half}`, 'province zoom must retain 4px half-size');
  assert.ok(half * all03.svg.screenScale < 10);
  all03.svg.screenScale = 0; all03.app._rescaleSvgTypography();
  assert.equal(breach.attributes.d, '', 'unavailable scale must not produce an oversized mark');
  process.stdout.write('PASS P1-7 r2 non-scaling strokes + breach screen size at CTM 1 and 13 + invalid CTM\n');
  process.stdout.write('PASS P1-7 date filters + labels + aliases + rendered marks, styles, counts\n');

  // P1-10: interval reading. Dates 06-24..06-29 against a 4-day [06-25, 06-29) interval.
  const spanFeature = (span, dateTo = '1938-06-29', type = 'flood_front') => ({ properties: { feature_type: type, observed: { date_from: '1938-06-25', date_to: dateTo, as_written: '25～28日', part_of_day: null, ...(span === undefined ? {} : { span, span_basis: null }) } } });
  const days = ['1938-06-24', '1938-06-25', '1938-06-27', '1938-06-28', '1938-06-29'];
  const expectedStates = [
    ['single_day', '1938-06-26', ['before', 'observed', 'observed', 'observed', 'observed']],
    ['throughout', '1938-06-29', ['before', 'observed', 'observed', 'observed', 'observed']],
    ['some_day_within', '1938-06-29', ['before', 'possible', 'possible', 'observed', 'observed']],
    ['unspecified', '1938-06-29', ['before', 'possible', 'possible', 'observed', 'observed']],
    [undefined, '1938-06-29', ['before', 'possible', 'possible', 'observed', 'observed']],
    [undefined, '1938-06-26', ['before', 'observed', 'observed', 'observed', 'observed']],
  ];
  for (const [span, dateTo, states] of expectedStates) {
    assert.deepEqual(days.map((day) => Core.observedStateOn(spanFeature(span, dateTo), day)), states, `${span} to ${dateTo}`);
    assert.deepEqual(days.map((day) => Core.isObservedVisibleOn(spanFeature(span, dateTo), day)), states.map((state) => state !== 'before'), `${span} visibility`);
  }
  assert.equal(Core.effectiveSpan(spanFeature(undefined).properties.observed), 'unspecified', 'legacy multi-day reads as unspecified');
  assert.equal(Core.effectiveSpan(spanFeature(undefined, '1938-06-26').properties.observed), 'single_day', 'legacy one day reads as single_day');
  assert.equal(Core.effectiveSpan({ date_from: '1938-06-25', date_to: '1938-06-25' }), null, 'empty interval has no span');
  assert.equal(Core.observedStateOn({ properties: { feature_type: 'flood_extent', observed: null } }, '1938-06-25'), 'unfiltered');
  assert.equal(Core.observedStateOn({ properties: { feature_type: 'river_course', observed: { date_from: '1938-06-25', date_to: '1938-06-29' } } }, '1938-06-24'), 'unfiltered');
  assert.equal(Core.observedStateOn(spanFeature('some_day_within'), null), 'unfiltered');
  assert.equal(Core.observedStateOn(spanFeature('some_day_within', '1939-01-02'), '1938-12-31'), 'possible', 'month and year boundaries');
  assert.equal(Core.observedStateOn(spanFeature('some_day_within', '1939-01-02'), '1939-01-01'), 'observed', 'last day across a year boundary');
  const v04 = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_v04.geojson'), 'utf8'));
  const v04Harness = makeGlueHarness({ dataset: v04, search: '?research=demo.geojson&research_sources=sources.json&research_date=1938-06-26' });
  await flush();
  const v04Group = v04Harness.svg.querySelector('#grp-sam-research');
  assert.ok(v04Group, v04Harness.errors.join('\n'));
  const v04Shapes = v04Group.children.filter((child) => child.attributes['data-feature-id']);
  assert.deepEqual(v04Shapes.map((child) => child.attributes['data-feature-id']), ['demo-v04-1', 'demo-v04-2', 'demo-v04-3', 'demo-v04-4', 'demo-v04-5']);
  const possibleIds = v04Shapes.filter((child) => /(^| )sam-observed-possible( |$)/.test(child.attributes.class)).map((child) => child.attributes['data-feature-id']);
  assert.deepEqual(possibleIds, ['demo-v04-3', 'demo-v04-5'], 'only some_day_within and unspecified are drawn as possible');
  const v04Labels = v04Group.children.filter((child) => child.name === 'text');
  assert.equal(v04Labels.length, 5);
  assert.equal(v04Labels.filter((child) => /sam-observed-possible/.test(child.attributes.class)).length, 2, 'labels follow their features');
  assert.match(v04Harness.document.body.children[0].children[0].textContent, /1938-06-26 可见 2 个；四类中日期未定 2 个/);
  const v04Css = v04Harness.document.head.children.map((child) => child.textContent).join(' ');
  assert.match(v04Css, /\.sam-research-line\.sam-observed-possible,[^{]*\.sam-research-front-label\.sam-observed-possible\{opacity:\.45\}/);
  assert.ok(v04Css.indexOf('sam-observed-possible') > v04Css.indexOf('.sam-research-line.sam-type-flood_extent{'), 'possible rule must come after the type rule that sets opacity:1');
  const titleOf = (group, id) => group.children.find((child) => child.attributes['data-feature-id'] === id).children.find((child) => child.name === 'title').textContent;
  assert.match(titleOf(v04Group, 'demo-v04-3'), /observed \[1938-06-25, 1938-06-29\) half-open; .*span=some_day_within; span_basis=synthetic/);
  assert.match(titleOf(v03Group, 'demo-v03-3'), /observed \[1938-06-14, 1938-06-15\) half-open/, '0.3.0 tooltips must show observed');
  assert.doesNotMatch(titleOf(v03Group, 'demo-v03-3'), /span=/, '0.3.0 tooltips have no span');
  const v04NoDate = makeGlueHarness({ dataset: v04 }); await flush();
  assert.equal(v04NoDate.svg.querySelector('#grp-sam-research').children.filter((child) => /sam-observed-possible/.test(child.attributes.class || '')).length, 0, 'without research_date nothing is possible');
  assert.doesNotMatch(v04NoDate.document.body.children[0].children[0].textContent, /日期未定/);
  process.stdout.write('PASS P1-10 observedStateOn table + legacy spans + possible classes, labels, panel count, CSS order, tooltips\n');

  const timed = demo.features[0];
  assert.equal(Core.isFeatureVisible(timed, 1937), false);
  assert.equal(Core.isFeatureVisible(timed, 1938), true);
  assert.equal(Core.isFeatureVisible(timed, 1946), true);
  assert.equal(Core.isFeatureVisible(timed, 1947), false);
  const open = structuredClone(timed); open.properties.valid.to = null; open.properties.valid.to_status = 'open';
  assert.equal(Core.isFeatureVisible(open, 3000), true);
  assert.equal(Core.isFeatureVisible(demo.features[1], 1940), false);
  assert.equal(Core.isFeatureVisible(demo.features[3], 1940), false, 'R2-09 to_status unknown must be hidden');

  assert.deepEqual(Core.computeSuppressed(Core.computeVisible(demo, 1937), true), []);
  assert.deepEqual(Core.computeSuppressed(Core.computeVisible(demo, 1938), true), ['river:Huang:84327c8013cf']);
  assert.deepEqual(Core.computeSuppressed(Core.computeVisible(demo, 1938), false), []);
  assert.deepEqual(Core.computeVisible(fronts, 1938, '1938-06-19').map((item) => item.id), ['demo-front-1938-06-13', 'demo-front-1938-06-19'], 'research_date must filter flood_fronts cumulatively');
  assert.equal(Core.computeVisible(fronts, 1938).length, 4, 'without research_date all front features remain visible');
  const nullGeometrySupersedes = structuredClone(demo);
  nullGeometrySupersedes.features[0].properties.review_state = 'rejected';
  nullGeometrySupersedes.features[2].properties.supersedes = ['river:Huang:84327c8013cf'];
  assert.deepEqual(Core.computeSuppressed(Core.computeVisible(nullGeometrySupersedes, 2000), true), [], 'R2-01 null geometry cannot suppress legacy');
  const noDrawable = makeGlueHarness({ dataset: nullGeometrySupersedes });
  await flush();
  const noDrawablePanel = noDrawable.document.body.children.find((child) => child.id === 'sam-research-layer-status');
  assert.match(noDrawablePanel.children[0].textContent, /可绘制要素 0；无几何要素 1；压制旧条目 0/);
  assert.match(noDrawablePanel.children[0].textContent, /本年无研究数据/, 'R2-01 panel must distinguish no drawable research data');

  const urlHarness = makeGlueHarness({ search: '?year=1938&research=demo.geojson&research_sources=sources.json&research_date=1938-06-19' });
  urlHarness.window.history = { replaceState(_state, _title, url) { urlHarness.window.location.search = new URL(url).search; } };
  urlHarness.window.history.replaceState(null, '', 'https://example.test/atlas/?year=1940');
  const urlParams = urlHarness.app._urlStateParams();
  assert.equal(urlParams.toString(), 'year=1938&research=demo.geojson&research_sources=sources.json&research_date=1938-06-19');
  const noDate = makeGlueHarness();
  assert.equal(noDate.app._urlStateParams().has('research_date'), false);
  const plain = makeGlueHarness({ search: '?year=1938' });
  assert.equal(plain.app._urlStateParams().toString(), 'year=1938');
  for (const bad of ['../bad.geojson', 'https://evil.test/a.geojson']) {
    const invalid = makeGlueHarness({ search: '?research=' + encodeURIComponent(bad) + '&research_sources=sources.json' });
    assert.equal(invalid.app._urlStateParams().toString(), 'year=1938');
    assert.ok(invalid.errors.some((message) => message.includes('配置错误')));
  }
  const invalidDate = makeGlueHarness({ search: '?research=a.geojson&research_sources=b.json&research_date=bad' });
  assert.equal(invalidDate.app._urlStateParams().toString(), 'year=1938');
  const tamperUrl = makeGlueHarness({ deferredFetch: true });
  tamperUrl.Controller.prototype._urlStateParams = () => new URLSearchParams();
  tamperUrl.release(); await flush();
  assert.ok(tamperUrl.errors.some((message) => message.includes('与当前上游版本不兼容')));

  for (const terrain of [true, false]) for (const enabled of [true, false]) {
    const h = makeGlueHarness(); await flush();
    h.rivers.hidden = !terrain;
    const panel = h.document.body.children.find((child) => child.id === 'sam-research-layer-status');
    if (!enabled) { const checkbox = panel.children[1].children[0]; checkbox.checked = false; checkbox.onchange(); }
    const group = h.svg.querySelector('#grp-sam-research');
    assert.equal(group.children.length > 0, enabled, `research visibility terrain=${terrain} enabled=${enabled}`);
    assert.equal(!h.rivers.hidden && h.app.renderedLegacy.length < h.app.hydroData.rivers.length, terrain && enabled, `legacy suppression terrain=${terrain} enabled=${enabled}`);
    if (!terrain && enabled) {
      const before = h.app._hydroMask(1938); h.app.year = 1947;
      if (h.app._hydroMask(1947) !== before) h.app._buildTerrainRivers();
      assert.equal(group.children.length, 0, 'hidden terrain must still update research on year change');
    }
  }

  const hydro = loadHydro();
  assert.equal((await Core.checkLegacyDrift(inventory, hydro, inventory.entries.map((entry) => entry.legacy_id))).length, 0, 'R2-04 all 323 historical fixture entries must match old inventory fingerprints');
  for (const entry of inventory.entries) {
    const collection = hydro[entry.kind === 'river' ? 'rivers' : entry.kind === 'lake' ? 'lakes' : 'labels'];
    assert.equal(LegacyFingerprint.fingerprintNode(entry.kind, collection[entry.index]), entry.fp, entry.legacy_id);
  }
  const browserFingerprintSandbox = { crypto: crypto.webcrypto, TextEncoder };
  vm.createContext(browserFingerprintSandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/sam/legacy_fingerprint.js'), 'utf8'), browserFingerprintSandbox, { filename: 'legacy_fingerprint.js' });
  assert.equal(await browserFingerprintSandbox.SamLegacyFingerprint.fingerprintBrowser('river', hydro.rivers[168]), inventory.entries[168].fp, 'browser Web Crypto fingerprint must equal the inventory fp');
  const changed = structuredClone(hydro); changed.rivers[168].lines[0][0][0] = 115.09;
  const drift = await Core.checkLegacyDrift(inventory, changed, timed.properties.supersedes);
  assert.equal(drift.length, 1); assert.equal(drift[0].legacy_id, 'river:Huang:84327c8013cf', 'R2-04 coordinate-only drift must fail');

  // U2: frozen old fixture remains the original regression input. Separately
  // validate every entry of the new inventory against the live upstream data.
  const live = loadHydro(path.join(root, 'js/china_geo_data.js'));
  const fresh = JSON.parse(fs.readFileSync(path.join(root, 'docs/sam/audit/hydro_inventory_d138671.json'), 'utf8'));
  const freshDemo = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/research_demo/demo_synthetic_d138671.geojson'), 'utf8'));
  assert.equal(fresh.entries.length, 357);
  assert.deepEqual([live.rivers.length, live.lakes.length, live.labels.length, live.paleoSea.length], [198,62,97,9]);
  assert.equal((await Core.checkLegacyDrift(fresh, live, fresh.entries.map(e => e.legacy_id))).length, 0);
  assert.equal((await Core.checkLegacyDrift(inventory, live, ['river:Huang:84327c8013cf']))[0].code, 'E_LEGACY_DRIFT');
  assert.equal((await Core.checkLegacyDrift(fresh, live, ['river:Huang:84327c8013cf']))[0].code, 'E_LEGACY_DRIFT');
  const stale = makeGlueHarness({hydroData:live, legacyInventory:fresh, dataset:demo});
  await flush();
  assert.ok(stale.errors.some(e => e.includes('E_LEGACY_REF')), stale.errors.join('\n'));
  assert.equal(stale.svg.querySelector('#grp-sam-research'), null);
  live.futureHydroKey = [{id:'forward-compat'}];
  const newGlue = makeGlueHarness({hydroData:live, legacyInventory:fresh, dataset:freshDemo});
  await flush();
  assert.ok(newGlue.svg.querySelector('#grp-sam-research'), newGlue.errors.join('\n'));
  assert.equal(newGlue.app.renderedHydro.paleoSea, live.paleoSea);
  assert.equal(newGlue.app.renderedHydro.paleoSea.length, 9);
  assert.equal(newGlue.app.renderedHydro.futureHydroKey, live.futureHydroKey);
  assert.equal(newGlue.app.renderedHydro.rivers.length, 197);
  assert.equal(newGlue.app.hydroData, live);
  assert.ok(newGlue.fetched[2].endsWith('hydro_inventory_d138671.json'));
  console.log('PASS U2: old/new inventory 323/357, old ID fail-closed, synthetic new ID, paleoSea and future key preserved');

  const initialMask = Core.researchMask(demo, 1938, true);
  const revised = structuredClone(demo); revised.meta.dataset_revision = 'demo-r2';
  assert.notEqual(Core.researchMask(revised, 1938, true), initialMask);
  assert.notEqual(Core.researchMask(demo, 1937, true), initialMask);
  const delimiterOne = { meta: { dataset_revision: 'mask-test' }, features: [feature('a,b', { type: 'LineString', coordinates: [[0, 0], [1, 0]] })] };
  const delimiterTwo = { meta: { dataset_revision: 'mask-test' }, features: [feature('a', { type: 'LineString', coordinates: [[0, 0], [1, 0]] }), feature('b', { type: 'LineString', coordinates: [[2, 0], [3, 0]] })] };
  assert.notEqual(Core.researchMask(delimiterOne, 1938, true), Core.researchMask(delimiterTwo, 1938, true), 'R2-02 delimiter collision must not share a mask');

  const identity = (x, y) => [x, y];
  assert.equal(Core.featurePathData({ type: 'LineString', coordinates: [[0, 0], [1, 1]] }, identity), 'M0 0L1 1');
  const hole = { type: 'Polygon', coordinates: [[[100, 20], [104, 20], [104, 24], [100, 24], [100, 20]], [[101, 21], [103, 21], [103, 23], [101, 23], [101, 21]]] };
  assert.equal(Core.featurePathData(hole, identity), 'M100 20L104 20L104 24L100 24L100 20ZM101 21L103 21L103 23L101 23L101 21Z');
  const polygonDemo = structuredClone(demo); polygonDemo.features[0].geometry = hole;
  const filled = makeGlueHarness({ dataset: polygonDemo });
  await flush();
  const polygonGroup = filled.svg.querySelector('#grp-sam-research');
  assert.ok(polygonGroup, filled.errors.join('\n'));
  assert.equal(polygonGroup.children[0].attributes['fill-rule'], 'evenodd', 'R2-05 Polygon must use evenodd fill');
  assert.doesNotMatch(polygonGroup.children[0].children[0].textContent, /observed|derivation/, 'v0.1 titles must not gain v0.2 lines');

  const frontHarness = makeGlueHarness({ dataset: fronts });
  await flush();
  const frontGroup = frontHarness.svg.querySelector('#grp-sam-research');
  const circles = frontGroup.children.filter((child) => child.name === 'circle');
  const labels = frontGroup.children.filter((child) => child.name === 'text');
  assert.equal(circles.length, 5, 'Point and MultiPoint must render one circle per coordinate');
  assert.equal(labels.length, 5, 'front labels must render beside every point mark');
  assert.ok(labels.some((label) => label.textContent === '13日夕'), 'front label must not repeat part_of_day');
  assert.match(circles[0].children[0].textContent, /observed \[1938-06-13, 1938-06-14\) half-open/, 'point titles must document observed half-open interval');
  assert.match(circles[0].children[0].textContent, /derivation method=place_anchor/, 'point titles must document derivation');
  assert.equal(circles[0].attributes.r, '2.800', 'initial point radius must use the shared scale at z=1');
  frontHarness.app.camera.w = 100;
  frontHarness.app._rescaleSvgTypography();
  assert.equal(circles[0].attributes.r, (2.8 / Math.sqrt(10)).toFixed(3), 'rescale wrapper must update point radius');
  assert.equal(labels[0].style.fontSize, `${(6.2 / Math.sqrt(10)).toFixed(3)}px`, 'rescale wrapper must update label font size');
  const dateFilteredHarness = makeGlueHarness({ dataset: fronts, search: '?research=demo.geojson&research_sources=sources.json&research_date=1938-06-19' });
  await flush();
  const dateFilteredGroup = dateFilteredHarness.svg.querySelector('#grp-sam-research');
  assert.equal(dateFilteredGroup.children.filter((child) => child.name === 'circle').length, 2, 'glue layer must use parseResearchDate result for rendering');
  const v02NullDetails = structuredClone(fronts);
  v02NullDetails.features[0].properties.feature_type = 'river_course';
  v02NullDetails.features[0].properties.observed = null;
  v02NullDetails.features[0].properties.derivation = null;
  const nullDetailHarness = makeGlueHarness({ dataset: v02NullDetails });
  await flush();
  const nullDetailGroup = nullDetailHarness.svg.querySelector('#grp-sam-research');
  assert.doesNotMatch(nullDetailGroup.children.find((child) => child.name === 'circle').children[0].textContent, /observed|derivation/, 'null v0.2 details must be omitted from titles');

  const failedDom = makeGlueHarness({ failInsert: true });
  await flush();
  assert.equal(failedDom.app.renderedLegacy.length, failedDom.app.hydroData.rivers.length, 'R2-06 DOM failure must redraw unfiltered legacy rivers');
  assert.ok(failedDom.errors.some((message) => message.includes('研究图层渲染失败')), 'R2-06 must report a rendering error');

  const overwritten = makeGlueHarness({ deferredFetch: true });
  overwritten.Controller.prototype._hydroMask = function laterMask() { return 'later'; };
  overwritten.release();
  await flush();
  assert.equal(overwritten.app.renderedLegacy, undefined, 'R2-07 replaced wrapper must prevent research rendering');
  assert.ok(overwritten.errors.some((message) => message.includes('与当前上游版本不兼容')), 'R2-07 must report replaced wrappers');

  // P1-11: provenance on click/tap.
  {
    const v3 = JSON.parse(fs.readFileSync(path.join(root, 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson'), 'utf8'));
    const v3Sources = JSON.parse(fs.readFileSync(path.join(root, 'data/sam/huanghe1938/fronts_sources.json'), 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/sam/huanghe1938/provenance_v3.json'), 'utf8'));
    assert.deepEqual(Core.parseResearchParams('?research=a.geojson&research_sources=b.json&research_provenance=c/p.json'), { enabled: true, dataPath: 'a.geojson', sourcesPath: 'b.json', provenancePath: 'c/p.json', error: null });
    for (const bad of ['../p.json', 'https://evil.test/p.json', 'p.txt', '/p.json']) assert.ok(Core.parseResearchParams(`?research=a.geojson&research_sources=b.json&research_provenance=${encodeURIComponent(bad)}`).error, bad);
    assert.match(Core.parseResearchParams('?research_provenance=p.json').error, /needs research/);
    assert.deepEqual(Core.checkProvenanceManifest(manifest, v3), []);
    const wrongRevision = structuredClone(manifest); wrongRevision.dataset.dataset_revision = 'r0';
    assert.match(Core.checkProvenanceManifest(wrongRevision, v3).join(), /dataset_revision/);
    const missing = structuredClone(manifest); missing.features.pop();
    assert.match(Core.checkProvenanceManifest(missing, v3).join(), /no provenance for hh1938-v3-breach-0611/);
    assert.match(Core.checkProvenanceManifest({ provenance_schema: 'x' }, v3).join(), /sam-provenance/);
    const summary = Core.provenanceSummary(manifest, 'hh1938-v3-front-0612');
    for (const needle of ['出处 hh1938-v3-front-0612', 'C04121393700 ［not_investigated］', '冲突：1939-07-07／昭和十四年十月七日（1939-10-07）（不择一）', 'D5-p06（页图不在仓库 1 张', '读数：3 份（gpt-6.1-sol、gpt-6.1-terra）；模型按文档推定', 'P1-5_fronts_v2_TASK.md §8 R2-3', 'bmap-r2-dedup，poly2，留一最大 8215.54 m；控制点 26 个，主会话核过 4 个；坐标与 Wikidata 条目一致 26 个（抄录核对，不等于地名同定）', '同定层级：今乡镇级单位 24、今地级市等包含单位 2（', '@43a336f', '衍生几何 unknown ［not_investigated］', '控制点坐标 CC0']) assert.ok(summary.includes(needle), `${needle}\n${summary}`);
    assert.match(Core.provenanceSummary(manifest, 'nope'), /清单里没有这个要素/);

    const search = '?research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json';
    const h = makeGlueHarness({ dataset: v3, sourceList: v3Sources, provenance: manifest, search }); await flush();
    assert.equal(h.fetched.length, 4); assert.match(h.fetched[3], /provenance_v3\.json$/);
    const group = h.svg.querySelector('#grp-sam-research');
    assert.ok(group, h.errors.join('\n'));
    const statusPanel = () => h.document.body.children.find((child) => child.id === 'sam-research-layer-status');
    const box = () => statusPanel().children.find((child) => child.className === 'sam-provenance');
    assert.equal(box().textContent, '点选（或轻触）一个研究要素查看出处');
    const hits = group.children.filter((child) => child.attributes['data-hit-for']);
    assert.ok(hits.some((child) => child.attributes.class === 'sam-research-hit-line' && child.attributes['data-hit-for'] === 'hh1938-v3-extent-0614-reconstructed'), 'lines get a wide hit path');
    assert.ok(hits.some((child) => child.attributes.class === 'sam-research-hit-point' && child.attributes['data-hit-for'] === 'hh1938-v3-breach-0610'), 'points get a hit circle');
    const expectedMarks = v3.features.reduce((total, feature) => total + (feature.geometry.type === 'MultiPoint' ? feature.geometry.coordinates.length : 1), 0);
    assert.equal(group.children.filter((child) => child.attributes['data-feature-id']).length, expectedMarks, 'drawn marks unchanged by hit targets');
    assert.equal(hits.length, expectedMarks, 'one hit target per drawn mark');
    const breachHit = hits.find((child) => child.attributes['data-hit-for'] === 'hh1938-v3-breach-0610');
    breachHit.onclick();
    assert.match(box().children[0].textContent, /^出处 hh1938-v3-breach-0610\n/);
    assert.match(box().children[0].textContent, /P1-8_bmap_v3_pilot_TASK\.md §1\.3/);
    const line = group.children.find((child) => child.attributes['data-feature-id'] === 'hh1938-v3-extent-0614-hypothesis');
    line.onclick();
    assert.match(box().children[0].textContent, /^出处 hh1938-v3-extent-0614-hypothesis\n/);
    h.app._buildTerrainRivers();
    assert.match(box().children[0].textContent, /^出处 hh1938-v3-extent-0614-hypothesis\n/, 'selection survives a redraw');
    box().children[1].onclick();
    assert.equal(box().textContent, '点选（或轻触）一个研究要素查看出处');
    assert.equal(h.app._urlStateParams().get('research_provenance'), 'data/sam/huanghe1938/provenance_v3.json');
    assert.match(h.document.head.children.map((child) => child.textContent).join(' '), /\.sam-research-hit-line\{[^}]*stroke-width:16/);

    const bad = makeGlueHarness({ dataset: v3, sourceList: v3Sources, provenance: wrongRevision, search }); await flush();
    const badBox = bad.document.body.children.find((child) => child.id === 'sam-research-layer-status').children.find((child) => child.className === 'sam-provenance');
    assert.match(badBox.textContent, /^出处清单不可用：dataset_revision r0 != r1-2026-11-10/);
    const badGroup = bad.svg.querySelector('#grp-sam-research');
    assert.ok(badGroup.children.length > 0, 'a bad manifest does not hide the research layer');
    badGroup.children.find((child) => child.attributes['data-feature-id'] === 'hh1938-v3-breach-0610').onclick();
    assert.match(badBox.textContent, /^出处清单不可用/, 'clicks do nothing without a valid manifest');

    const off = makeGlueHarness({ dataset: v3, sourceList: v3Sources, search: '?research=a.geojson&research_sources=b.json' }); await flush();
    const offGroup = off.svg.querySelector('#grp-sam-research');
    assert.equal(off.fetched.length, 3);
    assert.equal(offGroup.children.filter((child) => child.attributes['data-hit-for']).length, 0, 'no hit targets without research_provenance');
    assert.equal(offGroup.children.filter((child) => typeof child.onclick === 'function').length, 0, 'no click handlers without research_provenance');
    assert.equal(off.document.body.children.find((child) => child.id === 'sam-research-layer-status').children.some((child) => child.className === 'sam-provenance'), false);
    assert.equal(off.app._urlStateParams().has('research_provenance'), false);
    const lone = makeGlueHarness({ search: '?research_provenance=p.json' }); await flush();
    assert.ok(lone.errors.some((message) => message.includes('配置错误')), 'research_provenance alone is a visible configuration error');
    process.stdout.write('PASS P1-11 provenance params, manifest/dataset match, summary text, click/tap selection, hit targets, close, URL state, bad manifest, off by default\n');
  }

  // MAP-30: a download failure must not install a partially loaded research layer.
  for (const missingDependency of ['SamLegacyFingerprint', 'SamResearchContract', 'SamResearchLayerCore']) {
    const h = makeGlueHarness({ missingDependency }); await flush();
    assert.equal(h.Controller.prototype._buildTerrainRivers, h.originalRivers, 'no research wrapper without ' + missingDependency);
    assert.equal(h.fetched.length, 0, 'no data requested without ' + missingDependency);
    assert.equal(h.svg.querySelector('#grp-sam-research'), null);
    assert.equal(h.document.body.children.some(child => child.id === 'sam-research-layer-status'), false);
    assert.ok(h.errors.some(message => message.includes('缺少 ' + missingDependency)), 'reports missing ' + missingDependency);
    h.app.year = 1946; h.app._buildTerrainRivers();
    assert.ok(h.app.renderedLegacy.length > 0, 'legacy map still draws');
  }
  process.stdout.write('PASS MAP-30 missing dependency fail-closed (3/3)\n');

  // MAP-31: standalone dependency error shows one fatal alert; if the intake
  // already recorded a script failure, let it own the single visible alert.
  for (const recorded of [false,true]) {
    const errors=[], callbacks=[], alerts=[];
    const window={location:{search:'?research=r.geojson&research_sources=s.json'},
      SamResearchContract:Contract, SamResearchLayerCore:Core,
      __samIntakeFailed:recorded?['js/sam/legacy_fingerprint.js']:[],
      addEventListener(name,cb){assert.equal(name,'DOMContentLoaded');callbacks.push(cb);}};
    const document={createElement:()=>({style:{}}),body:{appendChild(n){alerts.push(n);}}};
    vm.runInNewContext(fs.readFileSync(path.join(root,'js/sam/research_layer.js'),'utf8'),
      {window,document,URLSearchParams,console:{error:(message)=>errors.push(message)}});
    callbacks.forEach(cb=>cb());
    assert.equal(errors.length,1);
    assert.match(errors[0],/SamLegacyFingerprint/);
    assert.equal(alerts.length,recorded?0:1,'intake-recorded failure must not show second alert');
    if(!recorded)assert.equal(alerts[0].className,'sam-research-fatal');
  }
  // Slow script prerequisite now defers map boot; once installed, changing year
  // before delayed data arrive must still show a research group at the new year.
  {
    const h=makeGlueHarness({deferredFetch:true,search:'?research=demo.geojson&research_sources=sources.json&research_date=1938-06-14'});
    h.app.year=1940;
    h.app._buildTerrainRivers();
    assert.equal(h.svg.querySelector('#grp-sam-research'),null);
    assert.equal(h.app._urlStateParams().get('research'),'demo.geojson');
    assert.equal(h.app._urlStateParams().get('research_date'),'1938-06-14');
    h.release(); await flush();
    assert.ok(h.svg.querySelector('#grp-sam-research'),'research group installed after delayed data at latest year');
    assert.equal(h.app.year,1940);
  }
  process.stdout.write('PASS MAP-31 one fatal alert owner, delayed data and new year\n');

  process.stdout.write('PASS research-layer regressions: R2-01/R2-02/R2-03/R2-04/R2-05/R2-06/R2-07/R2-09 + intervals + real HYDRO_DATA\n');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
