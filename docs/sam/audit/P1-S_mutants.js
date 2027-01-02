#!/usr/bin/env node
'use strict';

// P1-S mutation self-check. Each mutant replaces exact text in js/sam/research_layer_core.js,
// js/sam/research_layer.js or the intake block of index.html, runs the listed tests (stopping at the first
// failure) and must make one fail; every file is restored after each mutant.
// Usage (from the repository root): node docs/sam/audit/P1-S_mutants.js [label prefix ...]

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const CORE = 'js/sam/research_layer_core.js';
const LAYER = 'js/sam/research_layer.js';
const HTML = 'index.html';
const SCENE = ['scripts/sam/research_scene.test.js'];
const ALL = ['scripts/sam/research_scene.test.js', 'scripts/sam/research_layer_core.test.js', 'scripts/sam/upstream_intake_loader.test.js'];
const MUTANTS = [
  ['C1 sha256 length word wrong', CORE, SCENE, 'const bitsLow = (length * 8) >>> 0;', 'const bitsLow = (length * 8 + 8) >>> 0;'],
  ['C2 research_view width not bounded', CORE, SCENE, 'if (!(w >= VIEW_MIN_W && w <= VIEW_MAX_W)) throw', 'if (false) throw'],
  ['C3 research_view accepts exponent numbers', CORE, SCENE, "!/^-?\\d+(?:\\.\\d+)?$/.test(part)", "!/^-?[\\d.e]+$/.test(part)"],
  ['C4 flags accept any value', CORE, SCENE, "if (values.length > 1 || values[0] !== allowed) throw", 'if (false) throw'],
  ['C5 selected without provenance allowed', CORE, SCENE, "if (selected !== null && params.get('research_provenance') === null) throw", 'if (false) throw'],
  ['C6 state/query consistency not checked', CORE, SCENE, "errors.push('state does not match query');", ''],
  ['C7 data path vs query not checked', CORE, SCENE, "errors.push(`${where}: path ${entry.path} does not match query (${meaning.paths[entry.role]})`);", ''],
  ['C8 missing data role allowed', CORE, SCENE, "if (meaning.paths[role] !== null && !roles.includes(role)) errors.push(`data: missing ${role}`);", ''],
  ['C9 unknown keys allowed', CORE, SCENE, "for (const key of Object.keys(value)) if (!keys.includes(key)) errors.push(`${where}: unknown key ${key}`);", ''],
  ['C10 data drift does not refuse', CORE, SCENE, 'if (now !== entry.sha256) dataErrors.push(', 'if (now !== entry.sha256) codeNotes.push('],
  ['C11 missing file does not refuse', CORE, SCENE, "if (!(bytes instanceof Uint8Array)) { dataErrors.push(`${entry.role} ${entry.path} 取不到`); continue; }", 'if (!(bytes instanceof Uint8Array)) continue;'],
  ['L1 research_view not written', LAYER, SCENE, "if (camera && [camera.x, camera.y, camera.w, camera.h].every(Number.isFinite)) params.set('research_view', Core.formatResearchView(camera));", ''],
  ['L2 initial view not applied', LAYER, SCENE, '      app._applyCamera(true);\n    }\n    if (app._urlSyncArmed) app._writeUrlState();', '    }\n    if (app._urlSyncArmed) app._writeUrlState();'],
  ['L3 view lock does not cover step animation', LAYER, SCENE, 'if (state.viewLock && timelineStepDepth > 0) return undefined;', ''],
  ['L4 view lock does not cover milestone framing', LAYER, SCENE, '    if (state.viewLock) return false;\n    return originalFrameMilestoneAnchors', '    return originalFrameMilestoneAnchors'],
  ['L5 lock blocks every camera flight', LAYER, SCENE, 'if (state.viewLock && timelineStepDepth > 0) return undefined;', 'if (state.viewLock) return undefined;'],
  ['L6 camera settle does not sync URL', LAYER, SCENE, '    const result = originalFinishCameraMotion.apply(this, args);\n    syncUrl(this);', '    const result = originalFinishCameraMotion.apply(this, args);'],
  ['L7 hidden layer flag not written', LAYER, SCENE, "if (!state.enabled) params.set('research_visible', '0');", ''],
  ['L8 restored selection not applied', LAYER, SCENE, 'dataset.features.some((feature) => feature.id === state.pendingSelected)) state.selected = state.pendingSelected;', 'dataset.features.some((feature) => feature.id === state.pendingSelected)) state.selected = null;'],
  ['L9 unknown selection not reported', LAYER, SCENE, 'else state.sceneNote = `场景里选中的要素 ${state.pendingSelected} 不在当前数据或出处清单里，未恢复选中`;', ''],
  ['L10 malformed view ignored', LAYER, SCENE, 'try { initialView = Core.parseResearchView(window.location.search); flags = Core.parseSceneFlags(window.location.search); } catch (error) { parsed.error = error.message; }', 'try { initialView = Core.parseResearchView(window.location.search); flags = Core.parseSceneFlags(window.location.search); } catch (error) { /* ignored */ }'],
  ['L11 stepTimelineNode not required', LAYER, SCENE, "'_frameMilestoneAnchors', 'stepTimelineNode'];", "'_frameMilestoneAnchors'];"],
  ['H1 failed intake drops research_view', HTML, ALL, "'research_provenance', 'research_view', 'research_visible'", "'research_provenance', 'research_visible'"],
  ['H2 failure notice back at bottom:100px', HTML, ALL, "status.style.cssText = 'position:fixed;left:8px;top:' + top + 'px;", "status.style.cssText = 'position:fixed;left:8px;bottom:100px;"],
  // Acceptance B fixes (Sam 2027-01-02「都照建议」).
  ['F1a touch long press selects again', LAYER, SCENE, "if (press.pointerType === 'touch' && ((app && app.longPressTriggered) || now() - press.time >= LONG_PRESS_MS)) return;", ''],
  ['F1b only upstream flag guards long press', LAYER, SCENE, '((app && app.longPressTriggered) || now() - press.time >= LONG_PRESS_MS)', '(app && app.longPressTriggered)'],
  ['F2 notice ignores open search results', HTML, ALL, "status.style.visibility = results && results.classList && !results.classList.contains('is-hidden') ? 'hidden' : 'visible';", "status.style.visibility = 'visible';"],
  ['F3a dataset revision not compared', CORE, SCENE, "for (const key of ['dataset_id', 'dataset_revision', 'stage']) if (meta[key] !== entry[key]) dataErrors.push(", "for (const key of ['dataset_id', 'stage']) if (meta[key] !== entry[key]) dataErrors.push("],
  ['F3b byte count not compared', CORE, SCENE, 'if (bytes.length !== entry.bytes) dataErrors.push(', 'if (false) dataErrors.push('],
  ['F3c script list not enforced', CORE, SCENE, 'JSON.stringify(scene.code.scripts.map((script) => script && script.path)) !== JSON.stringify(RESEARCH_SCRIPTS)', 'false'],
  ['F6a official URL keeps new research params', HTML, ALL, "if (k === 'research' || k.indexOf('research_') === 0) q.delete(k);", "if (['research', 'research_sources', 'research_date', 'research_provenance'].indexOf(k) !== -1) q.delete(k);"],
  ['F6b official URL strips research-like names', HTML, ALL, "k === 'research' || k.indexOf('research_') === 0", "k.indexOf('research') === 0"],
  ['S1 lock also freezes person stepping', LAYER, SCENE, '    if (this.activePerson || this.activeCustomRoute) return originalStepTimelineNode.apply(this, args);\n', ''],
  ['S2 research_view twice accepted', CORE, SCENE, "if (values.length > 1) throw new Error('research_view must appear once');", ''],
  ['S3 unknown selection not dropped from URL at once', LAYER, SCENE, "        if (window.atlasApp && window.atlasApp._urlSyncArmed) window.atlasApp._writeUrlState();\n", ''],
];
const only = process.argv.slice(2);
const selected = only.length ? MUTANTS.filter(([label]) => only.some((prefix) => label.startsWith(prefix))) : MUTANTS;
const originals = new Map([CORE, LAYER, HTML].map((file) => [file, fs.readFileSync(path.join(root, file))]));
let caught = 0;
try {
  for (const [label, file, tests, from, to] of selected) {
    const target = path.join(root, file);
    let text = originals.get(file).toString('utf8');
    const froms = Array.isArray(from) ? from : [from];
    const tos = Array.isArray(to) ? to : [to];
    froms.forEach((part, index) => {
      const count = text.split(part).length - 1;
      if (count !== 1) throw new Error(`${label}: expected exactly one match, found ${count}`);
      text = text.replace(part, tos[index]);
    });
    fs.writeFileSync(target, text);
    let failed = null;
    for (const test of tests) {
      const result = childProcess.spawnSync(process.execPath, [path.join(root, test)], { cwd: root, encoding: 'utf8' });
      if (result.status !== 0) { failed = `${path.basename(test)} exit ${result.status}; last passing ${((result.stdout.match(/^ok (\d+) /gm) || []).pop() || 'ok 0').trim()}`; break; }
    }
    fs.writeFileSync(target, originals.get(file));
    if (failed) { caught += 1; process.stdout.write(`CAUGHT ${label} (${failed})\n`); } else process.stdout.write(`SURVIVED ${label}\n`);
  }
} finally {
  for (const [file, buffer] of originals) fs.writeFileSync(path.join(root, file), buffer);
}
for (const [file, buffer] of originals) if (!fs.readFileSync(path.join(root, file)).equals(buffer)) throw new Error(`${file} not restored`);
process.stdout.write(`P1-S mutants: ${caught}/${selected.length} caught; files restored byte for byte\n`);
process.exitCode = caught === selected.length ? 0 : 1;
