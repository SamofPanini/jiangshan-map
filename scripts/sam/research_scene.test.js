'use strict';

// P1-S: research scene (view in the URL, view lock, scene file export/restore checks).
// Pure functions are tested directly; the browser glue runs in a small fake DOM.
// Real-browser behaviour (layout, real clicks, file input) is in docs/sam/audit/P1-S_REPORT.md.

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../../js/sam/research_layer_core.js');
const LegacyFingerprint = require('../../js/sam/legacy_fingerprint.js');
const Contract = require('./research_contract.js');

const root = path.resolve(__dirname, '..', '..');
const read = (rel) => new Uint8Array(fs.readFileSync(path.join(root, rel)));
const V3 = 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson';
const SOURCES = 'data/sam/huanghe1938/fronts_sources.json';
const PROV = 'data/sam/huanghe1938/provenance_v3.json';
const SCRIPTS = ['scripts/sam/research_contract.js', 'js/sam/legacy_fingerprint.js', 'js/sam/research_layer_core.js', 'js/sam/research_layer.js'];
const v3 = JSON.parse(fs.readFileSync(path.join(root, V3), 'utf8'));
let passed = 0;
const pass = (label) => { passed += 1; process.stdout.write(`PASS ${label}\n`); };

// ---- SHA-256 against node:crypto, including padding edges ----------------
for (const length of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 65537]) {
  const bytes = crypto.randomBytes(length);
  assert.equal(Core.sha256Hex(new Uint8Array(bytes)), crypto.createHash('sha256').update(bytes).digest('hex'), `length ${length}`);
}
assert.equal(Core.sha256Hex(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assert.equal(Core.sha256Hex(read(PROV)), crypto.createHash('sha256').update(fs.readFileSync(path.join(root, PROV))).digest('hex'));
assert.throws(() => Core.sha256Hex('abc'), /Uint8Array/);
pass('sha256Hex matches node:crypto (14 lengths + FIPS abc + provenance_v3.json) and refuses strings');

// ---- research_view ---------------------------------------------------------
assert.equal(Core.parseResearchView(''), null);
assert.deepEqual(Core.parseResearchView('?research_view=579.5,358.7,120.0,100.0'), { x: 579.5, y: 358.7, w: 120, h: 100 });
assert.deepEqual(Core.parseResearchView('?research_view=-12,0,50,1'), { x: -12, y: 0, w: 50, h: 1 });
for (const bad of ['1,2,3', '1,2,3,4,5', 'a,2,300,200', '1e2,2,300,200', '1,2,49.9,200', '1,2,1300.1,200', '1,2,300,0', '1,2,300,-5', '6000,2,300,200', ' 1,2,300,200', '1,,300,200', 'NaN,2,300,200']) {
  assert.throws(() => Core.parseResearchView(`?research_view=${encodeURIComponent(bad)}`), /research_view/, bad);
}
assert.throws(() => Core.parseResearchView('?research_view=1,2,300,200&research_view=1,2,300,200'), /once/, 'research_view twice');
assert.equal(Core.formatResearchView({ x: 579.47368, y: 358.7398, w: 120, h: 100 }), '579.5,358.7,120.0,100.0');
assert.equal(Core.formatResearchView({ x: -0.04, y: 0, w: 50, h: 1 }), '0.0,0.0,50.0,1.0');
assert.throws(() => Core.formatResearchView({ w: 1000 }), /finite/);
const round = Core.parseResearchView(`?research_view=${Core.formatResearchView({ x: 350, y: 215, w: 500, h: 420 })}`);
assert.deepEqual(round, { x: 350, y: 215, w: 500, h: 420 });
pass('research_view parse (2 valid, 12 invalid), format rounding and -0, round trip');

// ---- flags -----------------------------------------------------------------
assert.deepEqual(Core.parseSceneFlags(''), { layerVisible: true, viewLock: true, selected: null });
assert.deepEqual(Core.parseSceneFlags('?research_visible=0&research_view_lock=0&research_provenance=p.json&research_selected=hh1938-v3-breach-0611'), { layerVisible: false, viewLock: false, selected: 'hh1938-v3-breach-0611' });
for (const bad of ['research_visible=1', 'research_visible=', 'research_visible=0&research_visible=0', 'research_view_lock=off', 'research_provenance=p.json&research_selected=a%20b', 'research_provenance=p.json&research_selected=a&research_selected=b', 'research_selected=hh1938-v3-breach-0611']) {
  assert.throws(() => Core.parseSceneFlags(`?${bad}`), /research_/, bad);
}
pass('scene flags: defaults, all set, 7 malformed refused (incl. selected without provenance)');

// ---- year boundaries on the real P1 data (B 图 v3) -------------------------
const visibleCount = (year, date) => Core.computeVisible(v3, year, date).length;
assert.deepEqual([1937, 1938, 1939].map((year) => visibleCount(year)), [0, 15, 0]);
assert.deepEqual([1937, 1938, 1939].map((year) => visibleCount(year, '1938-06-14')), [0, 7, 0]);
assert.deepEqual([1946, 1947, 1948].map((year) => visibleCount(year)), [0, 0, 0], 'v3 has no 1947/1948 features; boundary there is untested by data');
pass('year boundaries on v3: 1937/1938/1939 = 0/15/0 (06-14: 0/7/0); 1946–1948 = 0 (no data)');

// ---- scene build / validate / compare --------------------------------------
const query = new URLSearchParams({ year: '1938', lang: 'en', research: V3, research_sources: SOURCES, research_date: '1938-06-14', research_provenance: PROV, research_view: '579.5,358.7,120.0,100.0', research_selected: 'hh1938-v3-breach-0611' }).toString();
const loaded = {
  dataset: { path: V3, bytes: read(V3), json: v3 },
  sources: { path: SOURCES, bytes: read(SOURCES) },
  legacy_inventory: { path: Core.INVENTORY_PATH, bytes: read(Core.INVENTORY_PATH) },
  provenance: { path: PROV, bytes: read(PROV) },
};
const scripts = SCRIPTS.map((rel) => ({ path: rel, bytes: read(rel) }));
const scene = Core.buildScene({ query, loaded, scripts, upstreamAssets: ['js/app.js?v=test'], createdAt: '2027-01-02T05:00:00.000Z' });
assert.deepEqual(Core.validateScene(scene), []);
assert.deepEqual(scene.state, { year: 1938, lang: 'en', research_date: '1938-06-14', view: { x: 579.5, y: 358.7, w: 120, h: 100 }, view_lock: true, layer_visible: true, selected: 'hh1938-v3-breach-0611' });
assert.deepEqual(scene.data.map((entry) => entry.role), ['dataset', 'sources', 'legacy_inventory', 'provenance']);
const dataEntry = scene.data[0];
assert.equal(dataEntry.sha256, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, V3))).digest('hex'));
assert.equal(dataEntry.dataset_id, v3.meta.dataset_id);
assert.equal(dataEntry.dataset_revision, v3.meta.dataset_revision);
assert.equal(scene.data[3].sha256.slice(0, 12), '83805b9b2588', 'provenance hash equals the accepted provenance record');
assert.equal(scene.code.kind, 'resource_sha256');
assert.match(scene.code.note, /不是 git 版本/);
assert.throws(() => Core.buildScene({ query, loaded: { ...loaded, provenance: undefined }, scripts, createdAt: scene.created_at }), /provenance/);
assert.throws(() => Core.buildScene({ query, loaded: { ...loaded, dataset: { ...loaded.dataset, path: 'other.geojson' } }, scripts, createdAt: scene.created_at }), /dataset loaded from/);
assert.throws(() => Core.buildScene({ query: query.replace(/&research_view=[^&]+/, ''), loaded, scripts, createdAt: scene.created_at }), /research_view/);
assert.throws(() => Core.buildScene({ query, loaded, scripts: [], createdAt: scene.created_at }), /script/);
pass('buildScene on real v3 files: valid, state from query, 4 data roles, sha256 = node:crypto, provenance 83805b9b…, 4 refusals');

// Each mutation must make validateScene fail (a mutation it lets through is a hole).
const clone = () => JSON.parse(JSON.stringify(scene));
const mutations = [
  ['unknown top key', (s) => { s.extra = 1; }, /unknown key extra/],
  ['missing code', (s) => { delete s.code; }, /missing code/],
  ['wrong format', (s) => { s.scene_format = 'x'; }, /scene_format/],
  ['wrong version', (s) => { s.scene_version = '0.2.0'; }, /scene_version/],
  ['bad created_at', (s) => { s.created_at = '2027-01-02'; }, /created_at/],
  ['state year edited', (s) => { s.state.year = 1939; }, /state does not match query/],
  ['state view edited', (s) => { s.state.view.w = 121; }, /state does not match query/],
  ['state selected edited', (s) => { s.state.selected = null; }, /state does not match query/],
  ['state extra key', (s) => { s.state.zoom = 2; }, /unknown key zoom/],
  ['query drops view', (s) => { s.query = s.query.replace(/&research_view=[^&]+/, ''); }, /research_view/],
  ['query absolute path', (s) => { s.query = s.query.replace(/research=[^&]+/, 'research=https%3A%2F%2Fevil.test%2Fa.geojson'); }, /repository-relative/],
  ['data path differs', (s) => { s.data[1].path = 'other.json'; }, /does not match query/],
  ['data role missing', (s) => { s.data.pop(); }, /missing provenance/],
  ['data role twice', (s) => { s.data.push({ ...s.data[1] }); }, /listed twice/],
  ['data bad sha', (s) => { s.data[0].sha256 = 'ABC'; }, /sha256 must be 64/],
  ['data extra key', (s) => { s.data[1].stage = 'x'; }, /unknown key stage/],
  ['script bad path', (s) => { s.code.scripts[0].path = '../x.js'; }, /repository-relative/],
  ['script bad sha', (s) => { s.code.scripts[0].sha256 = '0'; }, /sha256/],
  ['no scripts', (s) => { s.code.scripts = []; }, /non-empty/],
  ['code kind', (s) => { s.code.kind = 'git'; }, /resource_sha256/],
  // P1-S acceptance F3.
  ['script list missing one', (s) => { s.code.scripts.pop(); }, /must list exactly/],
  ['script list extra one', (s) => { s.code.scripts.push({ ...s.code.scripts[0], path: 'js/sam/extra.js' }); }, /must list exactly/],
  ['script list reordered', (s) => { s.code.scripts.reverse(); }, /must list exactly/],
  ['script bytes not integer', (s) => { s.code.scripts[0].bytes = '12'; }, /bytes must be/],
  ['dataset revision empty', (s) => { s.data[0].dataset_revision = ''; }, /dataset_revision must be/],
  ['dataset stage missing', (s) => { delete s.data[0].stage; }, /missing stage|stage must be/],
];
for (const [label, mutate, expected] of mutations) {
  const copy = clone(); mutate(copy);
  const errors = Core.validateScene(copy);
  assert.ok(errors.some((message) => expected.test(message)), `${label}: ${errors.join(' | ')}`);
}
assert.deepEqual(Core.validateScene(null), ['scene must be a JSON object']);
assert.deepEqual(Core.validateScene([]), ['scene must be a JSON object']);
pass(`validateScene catches ${mutations.length}/${mutations.length} mutations + non-objects`);

const current = { data: Object.fromEntries(Object.entries(loaded).map(([role, item]) => [role, item.bytes])), scripts: Object.fromEntries(scripts.map((item) => [item.path, item.bytes])) };
assert.deepEqual(Core.compareScene(scene, current), { dataErrors: [], codeNotes: [] });
const drifted = { ...current, data: { ...current.data, dataset: Uint8Array.from(current.data.dataset, (byte, index) => (index === 10 ? byte ^ 1 : byte)) } };
assert.match(Core.compareScene(scene, drifted).dataErrors.join(), /^dataset .* sha256 记录 /);
const missing = { ...current, data: { ...current.data, provenance: undefined } };
assert.match(Core.compareScene(scene, missing).dataErrors.join(), /provenance .* 取不到/);
const newCode = { ...current, scripts: { ...current.scripts, 'js/sam/research_layer.js': new TextEncoder().encode('// newer') } };
const codeResult = Core.compareScene(scene, newCode);
assert.deepEqual(codeResult.dataErrors, []);
assert.match(codeResult.codeNotes.join(), /research_layer\.js 与场景记录不同/);
// F3: the version fields and byte counts are checked against the bytes fetched now.
const edited = (mutate) => { const copy = clone(); mutate(copy); assert.deepEqual(Core.validateScene(copy), [], 'still well formed'); return Core.compareScene(copy, current); };
assert.match(edited((s) => { s.data[0].dataset_revision = 'r0'; }).dataErrors.join(), /dataset_revision 记录 r0 现在 r1-2026-11-10/);
assert.match(edited((s) => { s.data[0].stage = 'accepted'; }).dataErrors.join(), /stage 记录 accepted 现在 draft/);
assert.match(edited((s) => { s.data[0].dataset_id = 'other'; }).dataErrors.join(), /dataset_id 记录 other/);
assert.match(edited((s) => { s.data[2].bytes += 1; }).dataErrors.join(), /legacy_inventory .* 字节数 记录 \d+ 现在 \d+/);
const scriptBytes = edited((s) => { s.code.scripts[1].bytes += 1; });
assert.deepEqual(scriptBytes.dataErrors, []);
assert.match(scriptBytes.codeNotes.join(), /legacy_fingerprint\.js 与场景记录不同/);
pass('compareScene: identical bytes clean; one flipped byte and a missing file refuse; newer script only noted; F3 revision/stage/id/bytes refuse, script bytes noted');

// ---- browser glue in a fake DOM --------------------------------------------
function node(name) {
  const value = {
    name, attributes: {}, children: [], style: {}, parentNode: null, listeners: {},
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    append(...children) { children.forEach((child) => (typeof child === 'string' ? this.children.push(child) : this.appendChild(child))); },
    replaceChildren(...children) { this.children = []; children.forEach((child) => this.appendChild(child)); },
    setAttribute(key, v) { this.attributes[key] = String(v); },
    addEventListener(type, callback) { this.listeners[type] = callback; },
    querySelectorAll() { return []; },
  };
  return value;
}
const all = (item) => [item].concat(...(item.children || []).filter((child) => typeof child === 'object').map(all));

function harness(search, { prototypeOverrides = {} } = {}) {
  const errors = [];
  const docListeners = {};
  const hitShape = { getAttribute: (key) => (key === 'data-hit-for' ? 'hh1938-v3-breach-0611' : null) };
  hitShape.closest = () => hitShape;
  const document = { head: node('head'), body: node('body'), createElement: (name) => node(name), createElementNS: (_ns, name) => node(name),
    addEventListener(type, callback, capture) { assert.equal(capture, true, `${type} listens in the capture phase`); docListeners[type] = callback; },
    elementsFromPoint: () => [hitShape] };
  const clock = { t: 0 };
  const svg = node('svg'); svg.querySelector = (selector) => svg.children.find((child) => selector === '#grp-sam-research' && child.id === 'grp-sam-research') || null;
  const riverParent = node('river-parent');
  riverParent.insertBefore = (child) => { child.getScreenCTM = () => ({ a: 1, b: 0, c: 0, d: 1 }); child.parentNode = riverParent; svg.appendChild(child); return child; };
  const rivers = node('rivers'); rivers.ownerSVGElement = svg; rivers.parentNode = riverParent;
  function Controller() {}
  const calls = [];
  Object.assign(Controller.prototype, {
    _urlStateParams() { return new URLSearchParams(`year=${this.year}`); },
    _hydroMask() { return 'legacy'; },
    _buildTerrainRivers() { this.activeHydroMask = this._hydroMask(this.year); },
    _rescaleSvgTypography() {},
    _finishCameraMotion() { calls.push('finish'); },
    _scheduleUrlSync() { calls.push('sync'); },
    _writeUrlState() { calls.push('write'); },
    _applyCamera() { calls.push('apply'); },
    _cancelCameraAnimation() { calls.push('cancel'); },
    _animateCameraTo(target) { this.camera = { ...target, zoom: 1000 / target.w }; calls.push('animate'); },
    _frameMilestoneAnchors() { this._animateCameraTo({ x: 1, y: 2, w: 300, h: 200 }); return true; },
    stepTimelineNode(dir) { this.year += dir; this._animateCameraTo({ x: 9, y: 9, w: 400, h: 300 }); },
  }, prototypeOverrides);
  const hydroData = { rivers: [], lakes: [], labels: [] };
  const dispatched = [];
  const mapSvgNode = { contains: () => true, dispatchEvent: (event) => { dispatched.push(event.type); return true; } };
  const app = Object.assign(Object.create(Controller.prototype), { year: 1938, camera: { x: 350, y: 215, w: 500, h: 420, zoom: 2 }, hydroData, grpRivers: rivers, projector: { toScreen: (x, y) => [x, y] }, _urlSyncArmed: true, svg: mapSvgNode, longPressTriggered: false });
  const files = { [V3]: v3, [SOURCES]: JSON.parse(fs.readFileSync(path.join(root, SOURCES), 'utf8')), [Core.INVENTORY_PATH]: JSON.parse(fs.readFileSync(path.join(root, Core.INVENTORY_PATH), 'utf8')), [PROV]: JSON.parse(fs.readFileSync(path.join(root, PROV), 'utf8')) };
  const window = {
    location: { search, href: `https://example.test/atlas/${search}`, pathname: '/atlas/' }, innerWidth: 1280, innerHeight: 800,
    HistoricalAtlasController: Controller, atlasApp: app, HYDRO_DATA: loadHydro(),
    SamResearchLayerCore: Core, SamResearchContract: Contract, SamLegacyFingerprint: LegacyFingerprint,
    addEventListener() {},
    PointerEvent: function PointerEvent(type, init) { this.type = type; Object.assign(this, init); },
  };
  app.hydroData = window.HYDRO_DATA;
  const fetchFile = async (url) => {
    const rel = new URL(url).pathname.replace(/^\/atlas\//, '');
    const bytes = read(rel);
    return { ok: true, url, json: async () => JSON.parse(Buffer.from(bytes).toString('utf8')), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  void files;
  const context = { performance: { now: () => clock.t }, window, document, URL, URLSearchParams, Map, Set, Symbol, Promise, TextDecoder, TextEncoder, console: { error: (...args) => errors.push(args.map((v) => (typeof v === 'object' ? JSON.stringify(v) : v)).join(' ')) }, fetch: fetchFile };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/sam/research_layer.js'), 'utf8'), context, { filename: 'research_layer.js' });
  const panel = () => document.body.children.find((child) => child.id === 'sam-research-layer-status');
  // One pointer press on the research shape: down at t, up after `hold` ms.
  const press = (pointerType, hold, { longPressTriggered = false, move = 0 } = {}) => {
    clock.t += 1000;
    docListeners.pointerdown({ target: hitShape, isPrimary: true, clientX: 100, clientY: 100, pointerId: 1, pointerType });
    clock.t += hold;
    app.longPressTriggered = longPressTriggered;
    let stopped = false;
    docListeners.pointerup({ pointerId: 1, pointerType, clientX: 100 + move, clientY: 100, stopPropagation() { stopped = true; } });
    app.longPressTriggered = false;
    return stopped;
  };
  const selectedNow = () => app._urlStateParams().get('research_selected');
  const closeSelection = () => { const close = all(panel()).find((item) => item.name === 'button' && item.textContent === '关闭出处'); if (close) close.listeners.click(); };
  return { app, Controller, document, errors, calls, panel, window, press, selectedNow, closeSelection, dispatched };
}
function loadHydro() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'fixtures/china_geo_data_dda2fd2.js'), 'utf8'), sandbox, { filename: 'china_geo_data.js' });
  return sandbox.window.HYDRO_DATA;
}
const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
const BASE = `?year=1938&research=${V3}&research_sources=${SOURCES}&research_date=1938-06-14&research_provenance=${PROV}`;

(async () => {
  // restored view is applied at install (atlasApp already booted) and written back
  {
    const h = harness(`${BASE}&research_view=579.5,358.7,120.0,100.0`);
    assert.deepEqual({ x: h.app.camera.x, y: h.app.camera.y, w: h.app.camera.w, h: h.app.camera.h }, { x: 579.5, y: 358.7, w: 120, h: 100 });
    assert.ok(h.calls.indexOf('cancel') < h.calls.indexOf('apply') && h.calls.includes('write'), h.calls.join());
    assert.equal(h.app._urlStateParams().get('research_view'), '579.5,358.7,120.0,100.0');
    assert.equal(h.app._urlStateParams().has('research_visible'), false);
    assert.equal(h.app._urlStateParams().has('research_view_lock'), false);
    await flush();
    assert.equal(h.errors.length, 0, h.errors.join('\n'));
    // view lock on (default): stepping and milestone framing leave the camera alone
    h.app.stepTimelineNode(1);
    assert.equal(h.app.year, 1939);
    assert.equal(h.app.camera.w, 120);
    assert.equal(h.app._frameMilestoneAnchors(), false);
    assert.equal(h.app.camera.w, 120);
    // outside a timeline step, camera animation (e.g. search flight) still works
    h.app._animateCameraTo({ x: 5, y: 5, w: 200, h: 150 });
    assert.equal(h.app.camera.w, 200);
    // a settled camera motion schedules a URL sync
    const before = h.calls.filter((c) => c === 'sync').length;
    h.app._finishCameraMotion();
    assert.equal(h.calls.filter((c) => c === 'sync').length, before + 1);
    // panel toggles write the flags
    const inputs = all(h.panel()).filter((item) => item.name === 'input' && item.type === 'checkbox');
    assert.equal(inputs.length, 2, 'layer and view-lock checkboxes');
    inputs[0].checked = false; inputs[0].listeners.change();
    const lock = all(h.panel()).filter((item) => item.name === 'input' && item.type === 'checkbox')[1];
    lock.checked = false; lock.listeners.change();
    const params = h.app._urlStateParams();
    assert.equal(params.get('research_visible'), '0');
    assert.equal(params.get('research_view_lock'), '0');
    h.app.stepTimelineNode(-1);
    assert.equal(h.app.camera.w, 400, 'lock off: upstream re-framing is back');
    const buttons = all(h.panel()).filter((item) => item.name === 'button').map((item) => item.textContent);
    assert.ok(buttons.includes('导出场景') && buttons.includes('读回场景') && buttons.includes('收起'), buttons.join());
  }
  pass('glue: research_view applied at boot and written back; lock keeps camera on step/framing, not on other flights; settle syncs URL; toggles write flags; lock off restores re-framing; scene buttons');

  // restored selection, and a selection that does not exist
  {
    const h = harness(`${BASE}&research_view=579.5,358.7,120.0,100.0&research_selected=hh1938-v3-breach-0611`);
    assert.equal(h.app._urlStateParams().get('research_selected'), 'hh1938-v3-breach-0611', 'kept while loading');
    await flush();
    const box = all(h.panel()).find((item) => item.className === 'sam-provenance');
    assert.match(all(box).map((item) => item.textContent || '').join('\n'), /出处 hh1938-v3-breach-0611/);
    const missing = harness(`${BASE}&research_view=579.5,358.7,120.0,100.0&research_selected=hh1938-nope`);
    await flush();
    assert.match(all(missing.panel()).map((item) => item.textContent || '').join('\n'), /场景里选中的要素 hh1938-nope 不在当前数据或出处清单里/);
    assert.equal(missing.app._urlStateParams().has('research_selected'), false);
    assert.ok(missing.calls.lastIndexOf('write') > missing.calls.indexOf('write'), 'URL rewritten right after the unknown id is dropped');
  }
  pass('glue: research_selected restored after load; unknown id reported and dropped from URL');

  // F1 (Sam「都照建议」): tap selects the research shape, a touch long press is left to upstream
  {
    const h = harness(`${BASE}&research_view=579.5,358.7,120.0,100.0`);
    await flush();
    assert.equal(h.press('touch', 80), true, 'short tap is taken from upstream');
    assert.equal(h.selectedNow(), 'hh1938-v3-breach-0611');
    assert.deepEqual(h.dispatched, ['pointercancel'], 'upstream gets a pointercancel instead');
    h.closeSelection();
    assert.equal(h.selectedNow(), null);
    assert.equal(h.press('touch', 900), false, 'long press 900 ms is not taken');
    assert.equal(h.selectedNow(), null, 'long press does not select');
    assert.equal(h.press('touch', 450), false, 'at the 450 ms guard it is left to upstream');
    assert.equal(h.press('touch', 200, { longPressTriggered: true }), false, 'upstream long press already fired');
    assert.equal(h.selectedNow(), null);
    assert.equal(h.press('touch', 80, { move: 10 }), false, 'a drag is not a tap');
    assert.equal(h.press('mouse', 900), true, 'mouse has no upstream long press: a slow click still selects');
    assert.equal(h.selectedNow(), 'hh1938-v3-breach-0611');
    assert.deepEqual(h.dispatched, ['pointercancel', 'pointercancel']);
  }
  pass('glue F1: touch tap selects (upstream gets pointercancel); touch hold ≥450 ms or after upstream long press, and drags, are left to upstream; slow mouse click selects');

  // lock covers year changes only: person journeys and custom routes move with the story
  {
    const h = harness(`${BASE}&research_view=579.5,358.7,120.0,100.0`);
    h.app.activePerson = { profiles: [] };
    h.app.stepTimelineNode(1);
    assert.equal(h.app.camera.w, 400, 'person stepping re-frames as upstream');
    h.app.activePerson = null; h.app.activeCustomRoute = { stops: [] };
    h.app.camera = { x: 579.5, y: 358.7, w: 120, h: 100, zoom: 1000 / 120 };
    h.app.stepTimelineNode(1);
    assert.equal(h.app.camera.w, 400, 'custom route stepping re-frames as upstream');
    h.app.activeCustomRoute = null;
    h.app.camera = { x: 579.5, y: 358.7, w: 120, h: 100, zoom: 1000 / 120 };
    h.app.stepTimelineNode(1);
    assert.equal(h.app.camera.w, 120, 'plain year step stays locked');
  }
  pass('glue: view lock only for year changes, not person or custom-route stepping');

  // malformed view/flags fail closed with a visible configuration error, URL untouched
  for (const bad of ['&research_view=1,2,3', '&research_view=1,2,10,10', '&research_view=1,2,300,200&research_view=1,2,300,200', '&research_visible=1', '&research_view_lock=no']) {
    const h = harness(BASE + bad);
    assert.ok(h.errors.some((message) => message.includes('配置错误')), bad);
    assert.equal(h.app._urlStateParams().toString(), 'year=1938', `${bad}: no research wrapper`);
  }
  pass('glue: 5 malformed view/flag params -> 配置错误, no wrapper');

  // missing camera/timeline methods -> incompatible, nothing wrapped
  {
    const h = harness(BASE, { prototypeOverrides: { stepTimelineNode: undefined } });
    assert.ok(h.errors.some((message) => message.includes('与当前上游版本不兼容')));
    assert.equal(h.app._urlStateParams().toString(), 'year=1938');
  }
  pass('glue: upstream without stepTimelineNode -> 与当前上游版本不兼容');

  process.stdout.write(`research_scene.test.js: ${passed} groups passed\n`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
