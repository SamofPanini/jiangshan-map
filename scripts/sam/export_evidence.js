#!/usr/bin/env node
'use strict';

// P1-12: fail-closed command-line export of what the research layer shows in one state (year, date, interpretation),
// with code version, dataset revision, cited sources, four licence layers and per-feature time precision.
// Usage: see USAGE. Rulings (Sam 2026-12-28): D-E1 command line first (browser button, viewport and restore are P1-S);
// D-E2 a dirty work tree is refused unless --allow-dirty is given, and then the manifest records dirty: true and the files.

const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { validateDataset } = require('./research_contract.js');
const { validate: validateProvenance, FACT_STATUSES } = require('./check_provenance.js');
const core = require('../../js/sam/research_layer_core.js');

const EXPORT_SCHEMA = 'sam-evidence-export/0.1';
const USAGE = 'usage: node scripts/sam/export_evidence.js --data <dataset> --sources <sources> --legacy-inventory <inventory> --provenance <provenance> --year <integer> [--date YYYY-MM-DD] [--interpretation <id>] --out <new directory> [--allow-dirty]';
const VALUE_ARGS = ['--data', '--sources', '--legacy-inventory', '--provenance', '--year', '--date', '--interpretation', '--out'];
const REQUIRED_ARGS = ['--data', '--sources', '--legacy-inventory', '--provenance', '--year', '--out'];
const RINGS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'license'];
const LICENSE_LAYERS = ['catalog', 'page_image', 'derived_geometry', 'gcp_coordinates'];
// The provenance manifest (sam-provenance/0.1) records a licence layer as free text. A layer counts as cleared only
// when its fact is present and its value is exactly one of these words; anything else is not cleared (fail-closed).
const CLEARED_LAYER_VALUES = ['cleared', 'CC0', 'public_domain'];
const NOTICE = '研究草稿，许可未清，不得转载或公开';
const CODE_FILES = {
  exporter_sha256: 'scripts/sam/export_evidence.js',
  contract_sha256: 'scripts/sam/research_contract.js',
  layer_core_sha256: 'js/sam/research_layer_core.js',
  legacy_fingerprint_sha256: 'js/sam/legacy_fingerprint.js',
  provenance_checker_sha256: 'scripts/sam/check_provenance.js',
};

class Stop extends Error {
  constructor(code, message, lines = []) { super(message); this.exitCode = code; this.lines = lines; }
}
const usage = (message) => new Stop(2, `${message}\n${USAGE}`);

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

function parseArgs(argv) {
  const options = { allowDirty: false };
  const seen = new Set();
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (seen.has(name)) throw usage(`duplicate argument ${name}`);
    seen.add(name);
    if (name === '--allow-dirty') { options.allowDirty = true; continue; }
    if (!VALUE_ARGS.includes(name)) throw usage(`unknown argument ${JSON.stringify(name)}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--') || value === '') throw usage(`${name} needs a value`);
    options[name] = value;
    index += 1;
  }
  for (const name of REQUIRED_ARGS) if (!own(options, name)) throw usage(`missing ${name}`);
  if (!/^-?\d{1,4}$/.test(options['--year'])) throw usage(`--year must be an integer year, got ${JSON.stringify(options['--year'])}`);
  options.year = Number(options['--year']);
  options.date = null;
  if (own(options, '--date')) {
    // Same parser as the browser's research_date parameter.
    try { options.date = core.parseResearchDate(`?research_date=${encodeURIComponent(options['--date'])}`); } catch (error) { throw usage(`--date ${error.message}`); }
  }
  options.interpretation = own(options, '--interpretation') ? options['--interpretation'] : null;
  return options;
}

function git(root, args) {
  const result = childProcess.spawnSync('git', args, { cwd: root, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    const detail = result.error ? result.error.message : result.stderr.toString('utf8').trim();
    throw new Stop(1, `cannot read git information (git ${args.join(' ')}): ${detail}`);
  }
  return result.stdout;
}

function repositoryRoot() {
  const result = childProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: __dirname, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Stop(1, `cannot read git information: the exporter at ${__dirname} is not inside a git work tree (${result.error ? result.error.message : result.stderr.trim()}); refusing to export without a commit id`);
  return fs.realpathSync(result.stdout.trim());
}

function readInput(root, file, label) {
  const absolute = path.resolve(file);
  let real;
  try { real = fs.realpathSync(absolute); } catch (error) { throw usage(`cannot read ${label} ${file}: ${error.code || error.message}`); }
  const relative = path.relative(root, real);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) throw new Stop(1, `${label} ${file} is outside the repository ${root}; its version cannot be tied to a commit`);
  let buffer;
  try { buffer = fs.readFileSync(real); } catch (error) { throw usage(`cannot read ${label} ${file}: ${error.code || error.message}`); }
  let value;
  try { value = JSON.parse(buffer.toString('utf8')); } catch (error) { throw usage(`cannot parse ${label} ${file}: ${error.message}`); }
  return { label, real, rel: relative.split(path.sep).join('/'), buffer, sha256: sha256(buffer), value };
}

function gitState(root, trackedPaths) {
  const head = git(root, ['rev-parse', '--verify', 'HEAD']).toString('utf8').trim();
  if (!/^[0-9a-f]{40}$/.test(head)) throw new Stop(1, `cannot read git information: HEAD is ${JSON.stringify(head)}`);
  const dirty = [];
  // Tracked files changed in the index or the work tree (untracked files elsewhere do not change what HEAD says).
  const entries = git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=no']).toString('utf8').split('\0');
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (entry === '') continue;
    dirty.push(entry);
    if (entry[0] === 'R' || entry[0] === 'C') index += 1; // rename/copy: the next field is the original path
  }
  // Every input and every code file must be tracked, otherwise HEAD does not pin it.
  for (const relative of trackedPaths) {
    const listed = git(root, ['ls-files', '-z', '--', relative]).toString('utf8').split('\0').filter(Boolean);
    if (!listed.includes(relative)) dirty.push(`?? ${relative}`);
  }
  return { head, dirtyFiles: [...new Set(dirty)].sort() };
}

function factSummary(fact) {
  if (!isObject(fact)) return null;
  const out = { status: fact.status, value: own(fact, 'value') ? fact.value : null, reason: own(fact, 'reason') ? fact.reason : null };
  if (fact.status === 'conflict' && Array.isArray(fact.candidates)) out.candidates = fact.candidates.map((candidate) => (isObject(candidate) ? candidate.value : null));
  return out;
}

function licenseSection(provenance) {
  const layers = {};
  for (const layer of LICENSE_LAYERS) {
    const holder = Object.entries(provenance.sources).find(([, source]) => isObject(source.license) && own(source.license, layer));
    if (!holder) throw new Stop(1, `provenance records no licence layer ${layer}`);
    const fact = holder[1].license[layer];
    const cleared = fact.status === 'present' && CLEARED_LAYER_VALUES.includes(fact.value);
    layers[layer] = { source_id: holder[0], status: fact.status, value: own(fact, 'value') ? fact.value : null, export_label: fact.export_label, state: cleared ? 'cleared' : 'not_cleared' };
  }
  return layers;
}

function assemble(inputs, options, gitInfo, provenanceResult) {
  const dataset = inputs.data.value;
  const meta = dataset.meta;
  let visible = core.computeVisible(dataset, options.year, options.date);
  const allInterpretations = new Set(dataset.features.map((feature) => feature.properties.interpretation_id));
  let interpretationId = null;
  let interpretationSource = 'none';
  if (options.interpretation !== null) {
    if (!allInterpretations.has(options.interpretation)) throw new Stop(1, `--interpretation ${options.interpretation} is not an interpretation_id in the dataset (${[...allInterpretations].sort().join(', ')})`);
    visible = visible.filter((feature) => feature.properties.interpretation_id === options.interpretation);
    interpretationId = options.interpretation;
    interpretationSource = 'argument';
  } else {
    const shown = [...new Set(visible.map((feature) => feature.properties.interpretation_id))].sort();
    if (shown.length > 1) throw new Stop(1, `visible features carry ${shown.length} interpretation_id values (${shown.join(', ')}); choose one with --interpretation`);
    if (shown.length === 1) { interpretationId = shown[0]; interpretationSource = 'only_visible'; }
  }

  // features.geojson: the dataset with only the visible features; every other key and every feature is copied as read.
  const collection = {};
  for (const key of Object.keys(dataset)) collection[key] = key === 'features' ? visible : dataset[key];

  const citedIds = new Set();
  for (const feature of visible) for (const claim of feature.properties.claims || []) citedIds.add(claim.source_id);
  const knownIds = new Set(inputs.sources.value.map((source) => source.source_id));
  for (const id of citedIds) if (!knownIds.has(id)) throw new Stop(1, `claim source ${id} is not in ${inputs.sources.rel}`);
  const citedSources = inputs.sources.value.filter((source) => citedIds.has(source.source_id));

  const provenance = inputs.provenance.value;
  const license = licenseSection(provenance);
  const reasons = [];
  if (meta.stage !== 'release') reasons.push(`dataset stage is ${meta.stage}`);
  if (meta.synthetic !== false) reasons.push('dataset is synthetic');
  for (const layer of LICENSE_LAYERS) if (license[layer].state !== 'cleared') reasons.push(`licence layer ${layer} is not cleared (status ${license[layer].status})`);
  const unclearedFeatures = visible.filter((feature) => feature.properties.license_status !== 'cleared').map((feature) => feature.id);
  if (unclearedFeatures.length) reasons.push(`license_status is not cleared for ${unclearedFeatures.length} exported feature(s): ${unclearedFeatures.join(', ')}`);
  const unclearedSources = citedSources.filter((source) => source.license_status !== 'cleared' || source.synthetic !== false).map((source) => source.source_id);
  if (unclearedSources.length) reasons.push(`cited source not cleared or synthetic: ${unclearedSources.join(', ')}`);
  const redistribution = reasons.length ? 'not_cleared' : 'cleared';

  const sourceFacts = {};
  for (const id of [...citedIds].sort()) {
    const source = provenance.sources[id];
    sourceFacts[id] = { title: source.title, archive: factSummary(source.archive), archive_ref: factSummary(source.archive_ref), document_date: factSummary(source.document_date), url: factSummary(source.url) };
  }
  const gapSummary = {};
  for (const ring of RINGS) gapSummary[ring] = Object.fromEntries(FACT_STATUSES.map((status) => [status, provenanceResult.stats[ring][status]]));

  const manifest = {
    export_schema: EXPORT_SCHEMA,
    code: {
      git_head: gitInfo.head,
      dirty: gitInfo.dirtyFiles.length > 0,
      dirty_files: gitInfo.dirtyFiles,
      ...gitInfo.codeShas,
    },
    state: { year: options.year, date: options.date, interpretation_id: interpretationId, interpretation_source: interpretationSource },
    dataset: {
      path: inputs.data.rel,
      sha256: inputs.data.sha256,
      dataset_id: meta.dataset_id,
      dataset_revision: meta.dataset_revision,
      schema_version: meta.schema_version,
      stage: meta.stage,
      synthetic: meta.synthetic,
      validation_warnings: inputs.validationWarnings,
    },
    sources_file: { path: inputs.sources.rel, sha256: inputs.sources.sha256, cited_source_ids: citedSources.map((source) => source.source_id) },
    legacy_inventory: { path: inputs.legacy.rel, sha256: inputs.legacy.sha256 },
    provenance: {
      path: inputs.provenance.rel,
      sha256: inputs.provenance.sha256,
      check: 'PROVENANCE OK (scripts/sam/check_provenance.js validate, P1 mode: not_investigated and conflict are reported, not failed)',
      gap_summary: gapSummary,
      unverified: provenanceResult.incomplete.map((item) => ({ pointer: item.pointer, status: item.status })),
      source_facts: sourceFacts,
    },
    features: visible.map((feature) => {
      const props = feature.properties;
      return {
        id: feature.id,
        feature_type: props.feature_type,
        segment_id: props.segment_id,
        interpretation_id: props.interpretation_id,
        display_state: core.observedStateOn(feature, options.date),
        valid: props.valid,
        observed: own(props, 'observed') ? props.observed : null,
        observed_effective_span: own(props, 'observed') ? core.effectiveSpan(props.observed) : null,
        dating_uncertainty: props.dating_uncertainty,
        spatial_error: props.spatial_error,
        evidence_mode: props.evidence_mode,
        review_state: props.review_state,
        license_status: props.license_status,
      };
    }),
    superseded_legacy_ids: core.computeSuppressed(visible, true),
    license,
    redistribution,
    redistribution_reasons: reasons,
    notice: redistribution === 'not_cleared' ? NOTICE : null,
  };

  return {
    manifest,
    files: [
      ['features.geojson', Buffer.from(serialize(collection), 'utf8')],
      ['sources.json', Buffer.from(serialize(citedSources), 'utf8')],
      ['provenance.json', inputs.provenance.buffer],
      ['manifest.json', Buffer.from(serialize(manifest), 'utf8')],
    ],
  };
}

function run(argv) {
  const lines = [];
  try {
    const options = parseArgs(argv);
    const out = path.resolve(options['--out']);
    if (fs.existsSync(out)) throw new Stop(1, `--out ${options['--out']} already exists; refusing to overwrite`);
    if (!fs.existsSync(path.dirname(out))) throw new Stop(1, `parent directory of --out ${options['--out']} does not exist`);
    const root = repositoryRoot();
    const inputs = {
      data: readInput(root, options['--data'], 'data'),
      sources: readInput(root, options['--sources'], 'sources'),
      legacy: readInput(root, options['--legacy-inventory'], 'legacy inventory'),
      provenance: readInput(root, options['--provenance'], 'provenance'),
    };
    const dataset = inputs.data.value;
    const count = (value, key) => (isObject(value) && Array.isArray(value[key]) ? value[key].length : 'n/a');
    lines.push(`export_evidence: repository ${root}`);
    lines.push(`export_evidence: data ${inputs.data.rel} sha256=${inputs.data.sha256} features=${count(dataset, 'features')} dataset_id=${isObject(dataset) && isObject(dataset.meta) ? dataset.meta.dataset_id : 'n/a'} revision=${isObject(dataset) && isObject(dataset.meta) ? dataset.meta.dataset_revision : 'n/a'}`);
    lines.push(`export_evidence: sources ${inputs.sources.rel} sha256=${inputs.sources.sha256} count=${Array.isArray(inputs.sources.value) ? inputs.sources.value.length : 'n/a'}`);
    lines.push(`export_evidence: legacy inventory ${inputs.legacy.rel} sha256=${inputs.legacy.sha256} entries=${count(inputs.legacy.value, 'entries')}`);
    lines.push(`export_evidence: provenance ${inputs.provenance.rel} sha256=${inputs.provenance.sha256} features=${count(inputs.provenance.value, 'features')}`);
    lines.push(`export_evidence: state year=${options.year} date=${options.date === null ? 'none' : options.date} interpretation=${options.interpretation === null ? 'none' : options.interpretation}`);

    let validation;
    try { validation = validateDataset({ dataset, sources: inputs.sources.value, legacyInventory: inputs.legacy.value }); } catch (error) { throw new Stop(1, `dataset validation could not run: ${error.message}`); }
    if (validation.errors.length) throw new Stop(1, `dataset has ${validation.errors.length} validation error(s); refusing to export`, validation.errors.map((item) => `ERROR ${item.code} ${item.path || '/'} ${item.message}`));
    inputs.validationWarnings = validation.warnings.map((item) => ({ code: item.code, path: item.path, message: item.message }));
    lines.push(`export_evidence: dataset validation errors=0 warnings=${validation.warnings.length}`);

    const provenanceResult = validateProvenance(inputs.provenance.value, dataset, { dataSha: inputs.data.sha256, dataReal: inputs.data.real, requireComplete: false });
    if (provenanceResult.errors.length) throw new Stop(1, `provenance check failed with ${provenanceResult.errors.length} error(s); refusing to export`, provenanceResult.errors.map((item) => `ERROR ${item.code} ${item.pointer || '/'} ${item.message}`));
    if (provenanceResult.root !== root) throw new Stop(1, `provenance dataset.path resolves the repository root to ${provenanceResult.root}, not ${root}`);
    lines.push(`export_evidence: provenance check OK unverified=${provenanceResult.incomplete.length}`);

    const codeShas = {};
    for (const [key, relative] of Object.entries(CODE_FILES)) {
      let buffer;
      try { buffer = fs.readFileSync(path.join(root, ...relative.split('/'))); } catch (error) { throw new Stop(1, `cannot read code file ${relative}: ${error.code || error.message}`); }
      codeShas[key] = sha256(buffer);
    }
    const state = gitState(root, [...Object.values(CODE_FILES), inputs.data.rel, inputs.sources.rel, inputs.legacy.rel, inputs.provenance.rel]);
    lines.push(`export_evidence: git HEAD ${state.head} dirty_files=${state.dirtyFiles.length}`);
    if (state.dirtyFiles.length && !options.allowDirty) throw new Stop(1, `work tree is dirty (${state.dirtyFiles.length} file(s)); commit first or pass --allow-dirty`, state.dirtyFiles.map((entry) => `DIRTY ${entry}`));
    for (const entry of state.dirtyFiles) lines.push(`DIRTY ${entry} (allowed by --allow-dirty; recorded in manifest)`);

    const result = assemble(inputs, options, { head: state.head, dirtyFiles: state.dirtyFiles, codeShas }, provenanceResult);
    fs.mkdirSync(out);
    for (const [name, buffer] of result.files) {
      fs.writeFileSync(path.join(out, name), buffer, { flag: 'wx' });
      lines.push(`WROTE ${name} sha256=${sha256(buffer)} bytes=${buffer.length}`);
    }
    lines.push(`EXPORT OK features=${result.manifest.features.length} redistribution=${result.manifest.redistribution} dirty=${result.manifest.code.dirty}`);
    return { code: 0, stdout: `${lines.join('\n')}\n`, stderr: '' };
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return { code: error.exitCode, stdout: lines.length ? `${lines.join('\n')}\n` : '', stderr: `${['export_evidence: ' + error.message, ...error.lines].join('\n')}\nEXPORT REFUSED\n` };
  }
}

if (require.main === module) {
  const result = run(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.code;
}

module.exports = { run, parseArgs, assemble, EXPORT_SCHEMA, NOTICE, CLEARED_LAYER_VALUES };
