// Standalone harness: shows how a career module would consume the environment.
// Nothing here is part of the environment API — it only *uses* it.
import { createOfficeEnvironment, defaultAssets } from '../index.js';

const params = new URLSearchParams(location.search);
const office = createOfficeEnvironment(document.getElementById('office'), {
  quality: params.get('quality') || 'auto',
  spawn: params.get('spawn') || undefined,
  debug: params.has('debug'),
  // ?placeholders → ignore every GLB, to preview the procedural fallback office.
  assets: params.has('placeholders') ? Object.fromEntries(Object.keys(defaultAssets).map(id => [id, { enabled: false }])) : undefined,
});
window.office = office; // handy in DevTools: office.listInteractions(), office.walkTo('manager') …

const log = document.getElementById('log');
function addLog(type, text, cls = '') {
  const li = document.createElement('li');
  li.className = cls;
  li.innerHTML = `<b>${type}</b> ${text}`;
  log.prepend(li);
  while (log.children.length > 60) log.lastChild.remove();
}

office.on('interact', e => addLog('interact', `${e.id} <i>(${e.type}, via ${e.source})</i>`, 'interact'));
office.on('enter', e => { addLog('enter', e.id); document.querySelector(`[data-id="${e.id}"]`)?.classList.add('near'); });
office.on('leave', e => { addLog('leave', e.id); document.querySelector(`[data-id="${e.id}"]`)?.classList.remove('near'); });
office.on('focus', e => e && addLog('focus', e.id));
office.on('reset', e => addLog('reset', e.spawn));
office.on('camera', e => addLog('camera', e.mode));
office.on('quality', e => addLog('quality', 'pixel ratio → ' + e.pixelRatio));

// Example of a per-hotspot callback a teammate would write:
office.onInteract('manager', () => addLog('module', 'Manager hotspot used — a career module would open its dialogue here.'));

const ready = await office.ready;
addLog('ready', `quality=${ready.quality}, ${ready.interactions.length} interaction points`);

const list = document.getElementById('hotspots');
const all = office.listInteractions();
document.getElementById('count').textContent = `(${all.length})`;
for (const i of all) {
  const li = document.createElement('li');
  li.dataset.id = i.id;
  li.innerHTML = `<span class="t">${i.type}</span><code title="${i.label}">${i.id}</code>`;
  const go = document.createElement('button');
  go.type = 'button';
  go.textContent = 'Go';
  go.setAttribute('aria-label', `Walk to ${i.label} and interact`);
  go.addEventListener('click', () => { office.walkTo(i.id, { interact: true }); office.renderer.domElement.focus(); });
  li.append(go);
  list.append(li);
}

const assets = document.getElementById('assets');
for (const [id, r] of Object.entries(office.getAssetReport())) {
  const li = document.createElement('li');
  li.innerHTML = r.source === 'glb'
    ? `<span class="glb">GLB</span> ${id} <small>${r.file}</small>`
    : `<span class="ph">placeholder</span> ${id} <small>(${r.reason})</small>`;
  assets.append(li);
}

const debug = document.getElementById('debug');
debug.checked = params.has('debug');
debug.addEventListener('change', () => office.setDebug(debug.checked));

const stats = document.getElementById('stats');
let frames = 0, last = performance.now();
(function tick(now) {
  frames++;
  if (now - last > 1000) {
    const s = office.getStats();
    stats.textContent = `fps ${Math.round((frames * 1000) / (now - last))}\ndraw calls ${s.drawCalls}\ntriangles ${s.triangles.toLocaleString()}\ntextures ${s.textures}\nquality ${s.quality} @ ${s.pixelRatio}x`;
    frames = 0; last = now;
    document.body.dataset.ready = '1';
  }
  requestAnimationFrame(tick);
})(performance.now());
