#!/usr/bin/env node
'use strict';

// P1-11: fail-closed checker for a sam-provenance/0.1 manifest against its dataset.
// Usage: node scripts/sam/check_provenance.js --provenance <file> --data <dataset> [--require-complete]
// Repository root is derived from --data and manifest.dataset.path; every `present` link is resolved under it.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SCHEMA = 'sam-provenance/0.1';
const USAGE = 'usage: node scripts/sam/check_provenance.js --provenance <file> --data <dataset> [--require-complete]';
const LINK_STATUSES = ['present', 'not_in_repo', 'not_investigated', 'no_access', 'known_absent'];
const FACT_STATUSES = [...LINK_STATUSES, 'conflict'];
const RINGS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];
const LICENSE_LAYERS = ['catalog', 'page_image', 'derived_geometry', 'gcp_coordinates'];
const COORD_SYSTEMS = ['page_px', 'mosaic_px'];
// GCP recheck criterion (Sam 2026-12-28, acceptance §5.4): latitude and longitude differences each <= 0.5" + 0.01",
// because the repository coordinates are mostly rounded to whole arc-seconds. diff_m is kept for reference only.
const RECHECK_MATCH_ARCSEC = 0.5 + 0.01;
const RECHECK_ARCSEC_TOLERANCE = 0.001;
const RECHECK_DIFF_TOLERANCE_M = 0.1;
const RECHECK_KEYS = ['qid', 'lastrevid', 'wikidata_lat', 'wikidata_lon', 'repo_lat', 'repo_lon', 'dlat_arcsec', 'dlon_arcsec', 'diff_m', 'verdict'];
// Identification level (Sam 2026-12-28, acceptance §5.5): what kind of present-day unit the Wikidata item is.
// It is derived from the item's P31 classes; it is not a claim that the item is the 1938 settlement.
const IDENTITY_LEVELS = ['same_settlement', 'successor_unit', 'containing_unit', 'unresolved'];
const IDENTITY_KEYS = ['level', 'item_p31', 'item_label', 'point_meaning', 'identification_source', 'spatial_error_m', 'spatial_error_reason'];
const CONTAINING_CLASSES = ['Q748149']; // prefecture-level city of China
const SUCCESSOR_CLASSES = ['Q735428', 'Q1500350', 'Q986065']; // town, township, subdistrict of China
const GCP_MISMATCH_STOP = 3;
const TOP_KEYS = ['provenance_schema', 'dataset', 'sources', 'pages', 'arms', 'arbitrations', 'gcp_sets', 'builds', 'features'];

class UsageError extends Error {}

function parseArgs(argv) {
  const out = { provenance: null, data: null, requireComplete: false };
  const seen = new Set();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (seen.has(arg)) throw new UsageError(`duplicate argument ${arg}`);
    seen.add(arg);
    if (arg === '--require-complete') { out.requireComplete = true; continue; }
    if (arg === '--provenance' || arg === '--data') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new UsageError(`${arg} needs a value`);
      out[arg === '--provenance' ? 'provenance' : 'data'] = value;
      i += 1;
      continue;
    }
    throw new UsageError(`unknown argument ${JSON.stringify(arg)}`);
  }
  if (!out.provenance) throw new UsageError('missing --provenance');
  if (!out.data) throw new UsageError('missing --data');
  return out;
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonEmpty = (value) => typeof value === 'string' && value.trim() !== '';
const isSha = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const safeRelative = (value) => typeof value === 'string' && value !== '' && !value.startsWith('/') && !value.includes('\\')
  && !/^[A-Za-z]:/.test(value) && value.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

function greatCircleMeters(lat1, lon1, lat2, lon2) {
  const rad = (degrees) => degrees * Math.PI / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

// Page-pixel positions written in a claim locator, e.g. "p06 (664.0,661.7) [...]" or "p06 注记 (842,811)".
function locatorPositions(text) {
  const out = [];
  if (typeof text !== 'string') return out;
  for (const match of text.matchAll(/(p\d{2,3})\s+(?:注记\s+)?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g)) out.push({ page: match[1], x: Number(match[2]), y: Number(match[3]) });
  return out;
}

function readJson(file, label) {
  let buffer;
  try { buffer = fs.readFileSync(file); } catch (error) { throw new UsageError(`cannot read ${label} ${file}: ${error.code || error.message}`); }
  let value;
  try { value = JSON.parse(buffer.toString('utf8')); } catch (error) { throw new UsageError(`cannot parse ${label} ${file}: ${error.message}`); }
  return { buffer, value };
}

function validate(manifest, dataset, context) {
  const errors = [];
  const stats = Object.fromEntries([...RINGS, 'license'].map((ring) => [ring, Object.fromEntries(FACT_STATUSES.map((status) => [status, 0]))]));
  const incomplete = [];
  const fileCache = new Map();
  const err = (code, pointer, message) => errors.push({ code, pointer, message });
  let root = null;

  function readRepoFile(relative) {
    if (fileCache.has(relative)) return fileCache.get(relative);
    let result = null;
    if (root !== null && safeRelative(relative)) {
      const absolute = path.join(root, ...relative.split('/'));
      try { if (fs.statSync(absolute).isFile()) result = fs.readFileSync(absolute); } catch (_error) { result = null; }
    }
    fileCache.set(relative, result);
    return result;
  }

  function strictKeys(value, pointer, required, optional = []) {
    if (!isObject(value)) { err('E_TYPE', pointer, 'must be an object'); return false; }
    for (const key of required) if (!Object.prototype.hasOwnProperty.call(value, key)) err('E_KEY_MISSING', `${pointer}/${key}`, 'required key is missing');
    for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) err('E_KEY_UNKNOWN', `${pointer}/${key}`, 'unknown key');
    return true;
  }

  function count(ring, status, pointer) {
    if (stats[ring] && Object.prototype.hasOwnProperty.call(stats[ring], status)) stats[ring][status] += 1;
    if (status === 'not_investigated' || status === 'conflict') incomplete.push({ pointer, status });
  }

  function checkLink(value, pointer, ring) {
    if (!strictKeys(value, pointer, ['path', 'sha256', 'status'], ['location', 'reason', 'note', 'anchor'])) return null;
    if (!LINK_STATUSES.includes(value.status)) { err('E_STATUS', `${pointer}/status`, `link status must be one of ${LINK_STATUSES.join(', ')}`); return null; }
    count(ring, value.status, pointer);
    if (value.sha256 !== null && !isSha(value.sha256)) err('E_SHA_FORMAT', `${pointer}/sha256`, 'sha256 must be 64 lowercase hex or null');
    if (value.status !== 'present') {
      if (!nonEmpty(value.reason)) err('E_REASON_MISSING', `${pointer}/reason`, `status ${value.status} needs a non-empty reason`);
      if (value.status === 'not_in_repo' && !nonEmpty(value.location)) err('E_LOCATION_MISSING', `${pointer}/location`, 'not_in_repo needs a location');
      if (value.path !== null && !safeRelative(value.path)) err('E_PATH', `${pointer}/path`, 'path must be repository-relative or null');
      return null;
    }
    if (!safeRelative(value.path)) { err('E_PATH', `${pointer}/path`, 'present link needs a repository-relative path without . or .. segments'); return null; }
    const buffer = readRepoFile(value.path);
    if (buffer === null) { err('E_FILE_MISSING', `${pointer}/path`, `file not found: ${value.path}`); return null; }
    if (sha256(buffer) !== value.sha256) { err('E_SHA_MISMATCH', `${pointer}/sha256`, `sha256 of ${value.path} is ${sha256(buffer)}`); return null; }
    if (Object.prototype.hasOwnProperty.call(value, 'anchor') && !(nonEmpty(value.anchor) && buffer.toString('utf8').includes(value.anchor))) err('E_ANCHOR', `${pointer}/anchor`, `anchor not found in ${value.path}`);
    return buffer;
  }

  function checkEvidence(list, pointer) {
    if (!Array.isArray(list) || list.length === 0) { err('E_EVIDENCE', pointer, 'evidence must be a non-empty array'); return; }
    list.forEach((item, index) => {
      const p = `${pointer}/${index}`;
      if (!isObject(item)) { err('E_EVIDENCE', p, 'evidence item must be an object'); return; }
      if (Object.prototype.hasOwnProperty.call(item, 'path')) {
        if (!strictKeys(item, p, ['path', 'anchor'])) return;
        if (!safeRelative(item.path)) { err('E_PATH', `${p}/path`, 'evidence path must be repository-relative'); return; }
        const buffer = readRepoFile(item.path);
        if (buffer === null) err('E_FILE_MISSING', `${p}/path`, `evidence file not found: ${item.path}`);
        else if (!(nonEmpty(item.anchor) && buffer.toString('utf8').includes(item.anchor))) err('E_ANCHOR', `${p}/anchor`, `anchor not found in ${item.path}`);
      } else if (Object.prototype.hasOwnProperty.call(item, 'url')) {
        if (!strictKeys(item, p, ['url', 'accessed'], ['note'])) return;
        if (!(typeof item.url === 'string' && /^https:\/\/[^\s]+$/.test(item.url))) err('E_EVIDENCE', `${p}/url`, 'url must be https');
        if (!(typeof item.accessed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.accessed))) err('E_EVIDENCE', `${p}/accessed`, 'accessed must be YYYY-MM-DD');
      } else if (Object.prototype.hasOwnProperty.call(item, 'command')) {
        if (!strictKeys(item, p, ['command', 'output'])) return;
        if (!nonEmpty(item.command) || !nonEmpty(item.output)) err('E_EVIDENCE', p, 'command evidence needs command and output');
      } else err('E_EVIDENCE', p, 'evidence item must have path, url or command');
    });
  }

  function checkFact(value, pointer, ring, extraRequired = []) {
    if (!strictKeys(value, pointer, ['value', 'status', 'reason', 'evidence', ...extraRequired], ['candidates', 'location', 'export_label', 'field'])) return;
    if (!FACT_STATUSES.includes(value.status)) { err('E_STATUS', `${pointer}/status`, `fact status must be one of ${FACT_STATUSES.join(', ')}`); return; }
    count(ring, value.status, pointer);
    checkEvidence(value.evidence, `${pointer}/evidence`);
    if (value.status === 'present') {
      if (value.value === null) err('E_VALUE_MISSING', `${pointer}/value`, 'present fact needs a value');
    } else if (!nonEmpty(value.reason)) err('E_REASON_MISSING', `${pointer}/reason`, `status ${value.status} needs a non-empty reason`);
    if (value.status === 'not_in_repo' && !nonEmpty(value.location)) err('E_LOCATION_MISSING', `${pointer}/location`, 'not_in_repo needs a location');
    if (value.status === 'conflict') {
      if (value.value !== null) err('E_CONFLICT', `${pointer}/value`, 'conflict must not pick a value');
      if (!Array.isArray(value.candidates) || value.candidates.length < 2) err('E_CONFLICT', `${pointer}/candidates`, 'conflict needs at least two candidates');
      else value.candidates.forEach((candidate, index) => {
        const p = `${pointer}/candidates/${index}`;
        if (!strictKeys(candidate, p, ['value', 'evidence'])) return;
        if (candidate.value === null || candidate.value === undefined || candidate.value === '') err('E_CONFLICT', `${p}/value`, 'candidate needs a value');
        checkEvidence(candidate.evidence, `${p}/evidence`);
      });
    } else if (Object.prototype.hasOwnProperty.call(value, 'candidates')) err('E_CONFLICT', `${pointer}/candidates`, 'candidates only belong to a conflict');
  }

  const logHas = (buffer, file, hash) => buffer !== null && buffer.toString('utf8').split('\n').some((line) => line.startsWith(`INPUT ${file} sha256=${hash} `));

  // Top level and dataset.
  if (!strictKeys(manifest, '', TOP_KEYS)) return { errors, stats, incomplete, root };
  if (manifest.provenance_schema !== SCHEMA) err('E_SCHEMA', '/provenance_schema', `must be ${SCHEMA}`);
  const meta = isObject(dataset) && isObject(dataset.meta) ? dataset.meta : {};
  const dataFeatures = isObject(dataset) && Array.isArray(dataset.features) ? dataset.features : null;
  if (dataFeatures === null) err('E_DATA', '/features', 'dataset has no features array');
  if (strictKeys(manifest.dataset, '/dataset', ['path', 'sha256', 'dataset_id', 'dataset_revision'])) {
    const ds = manifest.dataset;
    if (ds.sha256 !== context.dataSha) err('E_DATASET_SHA', '/dataset/sha256', `dataset sha256 is ${context.dataSha}`);
    if (ds.dataset_id !== meta.dataset_id) err('E_DATASET_ID', '/dataset/dataset_id', `dataset meta.dataset_id is ${meta.dataset_id}`);
    if (ds.dataset_revision !== meta.dataset_revision) err('E_DATASET_REVISION', '/dataset/dataset_revision', `dataset meta.dataset_revision is ${meta.dataset_revision}`);
    const suffix = safeRelative(ds.path) ? path.sep + ds.path.split('/').join(path.sep) : null;
    if (suffix === null || !context.dataReal.endsWith(suffix)) err('E_DATASET_PATH', '/dataset/path', `--data ${context.dataReal} does not end with dataset.path`);
    else root = context.dataReal.slice(0, context.dataReal.length - suffix.length) || path.sep;
  }
  const section = (key) => isObject(manifest[key]) ? manifest[key] : (err('E_TYPE', `/${key}`, 'must be an object keyed by id'), {});
  const sources = section('sources'); const pages = section('pages'); const arms = section('arms');
  const arbitrations = section('arbitrations'); const gcpSets = section('gcp_sets'); const builds = section('builds');

  // Sources (L1) and licence layers.
  const licenceLayers = new Set();
  for (const [id, source] of Object.entries(sources)) {
    const p = `/sources/${id}`;
    if (!strictKeys(source, p, ['record', 'title', 'archive', 'archive_ref', 'document_date', 'url', 'license'])) continue;
    checkLink(source.record, `${p}/record`, 'L1');
    if (!nonEmpty(source.title)) err('E_TYPE', `${p}/title`, 'title must be a non-empty string');
    for (const key of ['archive', 'archive_ref', 'document_date', 'url']) checkFact(source[key], `${p}/${key}`, 'L1');
    if (!isObject(source.license) || Object.keys(source.license).length === 0) { err('E_LICENSE', `${p}/license`, 'license must be a non-empty object'); continue; }
    for (const [layer, fact] of Object.entries(source.license)) {
      if (!LICENSE_LAYERS.includes(layer)) { err('E_LICENSE', `${p}/license/${layer}`, `unknown licence layer; expected ${LICENSE_LAYERS.join(', ')}`); continue; }
      if (licenceLayers.has(layer)) err('E_LICENSE', `${p}/license/${layer}`, 'licence layer recorded twice');
      licenceLayers.add(layer);
      checkFact(fact, `${p}/license/${layer}`, 'license', ['export_label']);
      if (isObject(fact) && !nonEmpty(fact.export_label)) err('E_LICENSE', `${p}/license/${layer}/export_label`, 'export_label must be non-empty');
    }
  }
  for (const layer of LICENSE_LAYERS) if (!licenceLayers.has(layer)) err('E_LICENSE', '/sources', `licence layer ${layer} is not recorded by any source`);

  // Pages (L2).
  for (const [id, page] of Object.entries(pages)) {
    const p = `/pages/${id}`;
    if (!strictKeys(page, p, ['source_id', 'page_no', 'image', 'recorded_in', 'render', 'same_file_check'])) continue;
    if (!Object.prototype.hasOwnProperty.call(sources, page.source_id)) err('E_REF', `${p}/source_id`, `unknown source ${page.source_id}`);
    if (!(typeof page.page_no === 'string' && /^p\d{2,3}$/.test(page.page_no))) err('E_TYPE', `${p}/page_no`, 'page_no must look like p05');
    checkLink(page.image, `${p}/image`, 'L2');
    const log = checkLink(page.recorded_in, `${p}/recorded_in`, 'L2');
    if (isObject(page.image) && log !== null && !logHas(log, page.image.path, page.image.sha256)) err('E_LOGGED_SHA', `${p}/image/sha256`, `${page.recorded_in.path} has no INPUT line for ${page.image.path} with this sha256`);
    checkFact(page.render, `${p}/render`, 'L2');
    checkFact(page.same_file_check, `${p}/same_file_check`, 'L2');
  }

  // Arms and arbitrations (L4).
  for (const [id, arm] of Object.entries(arms)) {
    const p = `/arms/${id}`;
    if (!strictKeys(arm, p, ['file', 'reader', 'prompt', 'schema'], ['input_log'])) continue;
    const file = checkLink(arm.file, `${p}/file`, 'L4');
    checkFact(arm.reader, `${p}/reader`, 'L4');
    checkLink(arm.prompt, `${p}/prompt`, 'L4');
    checkLink(arm.schema, `${p}/schema`, 'L4');
    if (Object.prototype.hasOwnProperty.call(arm, 'input_log')) {
      const log = checkLink(arm.input_log, `${p}/input_log`, 'L4');
      if (file !== null && log !== null && !logHas(log, arm.file.path, arm.file.sha256)) err('E_LOGGED_SHA', `${p}/file/sha256`, `${arm.input_log.path} has no INPUT line for ${arm.file.path} with this sha256`);
    }
  }
  for (const [id, arbitration] of Object.entries(arbitrations)) {
    const p = `/arbitrations/${id}`;
    if (!strictKeys(arbitration, p, ['doc', 'section', 'anchor', 'decides'])) continue;
    if (!isObject(arbitration.doc) || arbitration.doc.status !== 'present') err('E_ARBITRATION', `${p}/doc`, 'an arbitration must point to a present document');
    const doc = checkLink(arbitration.doc, `${p}/doc`, 'L4');
    if (!nonEmpty(arbitration.section) || !nonEmpty(arbitration.decides)) err('E_ARBITRATION', p, 'section and decides must be non-empty');
    if (doc !== null && !(nonEmpty(arbitration.anchor) && doc.toString('utf8').includes(arbitration.anchor))) err('E_ANCHOR', `${p}/anchor`, `anchor not found in ${arbitration.doc.path}`);
  }

  function checkIdentity(point, q) {
    const identity = point.identity;
    if (!isObject(identity) || !FACT_STATUSES.includes(identity.status)) return;
    const r = `${q}/identity/value`;
    const v = identity.value;
    if (!strictKeys(v, r, IDENTITY_KEYS)) return;
    if (!IDENTITY_LEVELS.includes(v.level)) { err('E_IDENTITY', `${r}/level`, `level must be one of ${IDENTITY_LEVELS.join(', ')}`); return; }
    const classes = Array.isArray(v.item_p31) && v.item_p31.every((item) => isObject(item) && typeof item.qid === 'string' && /^Q\d+$/.test(item.qid) && nonEmpty(item.label)) ? v.item_p31.map((item) => item.qid) : null;
    if (classes === null || classes.length === 0) { err('E_IDENTITY', `${r}/item_p31`, 'item_p31 must list {qid, label} classes'); return; }
    const expected = classes.some((id) => CONTAINING_CLASSES.includes(id)) ? 'containing_unit'
      : classes.every((id) => SUCCESSOR_CLASSES.includes(id)) ? 'successor_unit' : 'unresolved';
    if (v.level !== expected) err('E_IDENTITY', `${r}/level`, `P31 ${classes.join(', ')} gives ${expected}, not ${v.level}`);
    if ((v.level === 'unresolved') !== (identity.status === 'not_investigated')) err('E_IDENTITY', `${q}/identity/status`, 'unresolved level goes with not_investigated, any other level with present');
    for (const key of ['item_label', 'point_meaning', 'identification_source']) if (!nonEmpty(v[key])) err('E_IDENTITY', `${r}/${key}`, `${key} must be non-empty`);
    if (v.spatial_error_m === null) { if (!nonEmpty(v.spatial_error_reason)) err('E_IDENTITY', `${r}/spatial_error_reason`, 'null spatial_error_m needs a reason (AGENTS §4)'); }
    else if (!(Number.isFinite(v.spatial_error_m) && v.spatial_error_m >= 0)) err('E_IDENTITY', `${r}/spatial_error_m`, 'spatial_error_m must be null or a non-negative number');
    if (!(Array.isArray(identity.evidence) && identity.evidence.some((item) => isObject(item) && item.url === point.source_url))) err('E_IDENTITY', `${q}/identity/evidence`, `no evidence url ${point.source_url}`);
  }

  // Control-point sets (L5).
  const gcpSummaries = [];
  for (const [id, set] of Object.entries(gcpSets)) {
    const p = `/gcp_sets/${id}`;
    if (!strictKeys(set, p, ['file', 'analysis', 'gazetteer', 'alias_rule', 'transform', 'loo_max_m', 'points'])) continue;
    const gcpBuffer = checkLink(set.file, `${p}/file`, 'L5');
    checkLink(set.analysis, `${p}/analysis`, 'L5');
    const gazBuffer = checkLink(set.gazetteer, `${p}/gazetteer`, 'L5');
    const aliasBuffer = checkLink(set.alias_rule, `${p}/alias_rule`, 'L5');
    checkFact(set.transform, `${p}/transform`, 'L5');
    checkFact(set.loo_max_m, `${p}/loo_max_m`, 'L5');
    let gcp = null; let gaz = null;
    try { if (gcpBuffer !== null) gcp = JSON.parse(gcpBuffer.toString('utf8')); } catch (error) { err('E_PARSE', `${p}/file`, error.message); }
    try { if (gazBuffer !== null) gaz = JSON.parse(gazBuffer.toString('utf8')); } catch (error) { err('E_PARSE', `${p}/gazetteer`, error.message); }
    if (gcp !== null) {
      if (gcp.gcp_set_id !== id) err('E_GCP', `${p}/file`, `gcp file says gcp_set_id ${gcp.gcp_set_id}`);
      if (!isObject(gcp.source) || !isObject(set.analysis) || gcp.source.path !== set.analysis.path || gcp.source.sha256 !== set.analysis.sha256) err('E_GCP', `${p}/analysis`, 'gcp file source does not match the analysis link');
    }
    if (!Array.isArray(set.points)) { err('E_TYPE', `${p}/points`, 'points must be an array'); continue; }
    const gcpPoints = gcp !== null && Array.isArray(gcp.points) ? gcp.points : null;
    if (gcpPoints !== null && gcpPoints.length !== set.points.length) err('E_GCP', `${p}/points`, `gcp file has ${gcpPoints.length} points, manifest lists ${set.points.length}`);
    const names = new Set();
    let wikidata = 0; let checked = 0;
    const mismatches = [];
    const nonWikidata = [];
    set.points.forEach((point, index) => {
      const q = `${p}/points/${index}`;
      if (!strictKeys(point, q, ['name', 'gazetteer_index', 'gazetteer_name_on_map', 'source_kind', 'source_url', 'checked_by_main_session', 'wikidata_recheck', 'identity'])) return;
      checkFact(point.wikidata_recheck, `${q}/wikidata_recheck`, 'L5');
      checkFact(point.identity, `${q}/identity`, 'L5');
      checkIdentity(point, q);
      if (names.has(point.name)) err('E_GCP', `${q}/name`, `duplicate point ${point.name}`);
      names.add(point.name);
      if (point.source_kind === 'wikidata') wikidata += 1; else nonWikidata.push(point.name);
      if (point.checked_by_main_session === true) checked += 1;
      const gp = gcpPoints === null ? null : gcpPoints.find((candidate) => candidate.name === point.name);
      if (gcpPoints !== null && !gp) err('E_GCP', `${q}/name`, `point ${point.name} is not in the gcp file`);
      const record = Array.isArray(gaz) && Number.isInteger(point.gazetteer_index) ? gaz[point.gazetteer_index] : undefined;
      if (gaz === null) return;
      if (!isObject(record)) { err('E_GCP', `${q}/gazetteer_index`, 'no such gazetteer record'); return; }
      if (record.name_on_map !== point.gazetteer_name_on_map) err('E_GCP', `${q}/gazetteer_name_on_map`, `gazetteer record is ${record.name_on_map}`);
      if (point.name !== point.gazetteer_name_on_map && !(aliasBuffer !== null && aliasBuffer.toString('utf8').includes(`'${point.gazetteer_name_on_map}':'${point.name}'`))) err('E_GCP', `${q}/name`, `no alias rule maps ${point.gazetteer_name_on_map} to ${point.name}`);
      for (const key of ['source_kind', 'source_url', 'checked_by_main_session']) if (record[key] !== point[key]) err('E_GCP', `${q}/${key}`, `gazetteer has ${JSON.stringify(record[key])}`);
      if (gp && (gp.lat !== record.lat || gp.lon !== record.lon)) err('E_GCP', `${q}`, `gcp coordinates (${gp.lat}, ${gp.lon}) differ from gazetteer (${record.lat}, ${record.lon})`);
      // R-1: a present recheck must agree with the gazetteer, its own QID and its own arithmetic.
      const recheck = point.wikidata_recheck;
      if (isObject(recheck) && recheck.status === 'present') {
        const r = `${q}/wikidata_recheck/value`;
        const v = recheck.value;
        if (!strictKeys(v, r, RECHECK_KEYS)) return;
        // P1-13 (P1-11 acceptance residual): the Wikidata revision id is a positive integer, not a string or a guess.
        if (!(Number.isInteger(v.lastrevid) && v.lastrevid > 0)) err('E_RECHECK', `${r}/lastrevid`, 'lastrevid must be a positive integer revision id');
        if (!(typeof v.qid === 'string' && /^Q\d+$/.test(v.qid)) || point.source_url !== `https://www.wikidata.org/wiki/${v.qid}`) err('E_RECHECK', `${r}/qid`, `qid ${v.qid} does not match source_url ${point.source_url}`);
        if (!(Array.isArray(recheck.evidence) && recheck.evidence.some((item) => isObject(item) && item.url === `https://www.wikidata.org/wiki/${v.qid}`))) err('E_RECHECK', `${q}/wikidata_recheck/evidence`, `no evidence url for ${v.qid}`);
        if (v.repo_lat !== record.lat || v.repo_lon !== record.lon) err('E_RECHECK', `${r}/repo_lat`, `repo coordinates (${v.repo_lat}, ${v.repo_lon}) differ from gazetteer (${record.lat}, ${record.lon})`);
        const numbers = [v.wikidata_lat, v.wikidata_lon, v.repo_lat, v.repo_lon, v.diff_m];
        if (!numbers.every(Number.isFinite)) { err('E_RECHECK', r, 'coordinates and diff_m must be finite numbers'); return; }
        const distance = greatCircleMeters(v.repo_lat, v.repo_lon, v.wikidata_lat, v.wikidata_lon);
        if (Math.abs(distance - v.diff_m) > RECHECK_DIFF_TOLERANCE_M) err('E_RECHECK', `${r}/diff_m`, `recomputed distance is ${distance.toFixed(2)} m`);
        const dlat = Math.abs(v.wikidata_lat - v.repo_lat) * 3600;
        const dlon = Math.abs(v.wikidata_lon - v.repo_lon) * 3600;
        if (!Number.isFinite(v.dlat_arcsec) || Math.abs(dlat - v.dlat_arcsec) > RECHECK_ARCSEC_TOLERANCE) err('E_RECHECK', `${r}/dlat_arcsec`, `recomputed latitude difference is ${dlat.toFixed(4)}"`);
        if (!Number.isFinite(v.dlon_arcsec) || Math.abs(dlon - v.dlon_arcsec) > RECHECK_ARCSEC_TOLERANCE) err('E_RECHECK', `${r}/dlon_arcsec`, `recomputed longitude difference is ${dlon.toFixed(4)}"`);
        const verdict = dlat <= RECHECK_MATCH_ARCSEC && dlon <= RECHECK_MATCH_ARCSEC ? 'match' : 'mismatch';
        if (verdict === 'mismatch') mismatches.push(point.name);
        if (v.verdict !== verdict) err('E_RECHECK', `${r}/verdict`, `differences ${dlat.toFixed(3)}" / ${dlon.toFixed(3)}" give ${verdict} under the per-axis 0.51" criterion`);
      }
    });
    // P1-13 (P1-11 task §8 stop rule): 3 or more control points that do not match Wikidata stop the work;
    // the registration error has to be re-estimated before anything built on this set is trusted.
    if (mismatches.length >= GCP_MISMATCH_STOP) err('E_GCP_MISMATCH_STOP', `${p}/points`, `${mismatches.length} control points do not match Wikidata (${mismatches.join(', ')}); P1-11 §8: 3 or more ⇒ stop and re-estimate the registration`);
    if (nonWikidata.length) err('E_GCP_NON_WIKIDATA', `${p}/points`, `control points not from Wikidata: ${nonWikidata.join(', ')}`);
    gcpSummaries.push(`gcp ${id} points=${set.points.length} wikidata=${wikidata} checked_by_main_session=${checked}`);
  }

  // Builds (L6).
  for (const [id, build] of Object.entries(builds)) {
    const p = `/builds/${id}`;
    if (!strictKeys(build, p, ['generator', 'generator_deps', 'inputs', 'command', 'generated_at_commit', 'rerun'])) continue;
    checkLink(build.generator, `${p}/generator`, 'L6');
    for (const key of ['generator_deps', 'inputs']) {
      if (!Array.isArray(build[key])) { err('E_TYPE', `${p}/${key}`, 'must be an array'); continue; }
      build[key].forEach((item, index) => checkLink(item, `${p}/${key}/${index}`, 'L6'));
    }
    for (const key of ['command', 'generated_at_commit', 'rerun']) checkFact(build[key], `${p}/${key}`, 'L6');
  }

  // Features: one entry per data feature, claim ids one to one, every ring linked or explained.
  const features = Array.isArray(manifest.features) ? manifest.features : (err('E_TYPE', '/features', 'must be an array'), []);
  const dataById = new Map();
  (dataFeatures || []).forEach((feature, index) => {
    const id = isObject(feature) ? feature.id : undefined;
    if (typeof id !== 'string') err('E_DATA', `/data/features/${index}/id`, 'data feature needs a string id');
    else if (dataById.has(id)) err('E_DATA', `/data/features/${index}/id`, `duplicate data feature id ${id}`);
    else dataById.set(id, feature);
  });
  const seen = new Set();
  features.forEach((entry, index) => {
    const p = `/features/${index}`;
    if (!strictKeys(entry, p, ['feature_id', 'claim_ids', 'pages', 'locators', 'arms', 'arbitrations', 'gcp_set', 'build', 'gaps'])) return;
    if (seen.has(entry.feature_id)) err('E_FEATURE_DUPLICATE', `${p}/feature_id`, `feature ${entry.feature_id} listed twice`);
    seen.add(entry.feature_id);
    const feature = dataById.get(entry.feature_id);
    if (!feature) err('E_FEATURE_EXTRA', `${p}/feature_id`, `feature ${entry.feature_id} is not in the dataset`);
    const claims = feature && isObject(feature.properties) && Array.isArray(feature.properties.claims) ? feature.properties.claims : [];
    const claimIds = claims.map((claim) => claim && claim.claim_id);
    if (!Array.isArray(entry.claim_ids)) err('E_TYPE', `${p}/claim_ids`, 'must be an array');
    else {
      if (new Set(entry.claim_ids).size !== entry.claim_ids.length) err('E_CLAIM', `${p}/claim_ids`, 'duplicate claim id');
      entry.claim_ids.forEach((id, i) => { if (feature && !claimIds.includes(id)) err('E_CLAIM', `${p}/claim_ids/${i}`, `claim ${id} is not in feature ${entry.feature_id}`); });
      if (feature) claimIds.forEach((id) => { if (!entry.claim_ids.includes(id)) err('E_CLAIM', `${p}/claim_ids`, `data claim ${id} is missing`); });
    }
    claims.forEach((claim, i) => { if (!claim || !Object.prototype.hasOwnProperty.call(sources, claim.source_id)) err('E_REF', `${p}/claim_ids/${i}`, `claim source ${claim && claim.source_id} is not in sources`); });
    const gaps = Array.isArray(entry.gaps) ? entry.gaps : (err('E_TYPE', `${p}/gaps`, 'must be an array'), []);
    const gapRings = new Set();
    gaps.forEach((gap, i) => {
      const q = `${p}/gaps/${i}`;
      if (!strictKeys(gap, q, ['ring', 'status', 'reason'])) return;
      if (!RINGS.includes(gap.ring)) err('E_GAP', `${q}/ring`, `ring must be one of ${RINGS.join(', ')}`);
      if (!FACT_STATUSES.includes(gap.status) || gap.status === 'present') err('E_GAP', `${q}/status`, 'gap status must be a non-present status');
      else count(gap.ring, gap.status, q);
      if (!nonEmpty(gap.reason)) err('E_REASON_MISSING', `${q}/reason`, 'gap needs a reason');
      gapRings.add(gap.ring);
    });
    const ringHas = (ring, linked) => {
      if (linked && gapRings.has(ring)) err('E_GAP', `${p}/gaps`, `${ring} has links and a gap at once`);
      if (!linked && !gapRings.has(ring)) err('E_RING_EMPTY', p, `${ring} has neither a link nor a gap`);
    };
    const refList = (key, table) => {
      if (!Array.isArray(entry[key])) { err('E_TYPE', `${p}/${key}`, 'must be an array'); return []; }
      entry[key].forEach((id, i) => { if (!Object.prototype.hasOwnProperty.call(table, id)) err('E_REF', `${p}/${key}/${i}`, `unknown ${key} id ${id}`); });
      return entry[key];
    };
    ringHas('L1', claims.length > 0);
    const pageIds = refList('pages', pages);
    ringHas('L2', pageIds.length > 0);
    const locators = Array.isArray(entry.locators) ? entry.locators : (err('E_TYPE', `${p}/locators`, 'must be an array'), []);
    locators.forEach((locator, i) => {
      const q = `${p}/locators/${i}`;
      if (!strictKeys(locator, q, ['page_id', 'x', 'y', 'coord_system', 'from'])) return;
      if (!pageIds.includes(locator.page_id)) err('E_REF', `${q}/page_id`, `locator page ${locator.page_id} is not in this feature's pages`);
      if (!Number.isFinite(locator.x) || !Number.isFinite(locator.y)) err('E_TYPE', q, 'x and y must be finite numbers');
      if (!COORD_SYSTEMS.includes(locator.coord_system)) err('E_TYPE', `${q}/coord_system`, `coord_system must be one of ${COORD_SYSTEMS.join(', ')}`);
      if (!Array.isArray(entry.claim_ids) || !entry.claim_ids.includes(locator.from)) err('E_REF', `${q}/from`, `locator source ${locator.from} is not one of this feature's claims`);
      // R-2: the page and pixel position must be written, with these values, in the cited claim's locator text.
      const claim = claims.find((item) => item && item.claim_id === locator.from);
      const page = Object.prototype.hasOwnProperty.call(pages, locator.page_id) && isObject(pages[locator.page_id]) ? pages[locator.page_id].page_no : null;
      if (claim && !locatorPositions(claim.locator).some((pos) => pos.page === page && pos.x === locator.x && pos.y === locator.y)) err('E_LOCATOR_TEXT', q, `claim ${locator.from} locator text has no ${page} (${locator.x},${locator.y})`);
      count('L3', 'present', q);
    });
    ringHas('L3', locators.length > 0);
    const armIds = refList('arms', arms);
    const arbitrationIds = refList('arbitrations', arbitrations);
    ringHas('L4', armIds.length > 0 && arbitrationIds.length > 0);
    if (entry.gcp_set !== null && !Object.prototype.hasOwnProperty.call(gcpSets, entry.gcp_set)) err('E_REF', `${p}/gcp_set`, `unknown gcp set ${entry.gcp_set}`);
    const derivation = feature && isObject(feature.properties) && isObject(feature.properties.derivation) ? feature.properties.derivation : null;
    if (derivation && derivation.gcp_set_id !== undefined && derivation.gcp_set_id !== entry.gcp_set) err('E_REF', `${p}/gcp_set`, `data derivation uses ${derivation.gcp_set_id}`);
    ringHas('L5', entry.gcp_set !== null);
    if (entry.build !== null && !Object.prototype.hasOwnProperty.call(builds, entry.build)) err('E_REF', `${p}/build`, `unknown build ${entry.build}`);
    ringHas('L6', entry.build !== null);
  });
  for (const id of [...dataById.keys()].sort()) if (!seen.has(id)) err('E_FEATURE_MISSING', '/features', `data feature ${id} has no provenance entry`);
  if (context.requireComplete) for (const item of incomplete) err('E_INCOMPLETE', item.pointer, `--require-complete: status ${item.status}`);
  return { errors, stats, incomplete, root, gcpSummaries };
}

function run(argv) {
  const lines = [];
  let args;
  try { args = parseArgs(argv); } catch (error) { return { code: 2, stdout: '', stderr: `check_provenance: ${error.message}\n${USAGE}\n` }; }
  let prov; let data;
  try { prov = readJson(args.provenance, 'provenance'); data = readJson(args.data, 'data'); } catch (error) { return { code: 2, stdout: '', stderr: `check_provenance: ${error.message}\n` }; }
  const m = prov.value;
  const size = (key) => isObject(m) && isObject(m[key]) ? Object.keys(m[key]).length : 'n/a';
  const dataSha = sha256(data.buffer);
  const dataMeta = isObject(data.value) && isObject(data.value.meta) ? data.value.meta : {};
  lines.push(`check_provenance: provenance ${args.provenance} sha256=${sha256(prov.buffer)} features=${isObject(m) && Array.isArray(m.features) ? m.features.length : 'n/a'} sources=${size('sources')} pages=${size('pages')} arms=${size('arms')} arbitrations=${size('arbitrations')} gcp_sets=${size('gcp_sets')} builds=${size('builds')}`);
  lines.push(`check_provenance: data ${args.data} sha256=${dataSha} features=${isObject(data.value) && Array.isArray(data.value.features) ? data.value.features.length : 'n/a'} dataset_id=${dataMeta.dataset_id} revision=${dataMeta.dataset_revision}`);
  lines.push(`check_provenance: mode ${args.requireComplete ? 'require-complete' : 'p1 (not_investigated/conflict reported, not failed)'}`);
  const result = validate(m, data.value, { dataSha, dataReal: fs.realpathSync(path.resolve(args.data)), requireComplete: args.requireComplete });
  for (const ring of [...RINGS, 'license']) lines.push(`ring ${ring} ${FACT_STATUSES.map((status) => `${status}=${result.stats[ring][status]}`).join(' ')}`);
  for (const line of result.gcpSummaries || []) lines.push(line);
  lines.push(`gaps not_investigated=${result.incomplete.filter((item) => item.status === 'not_investigated').length} conflict=${result.incomplete.filter((item) => item.status === 'conflict').length}`);
  const sorted = [...result.errors].sort((a, b) => (a.pointer < b.pointer ? -1 : a.pointer > b.pointer ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  for (const e of sorted) lines.push(`ERROR ${e.code} ${e.pointer || '/'} ${e.message}`);
  lines.push(sorted.length ? `PROVENANCE FAILED errors=${sorted.length}` : 'PROVENANCE OK');
  return { code: sorted.length ? 1 : 0, stdout: `${lines.join('\n')}\n`, stderr: '' };
}

if (require.main === module) {
  const result = run(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

module.exports = { run, validate, parseArgs, SCHEMA, LINK_STATUSES, FACT_STATUSES, GCP_MISMATCH_STOP };
