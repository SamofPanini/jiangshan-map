'use strict';

(function attachResearchLayerCore(root) {
  const LegacyFingerprint = root.SamLegacyFingerprint || (typeof require === 'function' ? require('./legacy_fingerprint.js') : null);

  function parseResearchParams(search) {
    const params = new URLSearchParams(search || '');
    const data = params.get('research');
    const sources = params.get('research_sources');
    if (data === null && sources === null) return { enabled: false, error: null };
    if (!data || !sources) return { enabled: false, error: 'research and research_sources must be supplied together' };
    const invalid = (value) => !/^[A-Za-z0-9_./-]+$/.test(value)
      || value.startsWith('/') || !/\.(?:geojson|json)$/.test(value)
      || value.split('/').some((segment) => segment === '' || segment === '..');
    if (invalid(data) || invalid(sources)) return { enabled: false, error: 'research paths must be repository-relative paths without .. segments' };
    return { enabled: true, dataPath: data, sourcesPath: sources, error: null };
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

  const api = { parseResearchParams, parseResearchDate, isFeatureVisible, computeVisible, effectiveSpan, observedStateOn, isObservedVisibleOn, observedLabel, isFrontVisibleOn, frontLabel, pointMarks, featureLabelAnchor, researchMarkerScale, computeSuppressed, checkLegacyDrift, researchMask, featurePathData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SamResearchLayerCore = api;
})(globalThis);
