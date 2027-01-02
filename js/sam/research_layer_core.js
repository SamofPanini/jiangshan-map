'use strict';

(function attachResearchLayerCore(root) {
  const LegacyFingerprint = root.SamLegacyFingerprint || (typeof require === 'function' ? require('./legacy_fingerprint.js') : null);

  function parseResearchParams(search) {
    const params = new URLSearchParams(search || '');
    const data = params.get('research');
    const sources = params.get('research_sources');
    if (data === null && sources === null) return params.get('research_provenance') === null ? { enabled: false, error: null } : { enabled: false, error: 'research_provenance needs research and research_sources' };
    if (!data || !sources) return { enabled: false, error: 'research and research_sources must be supplied together' };
    const invalid = (value) => !/^[A-Za-z0-9_./-]+$/.test(value)
      || value.startsWith('/') || !/\.(?:geojson|json)$/.test(value)
      || value.split('/').some((segment) => segment === '' || segment === '..');
    if (invalid(data) || invalid(sources)) return { enabled: false, error: 'research paths must be repository-relative paths without .. segments' };
    const provenance = params.get('research_provenance');
    if (provenance === null) return { enabled: true, dataPath: data, sourcesPath: sources, error: null };
    if (invalid(provenance)) return { enabled: false, error: 'research paths must be repository-relative paths without .. segments' };
    return { enabled: true, dataPath: data, sourcesPath: sources, provenancePath: provenance, error: null };
  }

  // P1-11: provenance manifest (sam-provenance/0.1) shown on click/tap. The full mechanical check is
  // scripts/sam/check_provenance.js; the browser only refuses a manifest that does not belong to the loaded dataset.
  function checkProvenanceManifest(manifest, dataset) {
    const errors = [];
    const isObj = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!isObj(manifest) || manifest.provenance_schema !== 'sam-provenance/0.1') return ['provenance_schema must be sam-provenance/0.1'];
    const meta = dataset && dataset.meta ? dataset.meta : {};
    if (!isObj(manifest.dataset) || manifest.dataset.dataset_id !== meta.dataset_id) errors.push(`dataset_id ${isObj(manifest.dataset) ? manifest.dataset.dataset_id : '?'} != ${meta.dataset_id}`);
    if (!isObj(manifest.dataset) || manifest.dataset.dataset_revision !== meta.dataset_revision) errors.push(`dataset_revision ${isObj(manifest.dataset) ? manifest.dataset.dataset_revision : '?'} != ${meta.dataset_revision}`);
    for (const key of ['sources', 'pages', 'arms', 'arbitrations', 'gcp_sets', 'builds']) if (!isObj(manifest[key])) errors.push(`${key} must be an object`);
    if (!Array.isArray(manifest.features)) return errors.concat(['features must be an array']);
    const listed = manifest.features.map((entry) => entry && entry.feature_id);
    const ids = (dataset && Array.isArray(dataset.features) ? dataset.features : []).map((feature) => feature.id);
    if (new Set(listed).size !== listed.length) errors.push('feature listed twice');
    for (const id of ids) if (!listed.includes(id)) errors.push(`no provenance for ${id}`);
    for (const id of listed) if (!ids.includes(id)) errors.push(`provenance for unknown feature ${id}`);
    return errors;
  }

  function provenanceFactText(fact) {
    if (!fact || typeof fact !== 'object') return '［缺］';
    if (fact.status === 'present') return String(fact.value);
    if (fact.status === 'conflict') return `冲突：${(fact.candidates || []).map((candidate) => candidate.value).join('／')}（不择一）`;
    return `${fact.value === null || fact.value === undefined ? '' : `${fact.value} `}［${fact.status}］`;
  }

  function provenanceSummary(manifest, featureId) {
    const entry = manifest && Array.isArray(manifest.features) ? manifest.features.find((item) => item && item.feature_id === featureId) : null;
    if (!entry) return `出处 ${featureId}
清单里没有这个要素`;
    const pick = (table, ids) => (ids || []).map((id) => [id, table && table[id]]).filter(([, value]) => value);
    const lines = [`出处 ${featureId}`];
    const sourceIds = [...new Set(pick(manifest.pages, entry.pages).map(([, page]) => page.source_id))];
    for (const [, source] of pick(manifest.sources, sourceIds)) {
      lines.push(`档案：${provenanceFactText(source.archive)}；档号 ${provenanceFactText(source.archive_ref)}`);
      lines.push(`文件日期：${provenanceFactText(source.document_date)}`);
    }
    const pages = pick(manifest.pages, entry.pages);
    const away = pages.filter(([, page]) => page.image && page.image.status !== 'present').length;
    lines.push(`页：${entry.pages.join('、') || '［缺］'}${away ? `（页图不在仓库 ${away} 张，sha256 已记）` : ''}`);
    lines.push(`页内位置：${(entry.locators || []).length} 处（${[...new Set((entry.locators || []).map((locator) => locator.coord_system))].join('、') || '无'}）`);
    const arms = pick(manifest.arms, entry.arms);
    const models = [...new Set(arms.map(([, arm]) => arm.reader && arm.reader.value ? String(arm.reader.value).split('（')[0] : '［缺］'))].sort();
    const inferred = arms.some(([, arm]) => arm.reader && arm.reader.status !== 'present');
    lines.push(`读数：${arms.length} 份（${models.join('、')}）${inferred ? '；模型按文档推定，运行记录不在仓库' : ''}`);
    lines.push(`裁定：${pick(manifest.arbitrations, entry.arbitrations).map(([, item]) => `${String(item.doc && item.doc.path || '').split('/').pop()} ${item.section}`).join('；') || '［缺］'}`);
    const set = entry.gcp_set && manifest.gcp_sets ? manifest.gcp_sets[entry.gcp_set] : null;
    if (set) {
      const points = Array.isArray(set.points) ? set.points : [];
      lines.push(`配准：${entry.gcp_set}，${provenanceFactText(set.transform)}，留一最大 ${provenanceFactText(set.loo_max_m)} m；控制点 ${points.length} 个，主会话核过 ${points.filter((point) => point.checked_by_main_session === true).length} 个；坐标与 Wikidata 条目一致 ${points.filter((point) => point.wikidata_recheck && point.wikidata_recheck.status === 'present' && point.wikidata_recheck.value && point.wikidata_recheck.value.verdict === 'match').length} 个（抄录核对，不等于地名同定）`);
      const levelNames = { same_settlement: '即该聚落', successor_unit: '今乡镇级单位', containing_unit: '今地级市等包含单位', unresolved: '未定' };
      const levels = {};
      for (const point of points) { const level = point.identity && point.identity.value ? point.identity.value.level : 'unresolved'; levels[level] = (levels[level] || 0) + 1; }
      lines.push(`同定层级：${Object.keys(levelNames).filter((level) => levels[level]).map((level) => `${levelNames[level]} ${levels[level]}`).join('、')}（条目是哪一级现代单位；与 1938 年聚落的对应沿用地名表）`);
    } else lines.push('配准：［缺］');
    const build = entry.build && manifest.builds ? manifest.builds[entry.build] : null;
    lines.push(build ? `生成：${String(build.generator && build.generator.path || '').split('/').pop()} @${String(provenanceFactText(build.generated_at_commit)).slice(0, 7)}` : '生成：［缺］');
    const layerNames = { catalog: '目录', page_image: '页图', derived_geometry: '衍生几何', gcp_coordinates: '控制点坐标' };
    const licence = [];
    for (const source of Object.values(manifest.sources || {})) for (const [layer, fact] of Object.entries(source.license || {})) licence.push(`${layerNames[layer] || layer} ${provenanceFactText(fact)}`);
    lines.push(`许可：${licence.join('｜')}`);
    for (const gap of entry.gaps || []) lines.push(`缺口 ${gap.ring}：［${gap.status}］${gap.reason}`);
    return lines.join('\n');
  }

  function parseResearchDate(search) {
    const value = new URLSearchParams(search || '').get('research_date');
    if (value === null) return null;
    if (!isIsoDate(value)) throw new Error('research_date must be a real YYYY-MM-DD date');
    return value;
  }

  function isFeatureVisible(feature, year) {
    const valid = feature && feature.properties && feature.properties.valid;
    const props = feature && feature.properties;
    if (!valid || !props || valid.from_status === 'unknown' || valid.to_status === 'unknown') return false;
    if (props.review_state === 'rejected' || props.review_state === 'superseded') return false;
    if (valid.from_status === 'known' && year < valid.from) return false;
    if (valid.to_status === 'known' && year >= valid.to) return false;
    return true;
  }

  function computeVisible(dataset, year, isoDate = null) {
    return (dataset && Array.isArray(dataset.features) ? dataset.features : []).filter((feature) => isFeatureVisible(feature, year) && isObservedVisibleOn(feature, isoDate));
  }

  const OBSERVED_TYPES = ['flood_front', 'flood_extent', 'flood_mainstream', 'breach'];
  const OBSERVED_SPANS = ['single_day', 'some_day_within', 'throughout', 'unspecified'];

  function shiftIsoDate(value, days) {
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(0);
    parsed.setUTCFullYear(year, month - 1, day + days);
    return `${String(parsed.getUTCFullYear()).padStart(4, '0')}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`;
  }

  // P1-10: how a dated interval reads. Legacy (0.2/0.3) data has no span: one day is single_day, longer is unspecified.
  function effectiveSpan(observed) {
    if (!observed || !isIsoDate(observed.date_from) || !isIsoDate(observed.date_to) || observed.date_to <= observed.date_from) return null;
    if (OBSERVED_SPANS.includes(observed.span)) return observed.span;
    return shiftIsoDate(observed.date_from, 1) === observed.date_to ? 'single_day' : 'unspecified';
  }

  function observedStateOn(feature, isoDate) {
    const props = feature && feature.properties;
    if (!isoDate || !props || !OBSERVED_TYPES.includes(props.feature_type) || props.observed == null) return 'unfiltered';
    const observed = props.observed;
    if (!(typeof observed.date_from === 'string' && observed.date_from <= isoDate)) return 'before';
    const span = effectiveSpan(observed);
    if ((span === 'some_day_within' || span === 'unspecified') && isoDate < shiftIsoDate(observed.date_to, -1)) return 'possible';
    return 'observed';
  }

  function isObservedVisibleOn(feature, isoDate) {
    return observedStateOn(feature, isoDate) !== 'before';
  }

  function observedLabel(feature) {
    const observed = feature && feature.properties && feature.properties.observed;
    if (!observed || typeof observed.as_written !== 'string') return '';
    if (!observed.part_of_day || observed.as_written.includes(observed.part_of_day)) return observed.as_written;
    return `${observed.as_written} ${observed.part_of_day}`;
  }

  const isFrontVisibleOn = isObservedVisibleOn;
  const frontLabel = observedLabel;

  function pointMarks(geometry, toScreen) {
    if (!geometry || typeof toScreen !== 'function') return [];
    const coordinates = geometry.type === 'Point' ? [geometry.coordinates] : geometry.type === 'MultiPoint' ? geometry.coordinates : [];
    if (!Array.isArray(coordinates)) return [];
    return coordinates.filter((coordinate) => Array.isArray(coordinate) && coordinate.length === 2).map((coordinate) => toScreen(coordinate[0], coordinate[1]));
  }

  function featureLabelAnchor(geometry, toScreen) {
    if (!geometry || typeof toScreen !== 'function') return null;
    const marks = pointMarks(geometry, toScreen);
    if (marks.length) return marks[0];
    let coordinate = null;
    if (geometry.type === 'LineString') coordinate = geometry.coordinates && geometry.coordinates[0];
    if (geometry.type === 'MultiLineString') coordinate = geometry.coordinates && geometry.coordinates[0] && geometry.coordinates[0][0];
    if (geometry.type === 'Polygon') coordinate = geometry.coordinates && geometry.coordinates[0] && geometry.coordinates[0][0];
    if (geometry.type === 'MultiPolygon') coordinate = geometry.coordinates && geometry.coordinates[0] && geometry.coordinates[0][0] && geometry.coordinates[0][0][0];
    return Array.isArray(coordinate) && coordinate.length === 2 ? toScreen(coordinate[0], coordinate[1]) : null;
  }

  function researchMarkerScale(cameraWidth, viewportWidth) {
    if (!(typeof cameraWidth === 'number' && Number.isFinite(cameraWidth) && cameraWidth > 0)) return 1;
    const z = 1000 / cameraWidth;
    const isNarrowMobile = viewportWidth <= 640;
    const isMobile = viewportWidth <= 900;
    const mobileTypoBoost = isNarrowMobile ? 1.46 : isMobile ? 1.22 : 1;
    return (1 / Math.sqrt(z)) * mobileTypoBoost;
  }

  function computeSuppressed(visibleFeatures, enabled) {
    if (!enabled) return [];
    const ids = new Set();
    for (const feature of visibleFeatures || []) {
      if (!feature.geometry) continue;
      for (const id of feature.properties.supersedes || []) ids.add(id);
    }
    return [...ids].sort();
  }

  function pointCount(item, kind) {
    if (kind === 'river') return (item.lines || []).reduce((count, line) => count + (Array.isArray(line) ? line.length : 0), 0);
    if (kind === 'lake') return (item.rings || []).reduce((count, ring) => count + (Array.isArray(ring) ? ring.length : 0), 0);
    return Array.isArray(item.coord) ? 1 : 0;
  }

  async function checkLegacyDrift(inventory, hydroData, ids) {
    const entries = inventory && Array.isArray(inventory.entries) ? inventory.entries : [];
    const errors = [];
    for (const legacyId of [...new Set(ids || [])].sort()) {
      const entry = entries.find((candidate) => candidate.legacy_id === legacyId);
      if (!entry) {
        errors.push({ code: 'E_LEGACY_DRIFT', legacy_id: legacyId, message: 'legacy id is absent from inventory' });
        continue;
      }
      const collection = entry.kind === 'river' ? hydroData && hydroData.rivers : entry.kind === 'lake' ? hydroData && hydroData.lakes : entry.kind === 'label' ? hydroData && hydroData.labels : null;
      const item = Array.isArray(collection) ? collection[entry.index] : undefined;
      const labelOrName = entry.kind === 'label' ? item && item.zh : item && item.name;
      const inventoryName = entry.kind === 'label' ? entry.name && entry.name.zh : entry.name;
      const nullable = (value) => value === undefined ? null : value;
      let currentFingerprint = null;
      try {
        if (!LegacyFingerprint) throw new Error('SamLegacyFingerprint is unavailable');
        currentFingerprint = await LegacyFingerprint.fingerprint(entry.kind, item);
      } catch (error) {
        errors.push({ code: 'E_LEGACY_DRIFT', legacy_id: legacyId, message: `cannot fingerprint current HYDRO_DATA: ${error.message}` });
        continue;
      }
      if (!item || labelOrName !== inventoryName || nullable(item.rank) !== entry.rank
        || nullable(item.appear) !== entry.appear || nullable(item.vanish) !== entry.vanish
        || (entry.kind !== 'label' && pointCount(item, entry.kind) !== entry.point_count) || currentFingerprint !== entry.fp) {
        errors.push({ code: 'E_LEGACY_DRIFT', legacy_id: legacyId, message: 'inventory entry does not match current HYDRO_DATA' });
      }
    }
    return errors;
  }

  function researchMask(dataset, year, enabled) {
    const visible = computeVisible(dataset, year);
    const visibleIds = visible.map((feature) => feature.id).sort();
    const suppressed = computeSuppressed(visible, enabled);
    return JSON.stringify([dataset && dataset.meta ? dataset.meta.dataset_revision : '', visibleIds, suppressed, Boolean(enabled)]);
  }

  function featurePathData(geometry, toScreen) {
    if (!geometry || typeof toScreen !== 'function') return '';
    const point = (coordinate) => {
      const projected = toScreen(coordinate[0], coordinate[1]);
      return `${projected[0]} ${projected[1]}`;
    };
    const line = (coordinates, close) => coordinates.length ? `M${point(coordinates[0])}${coordinates.slice(1).map((coordinate) => `L${point(coordinate)}`).join('')}${close ? 'Z' : ''}` : '';
    if (geometry.type === 'LineString') return line(geometry.coordinates, false);
    if (geometry.type === 'MultiLineString') return geometry.coordinates.map((coordinates) => line(coordinates, false)).join('');
    if (geometry.type === 'Polygon') return geometry.coordinates.map((ring) => line(ring, true)).join('');
    if (geometry.type === 'MultiPolygon') return geometry.coordinates.flatMap((polygon) => polygon.map((ring) => line(ring, true))).join('');
    return '';
  }

  function isIsoDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1 || year > 9999) return false;
    const parsed = new Date(0);
    parsed.setUTCFullYear(year, month - 1, day);
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
  }

  // ---------------------------------------------------------------------------
  // P1-S: research scene (where and how it was seen) — view, flags, scene file.
  // The URL is the scene; the scene file is the URL plus byte hashes of what was
  // loaded, so a restore can refuse when the data no longer match.
  // ---------------------------------------------------------------------------
  const SCENE_FORMAT = 'jiangshan-research-scene';
  const SCENE_VERSION = '0.1.0';
  const VIEW_MIN_W = 50;
  const VIEW_MAX_W = 1300;
  const FEATURE_ID = /^[A-Za-z0-9_.:-]{1,128}$/;
  const SHA256 = /^[0-9a-f]{64}$/;

  // Pure SHA-256 (FIPS 180-4). crypto.subtle is missing on plain-http LAN pages
  // (e.g. an iPad opening the Mac's server), so the browser always uses this.
  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  function sha256Hex(input) {
    if (!(input instanceof Uint8Array)) throw new Error('sha256Hex needs a Uint8Array');
    const length = input.length;
    const blocks = Math.ceil((length + 9) / 64);
    const padded = new Uint8Array(blocks * 64);
    padded.set(input);
    padded[length] = 0x80;
    const bitsHigh = Math.floor(length / 0x20000000);
    const bitsLow = (length * 8) >>> 0;
    const end = padded.length;
    padded[end - 8] = (bitsHigh >>> 24) & 255; padded[end - 7] = (bitsHigh >>> 16) & 255; padded[end - 6] = (bitsHigh >>> 8) & 255; padded[end - 5] = bitsHigh & 255;
    padded[end - 4] = (bitsLow >>> 24) & 255; padded[end - 3] = (bitsLow >>> 16) & 255; padded[end - 2] = (bitsLow >>> 8) & 255; padded[end - 1] = bitsLow & 255;
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    const rotr = (value, bits) => (value >>> bits) | (value << (32 - bits));
    for (let offset = 0; offset < padded.length; offset += 64) {
      for (let i = 0; i < 16; i += 1) {
        const j = offset + i * 4;
        w[i] = (padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3];
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, k] = h;
      for (let i = 0; i < 64; i += 1) {
        const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    }
    return Array.from(h, (value) => value.toString(16).padStart(8, '0')).join('');
  }

  // research_view=x,y,w,h in the atlas's SVG camera units (same space as the
  // viewBox). The map keeps its aspect ratio, so a restored box is fitted into the
  // new screen: the recorded area stays fully visible on another device.
  function parseResearchView(search) {
    const values = new URLSearchParams(search || '').getAll('research_view');
    if (values.length === 0) return null;
    if (values.length > 1) throw new Error('research_view must appear once');
    const value = values[0];
    const parts = value.split(',');
    if (parts.length !== 4 || parts.some((part) => !/^-?\d+(?:\.\d+)?$/.test(part))) throw new Error('research_view must be x,y,w,h (four plain decimal numbers)');
    const [x, y, w, h] = parts.map(Number);
    if (!(w >= VIEW_MIN_W && w <= VIEW_MAX_W)) throw new Error(`research_view width must be within [${VIEW_MIN_W}, ${VIEW_MAX_W}]`);
    if (!(h > 0 && h <= VIEW_MAX_W * 2)) throw new Error('research_view height must be positive and at most twice the maximum width');
    if (Math.abs(x) > 5000 || Math.abs(y) > 5000) throw new Error('research_view x and y must be within ±5000');
    return { x, y, w, h };
  }

  function formatResearchView(camera) {
    if (!camera || ![camera.x, camera.y, camera.w, camera.h].every(Number.isFinite)) throw new Error('camera needs finite x, y, w, h');
    const round = (value) => { const fixed = value.toFixed(1); return fixed === '-0.0' ? '0.0' : fixed; };
    return [camera.x, camera.y, camera.w, camera.h].map(round).join(',');
  }

  // Research-only flags. Each is written only when it differs from the default,
  // and each has exactly one accepted value, so a typo fails closed.
  function parseSceneFlags(search) {
    const params = new URLSearchParams(search || '');
    const one = (key, allowed) => {
      const values = params.getAll(key);
      if (values.length === 0) return null;
      if (values.length > 1 || values[0] !== allowed) throw new Error(`${key} only accepts ${allowed}`);
      return values[0];
    };
    const layerVisible = one('research_visible', '0') === null;
    const viewLock = one('research_view_lock', '0') === null;
    const selectedValues = params.getAll('research_selected');
    if (selectedValues.length > 1 || (selectedValues.length === 1 && !FEATURE_ID.test(selectedValues[0]))) throw new Error('research_selected must be one feature id');
    const selected = selectedValues.length ? selectedValues[0] : null;
    if (selected !== null && params.get('research_provenance') === null) throw new Error('research_selected needs research_provenance');
    return { layerVisible, viewLock, selected };
  }

  const SCENE_KEYS = ['scene_format', 'scene_version', 'created_at', 'query', 'state', 'data', 'code'];
  const STATE_KEYS = ['year', 'lang', 'research_date', 'view', 'view_lock', 'layer_visible', 'selected'];
  const DATA_ROLES = ['dataset', 'sources', 'legacy_inventory', 'provenance'];
  const DATA_KEYS = ['role', 'path', 'sha256', 'bytes', 'dataset_id', 'dataset_revision', 'stage'];
  const CODE_KEYS = ['kind', 'note', 'scripts', 'upstream_assets'];
  const CODE_NOTE = '静态页面拿不到 git 提交号；scripts 为浏览器取到的研究脚本字节的 sha256，不是 git 版本';
  const INVENTORY_PATH = 'docs/sam/audit/hydro_inventory_d138671.json';
  // The four research scripts, in the order index.html's intake loads them. A scene
  // records exactly these, so a missing or extra entry cannot pass as "consistent".
  const RESEARCH_SCRIPTS = ['scripts/sam/research_contract.js', 'js/sam/legacy_fingerprint.js', 'js/sam/research_layer_core.js', 'js/sam/research_layer.js'];

  // What a query means as a scene. Shared by export (state from the live app is
  // checked against its own URL) and restore (state in a file must match its query).
  function sceneStateFromQuery(query) {
    const search = `?${query}`;
    const parsed = parseResearchParams(search);
    if (parsed.error) throw new Error(parsed.error);
    if (!parsed.enabled) throw new Error('query has no research layer');
    const params = new URLSearchParams(search);
    const yearText = params.get('year');
    if (yearText === null || !/^-?\d{1,4}$/.test(yearText) || params.getAll('year').length !== 1) throw new Error('query needs exactly one integer year');
    const view = parseResearchView(search);
    if (view === null) throw new Error('query needs research_view');
    const flags = parseSceneFlags(search);
    const lang = params.get('lang');
    if (lang !== null && !['en', 'zh', 'zh-tw'].includes(lang)) throw new Error('lang must be en, zh or zh-tw');
    return {
      paths: { dataset: parsed.dataPath, sources: parsed.sourcesPath, legacy_inventory: INVENTORY_PATH, provenance: parsed.provenancePath || null },
      state: { year: Number(yearText), lang, research_date: parseResearchDate(search), view, view_lock: flags.viewLock, layer_visible: flags.layerVisible, selected: flags.selected },
    };
  }

  // Build a scene from the live URL and the bytes the layer loaded. `loaded` is
  // { role: { path, bytes: Uint8Array, json } }; `scripts` is [{ path, bytes }].
  function buildScene({ query, loaded, scripts, upstreamAssets, createdAt }) {
    const meaning = sceneStateFromQuery(query);
    const data = [];
    for (const role of DATA_ROLES) {
      const path = meaning.paths[role];
      if (path === null) continue;
      const item = loaded && loaded[role];
      if (!item || !(item.bytes instanceof Uint8Array)) throw new Error(`no loaded bytes for ${role}`);
      if (item.path !== path) throw new Error(`${role} loaded from ${item.path}, query says ${path}`);
      const entry = { role, path, sha256: sha256Hex(item.bytes), bytes: item.bytes.length };
      if (role === 'dataset') {
        const meta = item.json && item.json.meta ? item.json.meta : {};
        entry.dataset_id = meta.dataset_id; entry.dataset_revision = meta.dataset_revision; entry.stage = meta.stage;
      }
      data.push(entry);
    }
    if (!Array.isArray(scripts) || !scripts.length) throw new Error('scene needs the research script bytes');
    return {
      scene_format: SCENE_FORMAT,
      scene_version: SCENE_VERSION,
      created_at: createdAt,
      query,
      state: meaning.state,
      data,
      code: {
        kind: 'resource_sha256',
        note: CODE_NOTE,
        scripts: scripts.map((script) => { if (!(script.bytes instanceof Uint8Array)) throw new Error(`no bytes for ${script.path}`); return { path: script.path, sha256: sha256Hex(script.bytes), bytes: script.bytes.length }; }),
        upstream_assets: (upstreamAssets || []).slice(),
      },
    };
  }

  // Fail-closed check of a scene file. Returns a list of errors; empty means the
  // file is well formed and self-consistent (not that its data still match).
  function validateScene(scene) {
    const errors = [];
    const isObj = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    const exactKeys = (value, keys, where) => {
      for (const key of Object.keys(value)) if (!keys.includes(key)) errors.push(`${where}: unknown key ${key}`);
      for (const key of keys) if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(`${where}: missing ${key}`);
    };
    if (!isObj(scene)) return ['scene must be a JSON object'];
    exactKeys(scene, SCENE_KEYS, '/');
    if (scene.scene_format !== SCENE_FORMAT) errors.push(`scene_format must be ${SCENE_FORMAT}`);
    if (scene.scene_version !== SCENE_VERSION) errors.push(`scene_version must be ${SCENE_VERSION}`);
    if (typeof scene.created_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(scene.created_at)) errors.push('created_at must be an ISO UTC timestamp');
    if (typeof scene.query !== 'string' || scene.query.length > 4000) { errors.push('query must be a string'); return errors; }
    let meaning = null;
    try { meaning = sceneStateFromQuery(scene.query); } catch (error) { errors.push(`query: ${error.message}`); }
    if (!isObj(scene.state)) errors.push('state must be an object');
    else {
      exactKeys(scene.state, STATE_KEYS, '/state');
      if (meaning && JSON.stringify(canonicalState(scene.state)) !== JSON.stringify(canonicalState(meaning.state))) errors.push('state does not match query');
    }
    if (!Array.isArray(scene.data)) errors.push('data must be an array');
    else {
      const roles = scene.data.map((entry) => entry && entry.role);
      if (new Set(roles).size !== roles.length) errors.push('data: role listed twice');
      scene.data.forEach((entry, index) => {
        const where = `/data/${index}`;
        if (!isObj(entry)) { errors.push(`${where} must be an object`); return; }
        const keys = entry.role === 'dataset' ? DATA_KEYS : DATA_KEYS.slice(0, 4);
        exactKeys(entry, keys, where);
        if (!DATA_ROLES.includes(entry.role)) errors.push(`${where}: unknown role ${entry.role}`);
        if (typeof entry.sha256 !== 'string' || !SHA256.test(entry.sha256)) errors.push(`${where}: sha256 must be 64 lowercase hex`);
        if (!Number.isInteger(entry.bytes) || entry.bytes < 0) errors.push(`${where}: bytes must be a non-negative integer`);
        if (entry.role === 'dataset') for (const key of ['dataset_id', 'dataset_revision', 'stage']) if (typeof entry[key] !== 'string' || entry[key] === '') errors.push(`${where}: ${key} must be a non-empty string`);
        if (meaning && DATA_ROLES.includes(entry.role) && meaning.paths[entry.role] !== entry.path) errors.push(`${where}: path ${entry.path} does not match query (${meaning.paths[entry.role]})`);
      });
      if (meaning) for (const role of DATA_ROLES) if (meaning.paths[role] !== null && !roles.includes(role)) errors.push(`data: missing ${role}`);
    }
    if (!isObj(scene.code)) errors.push('code must be an object');
    else {
      exactKeys(scene.code, CODE_KEYS, '/code');
      if (scene.code.kind !== 'resource_sha256') errors.push('code.kind must be resource_sha256');
      if (!Array.isArray(scene.code.scripts) || !scene.code.scripts.length) errors.push('code.scripts must be a non-empty array');
      else scene.code.scripts.forEach((script, index) => {
        if (!isObj(script)) { errors.push(`/code/scripts/${index} must be an object`); return; }
        exactKeys(script, ['path', 'sha256', 'bytes'], `/code/scripts/${index}`);
        if (!Number.isInteger(script.bytes) || script.bytes < 0) errors.push(`/code/scripts/${index}: bytes must be a non-negative integer`);
        if (typeof script.sha256 !== 'string' || !SHA256.test(script.sha256)) errors.push(`/code/scripts/${index}: sha256 must be 64 lowercase hex`);
        if (typeof script.path !== 'string' || !/^[A-Za-z0-9_./-]+\.js$/.test(script.path) || script.path.split('/').includes('..')) errors.push(`/code/scripts/${index}: path must be a repository-relative .js path`);
      });
      if (Array.isArray(scene.code.scripts) && JSON.stringify(scene.code.scripts.map((script) => script && script.path)) !== JSON.stringify(RESEARCH_SCRIPTS)) errors.push(`code.scripts must list exactly ${RESEARCH_SCRIPTS.join(', ')} in that order`);
      if (!Array.isArray(scene.code.upstream_assets) || scene.code.upstream_assets.some((asset) => typeof asset !== 'string')) errors.push('code.upstream_assets must be an array of strings');
    }
    return errors;
  }

  function canonicalState(state) {
    const view = state && state.view;
    return {
      year: state.year, lang: state.lang, research_date: state.research_date,
      view: view && [view.x, view.y, view.w, view.h].every(Number.isFinite) ? formatResearchView(view) : view,
      view_lock: state.view_lock, layer_visible: state.layer_visible, selected: state.selected,
    };
  }

  // Compare a valid scene with bytes fetched now. Data drift refuses the restore;
  // script drift does not (the same data can be viewed with newer code) but is
  // reported so the restored page can say so.
  function compareScene(scene, current) {
    const dataErrors = [];
    const codeNotes = [];
    for (const entry of scene.data) {
      const bytes = current.data && current.data[entry.role];
      if (!(bytes instanceof Uint8Array)) { dataErrors.push(`${entry.role} ${entry.path} 取不到`); continue; }
      const now = sha256Hex(bytes);
      if (now !== entry.sha256) dataErrors.push(`${entry.role} ${entry.path} sha256 记录 ${entry.sha256.slice(0, 12)}… 现在 ${now.slice(0, 12)}…`);
      if (bytes.length !== entry.bytes) dataErrors.push(`${entry.role} ${entry.path} 字节数 记录 ${entry.bytes} 现在 ${bytes.length}`);
      if (entry.role === 'dataset') {
        // The interpretation version is read from the bytes fetched now, not trusted from the file.
        let meta = null;
        try { meta = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)).meta || null; } catch (_) { meta = null; }
        if (!meta) dataErrors.push(`dataset ${entry.path} 读不出 meta`);
        else for (const key of ['dataset_id', 'dataset_revision', 'stage']) if (meta[key] !== entry[key]) dataErrors.push(`dataset ${key} 记录 ${entry[key]} 现在 ${meta[key]}`);
      }
    }
    for (const script of scene.code.scripts) {
      const bytes = current.scripts && current.scripts[script.path];
      if (!(bytes instanceof Uint8Array)) { codeNotes.push(`${script.path} 现在没有加载`); continue; }
      const now = sha256Hex(bytes);
      if (now !== script.sha256 || bytes.length !== script.bytes) codeNotes.push(`${script.path} 与场景记录不同（${script.sha256.slice(0, 12)}…/${script.bytes} 字节 → ${now.slice(0, 12)}…/${bytes.length} 字节）`);
    }
    return { dataErrors, codeNotes };
  }

  const api = { parseResearchParams, checkProvenanceManifest, provenanceFactText, provenanceSummary, parseResearchDate, isFeatureVisible, computeVisible, effectiveSpan, observedStateOn, isObservedVisibleOn, observedLabel, isFrontVisibleOn, frontLabel, pointMarks, featureLabelAnchor, researchMarkerScale, computeSuppressed, checkLegacyDrift, researchMask, featurePathData, SCENE_FORMAT, SCENE_VERSION, INVENTORY_PATH, RESEARCH_SCRIPTS, sha256Hex, parseResearchView, formatResearchView, parseSceneFlags, sceneStateFromQuery, buildScene, validateScene, compareScene };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SamResearchLayerCore = api;
})(globalThis);
