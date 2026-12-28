// Extra probes for the R-1/R-2 checks added in 6e34c87. Usage: node probe2.js <repo-copy-root>
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const root = process.argv[2]; const MAN = path.join(root, 'data/sam/huanghe1938/provenance_v3.json'); const DATA = path.join(root, 'data/sam/huanghe1938/huanghe1938_bmap_v3.geojson');
const orig = fs.readFileSync(MAN);
function run() { try { execFileSync('node', [path.join(root, 'scripts/sam/check_provenance.js'), '--provenance', MAN, '--data', DATA], { stdio: 'pipe' }); return [0, '']; } catch (e) { return [e.status, [...new Set(String(e.stdout).split('\n').filter((l) => l.startsWith('ERROR')).map((l) => l.split(' ')[1]))].join(',')]; } }
function probe(name, expectFail, fn) { const m = JSON.parse(orig); fn(m); fs.writeFileSync(MAN, JSON.stringify(m, null, 2)); const [code, codes] = run(); fs.writeFileSync(MAN, orig); console.log(`${(code !== 0) === expectFail ? 'as-expected' : 'UNEXPECTED'} exit=${code} ${name} :: ${codes || 'PROVENANCE OK'}`); }
const pt = (m, n) => m.gcp_sets['bmap-r2-dedup'].points.find((p) => p.name === n);
probe('locator y off by 0.1 px', true, (m) => { m.features[0].locators[0].y += 0.1; });
probe('locator moved to another position written in the same claim (allowed)', false, (m) => { const l = m.features[0].locators; [l[0].x, l[0].y, l[1].x, l[1].y] = [l[1].x, l[1].y, l[0].x, l[0].y]; });
probe('recheck honest mismatch (wikidata moved 40 km, verdict mismatch, diff recomputed)', false, (m) => { const v = pt(m, '崔橋').wikidata_recheck.value; v.wikidata_lat += 0.36; const R = 6371008.8, r = (d) => d * Math.PI / 180; const h = Math.sin(r(v.wikidata_lat - v.repo_lat) / 2) ** 2 + Math.cos(r(v.repo_lat)) * Math.cos(r(v.wikidata_lat)) * Math.sin(r(v.wikidata_lon - v.repo_lon) / 2) ** 2; v.diff_m = Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10; v.verdict = 'mismatch'; });
probe('recheck evidence url points to another QID', true, (m) => { pt(m, '崔橋').wikidata_recheck.evidence[0].url = 'https://www.wikidata.org/wiki/Q208471'; });
probe('recheck extra key in value', true, (m) => { pt(m, '崔橋').wikidata_recheck.value.note = 'x'; });
probe('recheck lastrevid as string', true, (m) => { pt(m, '崔橋').wikidata_recheck.value.lastrevid = 'latest'; });
probe('recheck verdict mismatch while distance small', true, (m) => { pt(m, '崔橋').wikidata_recheck.value.verdict = 'mismatch'; });
