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

  const api = { parseResearchParams, checkProvenanceManifest, provenanceFactText, provenanceSummary, parseResearchDate, isFeatureVisible, computeVisible, effectiveSpan, observedStateOn, isObservedVisibleOn, observedLabel, isFrontVisibleOn, frontLabel, pointMarks, featureLabelAnchor, researchMarkerScale, computeSuppressed, checkLegacyDrift, researchMask, featurePathData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SamResearchLayerCore = api;
})(globalThis);
