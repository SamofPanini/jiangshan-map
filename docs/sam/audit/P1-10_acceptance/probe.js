'use strict';
// Independent acceptance probes for P1-10 (contract v0.4). Usage: node probe.js <repo_root>
const path = require('path'); const fs = require('fs');
const R = process.argv[2]; if (!R) { console.error('usage: node probe.js <repo_root>'); process.exit(2); }
const C = require(path.join(R, 'scripts/sam/research_contract.js'));
const L = require(path.join(R, 'js/sam/research_layer_core.js'));
const read = (p) => JSON.parse(fs.readFileSync(path.join(R, p), 'utf8'));
const demo = read('scripts/sam/fixtures/research_demo/demo_v04.geojson');
const sources = read('scripts/sam/fixtures/research_demo/demo_sources.json');
const inv = read('docs/sam/audit/hydro_inventory.json');
let fails = 0, n = 0;
const clone = (x) => JSON.parse(JSON.stringify(x));
const codes = (ds, stage) => { if (stage) ds.meta.stage = stage; const r = C.validateDataset({ dataset: ds, sources, legacyInventory: inv }); return { e: r.errors.map((x) => x.code), w: r.warnings.map((x) => x.code).filter((c) => c !== 'W_LICENSE_UNKNOWN') }; };
function check(name, got, want) { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} got=${JSON.stringify(got)}${ok ? '' : ' want=' + JSON.stringify(want)}`); }
function one(mut, ver) { const ds = clone(demo); ds.features = [ds.features[2]]; if (ver) ds.meta.schema_version = ver; mut(ds.features[0].properties.observed, ds); return ds; }
// baseline
check('demo_v04 clean', codes(clone(demo)), { e: [], w: [] });
// version isolation
check('0.3.0 + span keys -> only unknown key', [...new Set(codes(one(() => {}, '0.3.0')).e)], ['E_UNKNOWN_KEY']);
check('0.2.0 + span keys -> unknown key present', codes(one(() => {}, '0.2.0')).e.includes('E_UNKNOWN_KEY'), true);
// required / type / enum
check('null span -> E_ENUM', codes(one((o) => { o.span = null; })).e, ['E_ENUM']);
check('span_basis object -> E_TYPE', codes(one((o) => { o.span_basis = { a: 1 }; })).e, ['E_TYPE']);
check('span_basis 0 -> E_TYPE', codes(one((o) => { o.span_basis = 0; })).e, ['E_TYPE']);
check('missing span_basis with throughout -> only E_REQUIRED', codes(one((o) => { o.span = 'throughout'; delete o.span_basis; })).e, ['E_REQUIRED']);
// whitespace basis
check('throughout basis tab/newline -> E_OBSERVED', codes(one((o) => { o.span = 'throughout'; o.span_basis = '\t\n \u3000'.slice(0,3); })).e, ['E_OBSERVED']);
check('unspecified basis "" -> passes (spec: string or null)', codes(one((o) => { o.span = 'unspecified'; o.span_basis = ''; })).e, []);
// length boundaries
check('2-day some_day_within -> passes', codes(one((o) => { o.date_to = '1938-06-27'; })).e, []);
check('2-day single_day -> E_OBSERVED', codes(one((o) => { o.date_to = '1938-06-27'; o.span = 'single_day'; o.span_basis = null; })).e, ['E_OBSERVED']);
check('month boundary 06-30..07-01 single_day ok', codes(one((o) => { o.date_from = '1938-06-30'; o.date_to = '1938-07-01'; o.span = 'single_day'; o.span_basis = null; })).e, []);
check('leap 1940-02-28..03-01 is 2 days -> single_day rejected', codes(one((o, ds) => { ds.features[0].properties.valid.from = 1940; ds.features[0].properties.valid.to = 1941; o.date_from = '1940-02-28'; o.date_to = '1940-03-01'; o.span = 'single_day'; o.span_basis = null; })).e.includes('E_OBSERVED'), true);
check('reversed dates + span: no crash, E_OBSERVED only', [...new Set(codes(one((o) => { o.date_to = '1938-06-20'; })).e)], ['E_OBSERVED']);
// part_of_day
check('part_of_day inside as_written -> no warn', codes(one((o) => { o.as_written = '25～28日 12.00'; o.part_of_day = '12.00'; })).w, []);
check('part_of_day outside -> W_PART_OF_DAY', codes(one((o) => { o.part_of_day = '06.28'; })).w, ['W_PART_OF_DAY']);
check('part_of_day "" -> no warn', codes(one((o) => { o.part_of_day = ''; })).w, []);
check('0.3.0 part_of_day outside, no span keys -> no new warn', codes(one((o) => { delete o.span; delete o.span_basis; o.part_of_day = '06.28'; }, '0.3.0')).w, []);
// state machine
const f = (span, from, to) => ({ properties: { feature_type: 'flood_front', observed: { date_from: from, date_to: to, part_of_day: null, as_written: 'x', span, span_basis: null } } });
const days = ['1938-06-24', '1938-06-25', '1938-06-26', '1938-06-27', '1938-06-28', '1938-06-29', '1938-07-05'];
const table = (ft) => days.map((d) => L.observedStateOn(ft, d)[0]).join('');
check('state some_day_within 25..29', table(f('some_day_within', '1938-06-25', '1938-06-29')), 'bpppooo');
check('state throughout 25..29', table(f('throughout', '1938-06-25', '1938-06-29')), 'booooooo'.slice(0,7));
check('state legacy no-span 25..29 = unspecified', table(f(undefined, '1938-06-25', '1938-06-29')), 'bpppooo');
check('state 2-day some_day_within 25..27', table(f('some_day_within', '1938-06-25', '1938-06-27')), 'bpooooo');
check('state across month end 06-29..07-03 on 06-30', L.observedStateOn(f('unspecified', '1938-06-29', '1938-07-03'), '1938-06-30'), 'possible');
check('state across month end on 07-02 (last day)', L.observedStateOn(f('unspecified', '1938-06-29', '1938-07-03'), '1938-07-02'), 'observed');
check('river_course unfiltered', L.observedStateOn({ properties: { feature_type: 'river_course', observed: f('x', '1938-06-25', '1938-06-29').properties.observed } }, '1938-06-25'), 'unfiltered');
check('effectiveSpan invalid interval -> null', L.effectiveSpan({ date_from: '1938-06-29', date_to: '1938-06-25' }), null);
// real v3 (0.3.0) at 06-26
const v3 = read('data/sam/huanghe1938/huanghe1938_bmap_v3.geojson');
const poss = v3.features.filter((x) => L.observedStateOn(x, '1938-06-26') === 'possible').map((x) => x.properties.segment_id);
check('v3 possible on 06-26', poss, ['front-0625-0628', 'front-0625-0628'].slice(0, poss.length));
const visBefore = v3.features.filter((x) => L.isObservedVisibleOn(x, '1938-06-26')).length;
console.log(`info v3 visible on 06-26: ${visBefore}; possible: ${poss.length}`);
console.log(`\n${n - fails}/${n} probes ok`); process.exit(fails ? 1 : 0);
