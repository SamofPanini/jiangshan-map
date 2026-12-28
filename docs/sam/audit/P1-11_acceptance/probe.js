// Acceptance probes for check_provenance.js (P1-11). Usage: node probe.js <repo-copy-root>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = process.argv[2];
if (!root) { console.error('need repo copy root'); process.exit(2); }
const MAN = 'data/sam/huanghe1938/provenance_v3.json';
const DATA = 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson';
const abs = (p) => path.join(root, p);
const orig = new Map();
function save(p) { if (!orig.has(p)) orig.set(p, fs.readFileSync(abs(p))); }
function restore() { for (const [p, b] of orig) fs.writeFileSync(abs(p), b); orig.clear(); }
function editJson(p, fn) { save(p); const v = JSON.parse(fs.readFileSync(abs(p), 'utf8')); fn(v); fs.writeFileSync(abs(p), JSON.stringify(v, null, 2) + '\n'); }
function editText(p, fn) { save(p); fs.writeFileSync(abs(p), fn(fs.readFileSync(abs(p), 'utf8'))); }
function run(extra = []) {
  try { const out = execFileSync('node', [abs('scripts/sam/check_provenance.js'), '--provenance', abs(MAN), '--data', abs(DATA), ...extra], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return { code: 0, out }; }
  catch (e) { return { code: e.status, out: (e.stdout || '') + (e.stderr || '') }; }
}
const codes = (out) => [...new Set(out.split('\n').filter((l) => l.startsWith('ERROR ')).map((l) => l.split(' ')[1]))].join(',');
const results = [];
function probe(name, expectFail, mutate, extra) {
  mutate();
  const r = run(extra);
  restore();
  const failed = r.code !== 0;
  const verdict = failed === expectFail ? 'as-expected' : (expectFail ? 'FAIL-OPEN' : 'FALSE-ALARM');
  results.push({ name, expect: expectFail ? 'reject' : 'accept', exit: r.code, codes: codes(r.out) || (r.code === 0 ? 'PROVENANCE OK' : r.out.trim().split('\n').pop()), verdict });
}
const f0 = (m) => m.features[0];
// --- structural fail-closed (should reject)
probe('baseline', false, () => {});
probe('feature L2 emptied, no gap', true, () => editJson(MAN, (m) => { f0(m).pages = []; f0(m).locators = []; }));
probe('feature L4 arbitrations emptied, no gap', true, () => editJson(MAN, (m) => { f0(m).arbitrations = []; }));
probe('feature L5 gcp_set null, no gap', true, () => editJson(MAN, (m) => { f0(m).gcp_set = null; }));
probe('arm file sha256 changed in manifest', true, () => editJson(MAN, (m) => { const a = Object.values(m.arms)[0]; a.file.sha256 = 'f'.repeat(64); }));
probe('arm file content changed on disk', true, () => editText(Object.values(JSON.parse(fs.readFileSync(abs(MAN), 'utf8')).arms)[0].file.path, (t) => t + ' '));
probe('arm file points to nonexistent path', true, () => editJson(MAN, (m) => { Object.values(m.arms)[0].file.path = 'docs/sam/audit/no_such_file.json'; }));
probe('present link path traversal ../', true, () => editJson(MAN, (m) => { Object.values(m.arms)[0].file.path = '../outside.json'; }));
probe('present link sha256 null', true, () => editJson(MAN, (m) => { Object.values(m.arms)[0].file.sha256 = null; }));
probe('not_in_repo without location', true, () => editJson(MAN, (m) => { const pg = Object.values(m.pages)[0]; delete pg.image.location; }));
probe('not_investigated fact without reason', true, () => editJson(MAN, (m) => { m.sources['src-jacar-d5-1939'].archive_ref.reason = ''; }));
probe('conflict with one candidate', true, () => editJson(MAN, (m) => { m.sources['src-jacar-d5-1939'].document_date.candidates.pop(); }));
probe('conflict picks a value', true, () => editJson(MAN, (m) => { m.sources['src-jacar-d5-1939'].document_date.value = '1939-07-07'; }));
probe('evidence anchor not in file', true, () => editJson(MAN, (m) => { m.sources['src-jacar-d5-1939'].archive.evidence[0].anchor = '此文字不存在于文件中'; }));
probe('evidence path missing file', true, () => editJson(MAN, (m) => { m.sources['src-jacar-d5-1939'].archive.evidence[0].path = 'docs/sam/audit/nope.md'; }));
probe('arbitration anchor removed from doc', true, () => editJson(MAN, (m) => { Object.values(m.arbitrations)[0].anchor = '不存在的锚'; }));
probe('data coordinate changed by 1e-9', true, () => editText(DATA, (t) => t.replace(/(\d\.\d{6})(\d)/, (s, a, b) => a + String((Number(b) + 1) % 10))));
probe('gazetteer coordinate of a GCP changed (sha re-pinned)', true, () => {
  const gz = 'data/sam/gazetteer/huanghe1938_gazetteer.json';
  editJson(gz, (g) => { const r = g.find((x) => x.name_on_map === '崔橋'); r.lat += 0.01; });
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync(abs(gz))).digest('hex');
  editJson(MAN, (m) => { m.gcp_sets['bmap-r2-dedup'].gazetteer.sha256 = sha; });
});
probe('GCP source_kind non-wikidata (gazetteer + manifest, sha re-pinned)', true, () => {
  const gz = 'data/sam/gazetteer/huanghe1938_gazetteer.json';
  editJson(gz, (g) => { g.find((x) => x.name_on_map === '崔橋').source_kind = 'manual'; });
  const sha = require('node:crypto').createHash('sha256').update(fs.readFileSync(abs(gz))).digest('hex');
  editJson(MAN, (m) => { const s = m.gcp_sets['bmap-r2-dedup']; s.gazetteer.sha256 = sha; s.points.find((p) => p.name === '崔橋').source_kind = 'manual'; });
});
probe('feature entry renamed (extra + missing)', true, () => editJson(MAN, (m) => { f0(m).feature_id = 'no-such-feature'; }));
probe('locator page not in feature pages', true, () => editJson(MAN, (m) => { f0(m).locators[0].page_id = 'D5-p99'; }));
probe('unknown top-level key', true, () => editJson(MAN, (m) => { m.extra = 1; }));
probe('licence layer page_image removed', true, () => editJson(MAN, (m) => { delete m.sources['src-jacar-d5-1939'].license.page_image; }));
probe('--require-complete on real manifest', true, () => {}, ['--require-complete']);
// --- semantic: status/value self-attested; checker cannot know (expected limits, record whether accepted)
probe('LIMIT not_investigated archive_ref relabelled present (evidence says 按标题对应)', true, () => editJson(MAN, (m) => { const f = m.sources['src-jacar-d5-1939'].archive_ref; f.status = 'present'; f.reason = null; }));
probe('LIMIT conflict date resolved to 1939-07-07 (candidates dropped)', true, () => editJson(MAN, (m) => { const f = m.sources['src-jacar-d5-1939'].document_date; f.status = 'present'; f.value = '1939-07-07'; f.reason = null; delete f.candidates; }));
probe('LIMIT wikidata_recheck diff_m=900 but verdict match', true, () => editJson(MAN, (m) => { const p = m.gcp_sets['bmap-r2-dedup'].points.find((x) => x.name === '崔橋'); p.wikidata_recheck.value.diff_m = 900; }));
probe('LIMIT wikidata_recheck repo_lat differs from gazetteer', true, () => editJson(MAN, (m) => { const p = m.gcp_sets['bmap-r2-dedup'].points.find((x) => x.name === '崔橋'); p.wikidata_recheck.value.repo_lat += 0.05; }));
probe('LIMIT wikidata_recheck qid differs from source_url', true, () => editJson(MAN, (m) => { const p = m.gcp_sets['bmap-r2-dedup'].points.find((x) => x.name === '崔橋'); p.wikidata_recheck.value.qid = 'Q208471'; }));
probe('LIMIT locator x moved by 500 px (no longer matches claim locator text)', true, () => editJson(MAN, (m) => { f0(m).locators[0].x += 500; }));
probe('LIMIT main-session-checked point relabelled recheck present with null value', true, () => editJson(MAN, (m) => { const p = m.gcp_sets['bmap-r2-dedup'].points.find((x) => x.checked_by_main_session); p.wikidata_recheck.status = 'present'; p.wikidata_recheck.reason = null; }));
probe('LIMIT reader model fact relabelled present (no local run log)', true, () => editJson(MAN, (m) => { const a = Object.values(m.arms)[0]; a.reader.status = 'present'; delete a.reader.location; a.reader.reason = null; }));
probe('LIMIT unrelated arm attached to a front feature', true, () => editJson(MAN, (m) => { const t = Object.keys(m.arms).find((k) => k.startsWith('trace14')); if (!f0(m).arms.includes(t)) f0(m).arms.push(t); }));
for (const r of results) console.log(`${r.verdict.padEnd(12)} exit=${r.exit} expect=${r.expect.padEnd(6)} ${r.name} :: ${r.codes}`);
