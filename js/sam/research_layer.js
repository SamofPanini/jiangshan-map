'use strict';

(function bootstrapResearchLayer(window) {
  const rawParams = new URLSearchParams(window.location.search);
  if (!rawParams.has('research') && !rawParams.has('research_sources') && !rawParams.has('research_provenance')) return;
  (function installResearchLayer() {
  const Core = window.SamResearchLayerCore;
  const Contract = window.SamResearchContract;
  const LegacyFingerprint = window.SamLegacyFingerprint;
  if (!Core || !Contract || !LegacyFingerprint) {
    // Fail closed and visibly: index.html must load research_contract.js and
    // legacy_fingerprint.js and research_layer_core.js before this file.
    const missing = [!Core && 'SamResearchLayerCore', !Contract && 'SamResearchContract', !LegacyFingerprint && 'SamLegacyFingerprint'].filter(Boolean).join(', ');
    const message = `研究图层未启用：缺少 ${missing}（检查 index.html 的 script 顺序）`;
    console.error(message);
    // The parser-inserted loader already reports network errors once at DOM ready.
    if (window.__samIntakeFailed && window.__samIntakeFailed.length) return;
    window.addEventListener('DOMContentLoaded', () => {
      const node = document.createElement('div');
      node.className = 'sam-research-fatal';
      node.textContent = message;
      node.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;background:#7a1f1f;color:#fff;padding:6px 10px;font:12px sans-serif;border-radius:4px';
      document.body.appendChild(node);
    });
    return;
  }
  const parsed = Core.parseResearchParams(window.location.search);
  if (!parsed.enabled && !parsed.error) return;

  let researchDate = null;
  try { researchDate = Core.parseResearchDate(window.location.search); } catch (error) { parsed.error = error.message; }
  const state = { ready: false, enabled: true, dataset: null, sources: null, inventory: null, researchDate, error: parsed.error, errors: [], provenance: null, provenanceError: null, selected: null };
  const wantsProvenance = Boolean(parsed.provenancePath);
  let panel;

  function reportError(category, errors) {
    state.ready = false;
    state.error = category;
    state.errors = errors || [];
    console.error('Sam research layer error:', category, state.errors);
    renderPanel();
  }

  function panelText() {
    if (state.error) return `研究图层未启用\n${state.error}\n${state.errors.slice(0, 5).map((item) => `${item.code || 'E_CONFIG'} ${item.path || item.legacy_id || '/'}`).join('\n')}`;
    const app = window.atlasApp;
    const year = app ? app.year : '—';
    const visible = state.ready ? Core.computeVisible(state.dataset, year, state.researchDate) : [];
    const yearVisible = state.ready ? Core.computeVisible(state.dataset, year) : [];
    const drawable = visible.filter((feature) => feature.geometry !== null);
    const withoutGeometry = visible.length - drawable.length;
    const suppressed = state.ready ? Core.computeSuppressed(visible, state.enabled) : [];
    const unknown = state.ready ? state.dataset.features.filter((feature) => (feature.properties.valid.from_status === 'unknown' || feature.properties.valid.to_status === 'unknown') && feature.properties.review_state !== 'rejected' && feature.properties.review_state !== 'superseded').length : 0;
    const meta = state.dataset.meta;
    const yearFronts = yearVisible.filter((feature) => feature.properties.feature_type === 'flood_front' && feature.properties.observed);
    const starts = yearFronts.map((feature) => feature.properties.observed.date_from).filter(Boolean).sort();
    const ends = yearFronts.map((feature) => feature.properties.observed.date_to).filter(Boolean).sort();
    const visibleFronts = visible.filter((feature) => feature.properties.feature_type === 'flood_front' && feature.properties.observed);
    const possibleCount = state.researchDate ? visible.filter((feature) => Core.observedStateOn(feature, state.researchDate) === 'possible').length : 0;
    const frontSummary = `本年 flood_front ${yearFronts.length} 个（日期范围 ${starts.length ? `[${starts[0]}, ${ends[ends.length - 1]}) 半开` : '无'}）${state.researchDate ? `；${state.researchDate} 可见 ${visibleFronts.length} 个` : ''}${possibleCount ? `；四类中日期未定 ${possibleCount} 个` : ''}`;
    const counts = ['flood_front', 'flood_extent', 'flood_mainstream', 'breach'].map((type) => `${type} ${yearVisible.filter((feature) => feature.properties.feature_type === type).length} 个`).join('；');
    return `${meta.dataset_id}\nrevision ${meta.dataset_revision}; ${meta.stage}${meta.synthetic === true ? '\nSYNTHETIC / 非史料' : ''}\n年份 ${year}；可见 ${visible.length}；可绘制要素 ${drawable.length}；无几何要素 ${withoutGeometry}；压制旧条目 ${suppressed.length}；年代未知未显示 ${unknown}\n${frontSummary}\n本年 ${counts}${drawable.length === 0 ? '\n本年无研究数据' : ''}`;
  }

  function renderPanel() {
    if (!document.body) return;
    if (!panel) {
      const style = document.createElement('style');
      style.textContent = '#sam-research-layer-status{position:fixed;right:12px;bottom:12px;z-index:30;max-width:290px;padding:8px 10px;background:#fffdf0e8;border:1px solid #856f36;border-radius:4px;color:#332b19;font:12px/1.4 sans-serif;white-space:pre-wrap}#sam-research-layer-status label{display:block;margin-top:6px}#sam-research-layer-status .sam-synthetic{color:#a40000;font-weight:700}';
      document.head.appendChild(style);
      panel = document.createElement('section');
      panel.id = 'sam-research-layer-status';
      document.body.appendChild(panel);
    }
    panel.replaceChildren();
    const text = document.createElement('div');
    text.textContent = panelText();
    if (state.ready && state.dataset.meta.synthetic === true) text.className = 'sam-synthetic';
    panel.appendChild(text);
    if (!state.error) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox'; input.checked = state.enabled;
      input.addEventListener('change', () => { state.enabled = input.checked; const app = window.atlasApp; if (app) { app._buildTerrainRivers(); if (typeof app._rescaleSvgTypography === 'function') app._rescaleSvgTypography(); } renderPanel(); });
      label.append(input, ' 显示研究图层');
      panel.appendChild(label);
    }
    if (!state.error && wantsProvenance) {
      // P1-11: provenance on click/tap (tooltips are invisible on iPad).
      const box = document.createElement('div');
      box.className = 'sam-provenance';
      if (state.provenanceError) box.textContent = `出处清单不可用：${state.provenanceError}`;
      else if (!state.provenance) box.textContent = '出处清单加载中…';
      else if (state.selected === null) box.textContent = '点选（或轻触）一个研究要素查看出处';
      else {
        const body = document.createElement('div');
        body.textContent = Core.provenanceSummary(state.provenance, state.selected);
        const close = document.createElement('button');
        close.type = 'button'; close.textContent = '关闭出处';
        close.addEventListener('click', () => { state.selected = null; renderPanel(); });
        box.append(body, close);
      }
      panel.appendChild(box);
    }
  }
  const selectFeature = (id) => { if (!state.provenance) return; state.selected = id; renderPanel(); };
  const makeSelectable = (node, feature) => { if (wantsProvenance) node.addEventListener('click', () => selectFeature(feature.id)); };

  if (parsed.error) { reportError('配置错误', [{ code: 'E_CONFIG', path: '/', message: parsed.error }]); return; }
  const Controller = window.HistoricalAtlasController;
  if (!Controller || !Controller.prototype || typeof Controller.prototype._hydroMask !== 'function' || typeof Controller.prototype._buildTerrainRivers !== 'function' || typeof Controller.prototype._rescaleSvgTypography !== 'function' || typeof Controller.prototype._urlStateParams !== 'function') {
    reportError('与当前上游版本不兼容', [{ code: 'E_COMPAT', path: '/HistoricalAtlasController' }]);
    return;
  }
  if (window.__samResearchIntakeWrappedParams && Controller.prototype._urlStateParams !== window.__samResearchIntakeWrappedParams) {
    reportError('与当前上游版本不兼容', [{ code: 'E_COMPAT', path: '/HistoricalAtlasController', message: 'research intake wrapper replaced before installation' }]);
    return;
  }
  const originalUrlStateParams = window.__samResearchIntakeOriginalParams || Controller.prototype._urlStateParams;
  const originalHydroMask = Controller.prototype._hydroMask;
  const originalBuildTerrainRivers = Controller.prototype._buildTerrainRivers;
  const originalRescaleSvgTypography = Controller.prototype._rescaleSvgTypography;
  const wrapperMarker = typeof Symbol === 'function' ? Symbol('samResearchLayerWrapper') : '__samResearchLayerWrapper__';

  const wrappedUrlStateParams = function wrappedUrlStateParams(...args) {
    const params = originalUrlStateParams.apply(this, args);
    params.set('research', parsed.dataPath);
    params.set('research_sources', parsed.sourcesPath);
    if (researchDate !== null) params.set('research_date', researchDate);
    if (wantsProvenance) params.set('research_provenance', parsed.provenancePath);
    return params;
  };
  wrappedUrlStateParams[wrapperMarker] = true;
  Controller.prototype._urlStateParams = wrappedUrlStateParams;

  const wrappedHydroMask = function wrappedHydroMask(year) {
    const original = originalHydroMask.call(this, year);
    if (!state.ready) return original;
    const y = year === undefined ? this.year : year;
    const mask = `${original}|${Core.researchMask(state.dataset, y, state.enabled)}`;
    renderPanel();
    return mask;
  };
  wrappedHydroMask[wrapperMarker] = true;
  Controller.prototype._hydroMask = wrappedHydroMask;
  const updateResearchMarkerScale = (controller) => {
    const svg = controller.grpRivers && controller.grpRivers.ownerSVGElement;
    const group = svg && typeof svg.querySelector === 'function' ? svg.querySelector('#grp-sam-research') : null;
    if (!group || typeof group.querySelectorAll !== 'function') return;
    const viewportWidth = typeof window.innerWidth === 'number' ? window.innerWidth : 1280;
    const scale = Core.researchMarkerScale(controller.camera && controller.camera.w, viewportWidth);
    group.querySelectorAll('.sam-research-point').forEach((point) => point.setAttribute('r', (2.8 * scale).toFixed(3)));
    group.querySelectorAll('.sam-research-hit-point').forEach((point) => point.setAttribute('r', (9 * scale).toFixed(3)));
    const matrix = typeof group.getScreenCTM === 'function' ? group.getScreenCTM() : null;
    const screenX = matrix && Math.hypot(matrix.a, matrix.b);
    const screenY = matrix && Math.hypot(matrix.c, matrix.d);
    group.querySelectorAll('.sam-research-breach').forEach((mark) => {
      if (!(screenX > 0 && screenY > 0 && Number.isFinite(screenX) && Number.isFinite(screenY))) { mark.setAttribute('d', ''); return; }
      const x = 4 / screenX; const y = 4 / screenY;
      mark.setAttribute('d', `M${-x} ${-y}L${x} ${y}M${-x} ${y}L${x} ${-y}`);
    });
    group.querySelectorAll('.sam-research-front-label').forEach((label) => { label.style.fontSize = `${(6.2 * scale).toFixed(3)}px`; });
  };
  const wrappedRescaleSvgTypography = function wrappedRescaleSvgTypography(...args) {
    const result = originalRescaleSvgTypography.apply(this, args);
    updateResearchMarkerScale(this);
    return result;
  };
  wrappedRescaleSvgTypography[wrapperMarker] = true;
  Controller.prototype._rescaleSvgTypography = wrappedRescaleSvgTypography;
  const wrappedBuildTerrainRivers = function wrappedBuildTerrainRivers() {
    if (!state.ready) return originalBuildTerrainRivers.call(this);
    const visible = Core.computeVisible(state.dataset, this.year, state.researchDate);
    const suppressed = new Set(Core.computeSuppressed(visible, state.enabled));
    const originalData = this.hydroData;
    const filteredData = { ...originalData };
    const kinds = { rivers: 'river', lakes: 'lake', labels: 'label' };
    for (const key of Object.keys(kinds)) filteredData[key] = (originalData[key] || []).filter((item, index) => {
      const entry = state.inventory.entries.find((candidate) => candidate.kind === kinds[key] && candidate.index === index);
      return !entry || !suppressed.has(entry.legacy_id);
    });
    try {
      try { this.hydroData = filteredData; originalBuildTerrainRivers.call(this); } finally { this.hydroData = originalData; }
      const svg = this.grpRivers && this.grpRivers.ownerSVGElement;
      if (svg) {
        let group = svg.querySelector('#grp-sam-research');
        if (!group) { group = document.createElementNS('http://www.w3.org/2000/svg', 'g'); group.id = 'grp-sam-research'; this.grpRivers.parentNode.insertBefore(group, this.grpRivers.nextSibling); }
        group.replaceChildren();
        const sourceById = new Map(state.sources.map((source) => [source.source_id, source]));
        const frontDates = visible.filter((feature) => ['flood_front', 'flood_extent', 'flood_mainstream', 'breach'].includes(feature.properties.feature_type) && feature.properties.observed).map((feature) => feature.properties.observed.date_from).filter(Boolean).sort();
        const frontColor = (feature) => {
          if (!feature.properties.observed || !frontDates.length) return '#c96b79';
          const index = frontDates.indexOf(feature.properties.observed.date_from);
          const factor = frontDates.length < 2 ? 0.5 : index / (frontDates.length - 1);
          const channel = (light, dark) => Math.round(light + (dark - light) * factor).toString(16).padStart(2, '0');
          return `#${channel(216, 157)}${channel(143, 31)}${channel(154, 49)}`;
        };
        const titleText = (feature) => {
          const valid = feature.properties.valid;
          const claims = feature.properties.claims.map((claim) => { const source = sourceById.get(claim.source_id); return `${source ? source.title : claim.source_id}: ${claim.locator}`; }).join('\n');
          const observed = feature.properties.observed;
          const derivation = feature.properties.derivation;
          const details = [feature.id, `valid [${valid.from_status === 'known' ? valid.from : valid.from_status}, ${valid.to_status === 'known' ? valid.to : valid.to_status}) half-open`];
          const hasObserved = state.dataset.meta.schema_version !== '0.1.0';
          if (hasObserved && observed !== null && observed !== undefined) details.push(`observed [${observed.date_from}, ${observed.date_to}) half-open; part_of_day=${observed.part_of_day}; as_written=${observed.as_written}${Object.prototype.hasOwnProperty.call(observed, 'span') ? `; span=${observed.span}; span_basis=${observed.span_basis}` : ''}`);
          if (hasObserved && derivation !== null && derivation !== undefined) details.push(`derivation method=${derivation.method}; gcp_set_id=${derivation.gcp_set_id}; note=${derivation.note}`);
          details.push(feature.properties.evidence_mode, feature.properties.review_state, claims);
          return details.join('\n');
        };
        const appendTitle = (node, feature) => {
          const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
          title.textContent = titleText(feature);
          node.appendChild(title);
        };
        for (const feature of visible) {
          if (!state.enabled || !feature.geometry) continue;
          const possible = Core.observedStateOn(feature, state.researchDate) === 'possible' ? ' sam-observed-possible' : '';
          if (feature.geometry.type === 'Point' || feature.geometry.type === 'MultiPoint') {
            for (const mark of Core.pointMarks(feature.geometry, (lon, lat) => this.projector.toScreen(lon, lat))) {
              const breach = feature.properties.feature_type === 'breach';
              const circle = document.createElementNS('http://www.w3.org/2000/svg', breach ? 'path' : 'circle');
              if (breach) circle.setAttribute('transform', `translate(${mark[0]} ${mark[1]})`);
              else { circle.setAttribute('cx', mark[0]); circle.setAttribute('cy', mark[1]); circle.setAttribute('r', '2.8'); }
              circle.setAttribute('data-feature-id', feature.id); circle.setAttribute('class', (breach ? 'sam-research-breach' : 'sam-research-point') + possible);
              circle.setAttribute('style', `--sam-front-fill:${frontColor(feature)}`);
              appendTitle(circle, feature); group.appendChild(circle);
              makeSelectable(circle, feature);
              if (wantsProvenance) {
                const hit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                hit.setAttribute('cx', mark[0]); hit.setAttribute('cy', mark[1]); hit.setAttribute('r', '9');
                hit.setAttribute('class', 'sam-research-hit-point'); hit.setAttribute('data-hit-for', feature.id);
                makeSelectable(hit, feature); group.appendChild(hit);
              }
              const labelText = ['flood_front', 'flood_extent', 'flood_mainstream', 'breach'].includes(feature.properties.feature_type) ? Core.observedLabel(feature) : '';
              if (labelText) {
                const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                label.setAttribute('x', mark[0] + 4.5); label.setAttribute('y', mark[1] - 4.5);
                label.setAttribute('class', 'sam-research-front-label' + possible); label.textContent = labelText;
                group.appendChild(label);
              }
            }
            continue;
          }
          const d = Core.featurePathData(feature.geometry, (lon, lat) => this.projector.toScreen(lon, lat));
          if (!d) continue;
          const shape = feature.geometry.type.includes('Polygon') ? 'polygon' : 'line';
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', d); path.setAttribute('data-feature-id', feature.id);
          path.setAttribute('class', `sam-research-${shape} sam-evidence-${feature.properties.evidence_mode} sam-type-${feature.properties.feature_type}${possible}`);
          if (['flood_extent', 'flood_mainstream'].includes(feature.properties.feature_type)) path.setAttribute('style', `--sam-observed-color:${frontColor(feature)}`);
          if (shape === 'polygon') path.setAttribute('fill-rule', 'evenodd');
          if (wantsProvenance) {
            const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            hit.setAttribute('d', d); hit.setAttribute('class', 'sam-research-hit-line'); hit.setAttribute('data-hit-for', feature.id);
            makeSelectable(hit, feature); group.appendChild(hit);
          }
          appendTitle(path, feature); group.appendChild(path);
          makeSelectable(path, feature);
          const labelText = ['flood_front', 'flood_extent', 'flood_mainstream', 'breach'].includes(feature.properties.feature_type) ? Core.observedLabel(feature) : '';
          const labelMark = labelText ? Core.featureLabelAnchor(feature.geometry, (lon, lat) => this.projector.toScreen(lon, lat)) : null;
          if (labelMark) {
            const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            label.setAttribute('x', labelMark[0] + 4.5); label.setAttribute('y', labelMark[1] - 4.5);
            label.setAttribute('class', 'sam-research-front-label' + possible); label.textContent = labelText;
            group.appendChild(label);
          }
        }
        updateResearchMarkerScale(this);
      }
      this.activeHydroMask = this._hydroMask(this.year);
    } catch (error) {
      state.ready = false;
      try {
        this.hydroData = originalData;
        originalBuildTerrainRivers.call(this);
      } catch (recoveryError) {
        console.error('Sam research layer recovery error:', recoveryError);
      } finally {
        this.hydroData = originalData;
      }
      reportError('研究图层渲染失败', [{ code: 'E_RENDER', path: '/', message: error.message }]);
      return;
    }
    renderPanel();
  };
  wrappedBuildTerrainRivers[wrapperMarker] = true;
  Controller.prototype._buildTerrainRivers = wrappedBuildTerrainRivers;

  const style = document.createElement('style');
  style.textContent = '.sam-research-line,.sam-research-polygon{fill:none;stroke:#9d1f31;stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:stroke}.sam-research-polygon{fill:#9d1f3133;pointer-events:all}.sam-research-point{fill:var(--sam-front-fill,#d98f9a);stroke:#9d1f31;stroke-width:.65;vector-effect:non-scaling-stroke;pointer-events:all}.sam-research-front-label{font-family:var(--serif-stack);font-size:6.2px;font-weight:600;fill:#9d1f31;pointer-events:none;paint-order:stroke fill;stroke:#fff7e6;stroke-width:1.3px;stroke-linejoin:round}.sam-research-breach{fill:none;stroke:var(--sam-front-fill,#9d1f31);stroke-width:1.2;vector-effect:non-scaling-stroke;pointer-events:stroke}.sam-evidence-reconstructed{stroke-dasharray:12 6}.sam-evidence-schematic{stroke-dasharray:2 5}.sam-evidence-hypothesis{stroke-dasharray:1 5;opacity:.55}.sam-research-line.sam-type-flood_extent{stroke:var(--sam-observed-color,#9d1f31);stroke-width:1.2;stroke-dasharray:none;opacity:1}.sam-research-line.sam-type-flood_mainstream{stroke:var(--sam-observed-color,#9d1f31);stroke-width:1.6;stroke-dasharray:5 3;opacity:1;filter:brightness(.75)}.sam-research-line.sam-observed-possible,.sam-research-polygon.sam-observed-possible,.sam-research-point.sam-observed-possible,.sam-research-breach.sam-observed-possible,.sam-research-front-label.sam-observed-possible{opacity:.45}';
  if (wantsProvenance) style.textContent += '.sam-research-hit-line{fill:none;stroke:transparent;stroke-width:16;vector-effect:non-scaling-stroke;pointer-events:stroke;cursor:pointer}.sam-research-hit-point{fill:transparent;stroke:none;pointer-events:all;cursor:pointer}#sam-research-layer-status .sam-provenance{margin-top:6px;padding-top:4px;border-top:1px solid #856f36;max-height:45vh;overflow:auto}#sam-research-layer-status .sam-provenance button{margin-top:4px;font:inherit}';
  document.head.appendChild(style);

  let urls;
  try {
    const page = new URL(window.location.href);
    const sameOrigin = (value) => {
      const url = new URL(value, page.href);
      if (url.origin !== page.origin) throw new Error('research paths must resolve to the page origin');
      return url.href;
    };
    urls = [sameOrigin(parsed.dataPath), sameOrigin(parsed.sourcesPath), sameOrigin('docs/sam/audit/hydro_inventory_d138671.json')];
    if (wantsProvenance) urls.push(sameOrigin(parsed.provenancePath));
  } catch (error) {
    reportError('配置错误', [{ code: 'E_CONFIG', path: '/', message: error.message }]);
    return;
  }
  Promise.all(urls.map((url) => fetch(url)))
    .then((responses) => Promise.all(responses.map((response) => { if (!response.ok) throw new Error(`fetch failed: ${response.url} (${response.status})`); return response.json(); })))
    .then(async ([dataset, sources, inventory, provenance]) => {
      const validation = Contract.validateDataset({ dataset, sources, legacyInventory: inventory });
      if (validation.errors.length) return reportError('研究数据不合格', validation.errors);
      const ids = dataset.features.flatMap((feature) => feature.properties.supersedes);
      const drift = await Core.checkLegacyDrift(inventory, window.HYDRO_DATA, ids);
      if (drift.length) return reportError('上游水系数据已变动，替代关系需重核', drift);
      if (Controller.prototype._urlStateParams !== wrappedUrlStateParams || Controller.prototype._hydroMask !== wrappedHydroMask || Controller.prototype._buildTerrainRivers !== wrappedBuildTerrainRivers || Controller.prototype._rescaleSvgTypography !== wrappedRescaleSvgTypography) {
        return reportError('与当前上游版本不兼容', [{ code: 'E_COMPAT', path: '/HistoricalAtlasController', message: 'research layer wrappers were replaced after installation' }]);
      }
      state.dataset = dataset; state.sources = sources; state.inventory = inventory; state.ready = true;
      if (wantsProvenance) {
        const provenanceErrors = Core.checkProvenanceManifest(provenance, dataset);
        if (provenanceErrors.length) { state.provenanceError = provenanceErrors.slice(0, 3).join('；'); console.error('Sam research provenance error:', provenanceErrors); } else state.provenance = provenance;
      }
      const refresh = () => { const app = window.atlasApp; if (app) { app._buildTerrainRivers(); if (typeof app._rescaleSvgTypography === 'function') app._rescaleSvgTypography(); } renderPanel(); };
      if (window.atlasApp) refresh(); else window.addEventListener('DOMContentLoaded', refresh, { once: true });
    })
    .catch((error) => reportError('加载失败', [{ code: 'E_FETCH', path: '/', message: error.message }]));
  })();
})(window);
