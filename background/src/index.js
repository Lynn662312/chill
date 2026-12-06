// ─────────────────────────────────────────────────────────────────────────────
// CareerSim shared 3D office environment — public entry point.
//
//   import { createOfficeEnvironment } from './background/src/index.js';
//   const office = createOfficeEnvironment(document.getElementById('stage'));
//   office.onInteract('manager', (e) => openDialogue(e));     // per-hotspot
//   office.on('interact', (e) => console.log(e.id, e.type));   // or all of them
//   await office.ready;
//
// The environment contains NO career logic. It only reports which hotspot the
// player used; career modules decide what happens. See background/README.md.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { assets as defaultAssets } from './config/assets.js';
import { layout as defaultLayout } from './config/layout.js';
import { createMaterials } from './world/materials.js';
import { buildArchitecture } from './world/architecture.js';
import { createPlaceholderFactory } from './world/placeholders.js';
import { AssetLibrary } from './world/assetLibrary.js';
import { CollisionWorld } from './world/collision.js';
import { InteractionManager, INTERACTION_TYPES } from './world/interactions.js';
import { NpcManager } from './world/people.js';
import { PlayerController, isTyping } from './world/player.js';
import { createHud } from './ui/hud.js';

export { INTERACTION_TYPES, defaultLayout, defaultAssets };

const DEG = Math.PI / 180;

/**
 * @param {HTMLElement} container  Element to render into (sized by the host page).
 * @param {object} [options]
 * @param {object} [options.layout]         Replace or extend the layout (see config/layout.js).
 * @param {object} [options.assets]         Override asset registry entries by id (merged).
 * @param {string} [options.assetBaseUrl]   Where `models/...` paths resolve from. Default './'.
 * @param {'auto'|'low'|'medium'|'high'} [options.quality]
 * @param {boolean|object} [options.ui]     false = no built-in HUD; or { loading, prompt, controlsGuide, toolbar }.
 * @param {'nearby'|'all'|'none'} [options.markers]  Floating hotspot markers.
 * @param {boolean} [options.nameTags]      Show NPC name tags. Default true.
 * @param {string|number[]} [options.spawn] Spawn name from layout.spawns or [x, z].
 * @param {Record<string, Function>} [options.interactions]  { [interactionId]: callback }.
 * @param {Function} [options.onInteract]   Called for every interaction.
 * @param {boolean} [options.debug]         Draw collision boxes.
 * @param {Record<string, Function>} [options.placeholderBuilders]  Extra procedural placeholder types for a module:
 *                                          { [type]: (group, materials) => void }. Referenced by asset `placeholder`.
 */
export function createOfficeEnvironment(container, options = {}) {
  const layout = options.layout ? { ...defaultLayout, ...options.layout } : defaultLayout;
  const registry = { ...defaultAssets };
  for (const [id, entry] of Object.entries(options.assets || {})) registry[id] = { ...(registry[id] || {}), ...entry };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Events ──────────────────────────────────────────────────────────────
  const listeners = new Map();
  const emit = (type, detail) => {
    for (const fn of listeners.get(type) || []) {
      try { fn(detail); } catch (e) { console.error(`[office] "${type}" listener threw`, e); }
    }
    container.dispatchEvent(new CustomEvent('office:' + type, { detail }));
  };
  const on = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => listeners.get(type)?.delete(fn);
  };

  container.classList.add('cs-office');
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

  let renderer;
  const hud = options.ui === false ? null : createHud(container, options.ui ?? true, {
    toggleOverview: () => api.setCameraMode(player.mode === 'overview' ? 'follow' : 'overview'),
    reset: () => api.resetPlayer(),
    focusCanvas: () => renderer?.domElement.focus(),
  });

  // ── Renderer & quality ──────────────────────────────────────────────────
  try {
    renderer = new THREE.WebGLRenderer({ antialias: options.quality !== 'low', powerPreference: 'high-performance' });
  } catch (err) {
    hud?.error('WebGL is not available in this browser. The environment needs WebGL to render.');
    const failed = Promise.reject(err);
    failed.catch(() => {});
    emit('error', { message: 'WebGL unavailable', error: err });
    return { ready: failed, on, dispose() { hud?.dispose(); } };
  }
  const quality = resolveQuality(options.quality || 'auto', renderer);
  const Q = {
    low: { dpr: 1, shadows: false, shadowSize: 512 },
    medium: { dpr: Math.min(devicePixelRatio, 1.25), shadows: true, shadowSize: 1024 },
    high: { dpr: Math.min(devicePixelRatio, 2), shadows: true, shadowSize: 2048 },
  }[quality];
  let dpr = Q.dpr;
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // furniture is static → render shadows once
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', `3D office of ${layout.company.name}. Use W A S D to move, E to interact, H for help.`);
  container.prepend(canvas);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); emit('error', { message: 'WebGL context lost' }); hud?.error('The graphics context was lost. Reload the page to continue.'); });

  // ── Scene, camera, lights ───────────────────────────────────────────────
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dfe6e8');
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight('#fffdf6', '#b9b2a4', 1.25));
  const key = new THREE.DirectionalLight('#fff4e2', 1.7);
  key.position.set(6, 14, 5);
  key.castShadow = Q.shadows;
  if (Q.shadows) {
    const { minX, maxX, minZ, maxZ } = layout.room;
    Object.assign(key.shadow.camera, { left: minX - 1, right: maxX + 1, top: maxZ + 1, bottom: minZ - 1, near: 1, far: 40 });
    key.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    key.target.position.set((minX + maxX) / 2 - 1, 0, (minZ + maxZ) / 2 - 1);
  }
  scene.add(key, key.target);

  // ── World ───────────────────────────────────────────────────────────────
  const materials = createMaterials();
  const collision = new CollisionWorld({ minX: layout.room.minX + 0.1, maxX: layout.room.maxX - 0.1, minZ: layout.room.minZ + 0.1, maxZ: layout.room.maxZ - 0.1 });
  const arch = buildArchitecture({ layout, materials, collision });
  scene.add(arch.group);
  const placeholders = createPlaceholderFactory(materials, layout, options.placeholderBuilders);
  const manager = new THREE.LoadingManager();
  manager.onProgress = (url, loaded, total) => {
    const ratio = total ? loaded / total : 1;
    hud?.progress(0.1 + ratio * 0.85, `Loading models ${loaded}/${total}`);
    emit('progress', { loaded, total, ratio, url });
  };
  const library = new AssetLibrary({ registry, baseUrl: options.assetBaseUrl ?? './', placeholders, manager, maxAnisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) });
  const interactions = new InteractionManager({ scene, emit, markers: options.markers ?? 'nearby' });
  const npcs = new NpcManager(scene, { showNameTags: options.nameTags !== false });
  const player = new PlayerController({ scene, camera, dom: canvas, collision, cameraBlockers: arch.cameraBlockers, room: layout.room, options: options.player });
  const objects = new Map(); // objectId -> { object, collider }
  const furniture = new THREE.Group();
  furniture.name = 'furniture';
  scene.add(furniture);
  for (const [id, fn] of Object.entries(options.interactions || {})) interactions.on(id, fn);
  if (options.onInteract) on('interact', options.onInteract);

  let inputEnabled = true;
  let debugGroup = null;
  hud?.progress(0.05, 'Building office');

  // ── Load + place ────────────────────────────────────────────────────────
  const ready = (async () => {
    await library.preload(layout.objects.map(o => o.asset));
    for (const def of layout.objects) placeObject(def);
    layout.npcs.forEach((def, i) => addNpc(def, i));
    renderer.shadowMap.needsUpdate = true;
    api.teleport(options.spawn ?? layout.defaultSpawn);
    if (options.debug) api.setDebug(true);
    hud?.progress(1, 'Ready');
    hud?.loaded();
    const report = library.getReport();
    const detail = { assets: report, quality, interactions: interactions.list().map(i => i.id) };
    emit('ready', detail);
    return detail;
  })();
  ready.catch(err => { console.error('[office] failed to build', err); hud?.error(String(err?.message || err)); emit('error', { message: 'build failed', error: err }); });

  function placeObject(def) {
    let object, footprint = null;
    if (def.asset) {
      ({ object, footprint } = library.instantiate(def.asset));
    } else {
      object = new THREE.Group(); // pure hotspot
    }
    object.name = def.id;
    object.position.set(...def.position);
    object.rotation.y = (def.rotationY || 0) * DEG;
    if (def.scale) object.scale.setScalar(def.scale);
    furniture.add(object);
    object.updateMatrixWorld(true);
    let collider = null;
    if (footprint && def.collider !== false) {
      collider = collision.addFootprint({ x: def.position[0], z: def.position[2], rotationY: object.rotation.y, size: def.collider?.size || footprint.size, offset: def.collider?.offset || footprint.offset, id: def.id });
    }
    objects.set(def.id, { object, collider, def });
    for (const it of def.interactions || []) {
      const offset = new THREE.Vector3(...(it.offset || [0, 0, 0])).applyAxisAngle(new THREE.Vector3(0, 1, 0), object.rotation.y);
      interactions.add({ ...it, position: object.position.clone().add(offset), object: def.asset ? object : null });
    }
    return object;
  }

  async function addObject(def) {
    if (objects.has(def.id)) throw new Error(`Duplicate object id "${def.id}"`);
    if (def.asset) await library.preload([def.asset]);
    const obj = placeObject(def);
    renderer.shadowMap.needsUpdate = true;
    return obj;
  }

  function removeObject(id) {
    const entry = objects.get(id);
    if (!entry) return;
    furniture.remove(entry.object);
    if (entry.collider) collision.remove(entry.collider);
    for (const it of entry.def.interactions || []) interactions.remove(it.id);
    objects.delete(id);
    renderer.shadowMap.needsUpdate = true;
  }

  function addNpc(def, index) {
    const npc = npcs.add(def, index);
    collision.addFootprint({ x: def.position[0], z: def.position[2], size: [0.5, 0.5], id: 'npc:' + def.id });
    if (def.interaction) {
      interactions.add({ radius: 1.7, label: def.name, ...def.interaction, type: def.interaction.type || 'npc', position: [0, 1.6, 0], follow: npc.root, data: { npcId: def.id, ...(def.interaction.data || {}) } });
    }
    return npc;
  }

  // ── Input: keys & pointer ───────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let pointerDirty = false, lastPointerEvent = null;

  function useFocused(source) {
    const item = interactions.focused;
    if (item) interactions.trigger(item.id, source);
  }

  const onKeyDown = (e) => {
    if (!inputEnabled || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement && document.activeElement !== document.body && !container.contains(document.activeElement)) return;
    switch (e.code) {
      case 'KeyE': case 'Enter': if (e.code === 'KeyE' || document.activeElement === canvas) { useFocused('keyboard'); e.preventDefault(); } break;
      case 'Tab': if (document.activeElement === canvas && interactions.focusInfo().count > 1) { interactions.cycle(); e.preventDefault(); } break;
      case 'KeyR': api.resetPlayer(); break;
      case 'KeyV': api.setCameraMode(player.mode === 'overview' ? 'follow' : 'overview'); break;
      case 'KeyH': hud?.toggleHelp(); break;
      case 'Escape': player.stop(); break;
      case 'Backquote': api.setDebug(!debugGroup); break;
    }
  };
  window.addEventListener('keydown', onKeyDown);

  function setPointer(e) {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
  }
  const onPointerMove = (e) => { lastPointerEvent = e; pointerDirty = true; };
  const onPointerLeave = () => { interactions.setHovered(null); canvas.style.cursor = ''; };
  const onClick = (e) => {
    if (player.consumeDrag() || !inputEnabled) return;
    canvas.focus({ preventScroll: true });
    setPointer(e);
    const item = interactions.pick(raycaster);
    if (item) { api.walkTo(item.id, { interact: true }); return; }
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(floorPlane, hit) && collision.isFree(hit.x, hit.z, player.radius)) player.walkTo(hit.x, hit.z);
  };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);

  // ── Resize & loop ───────────────────────────────────────────────────────
  const resize = () => {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    canvas.style.width = '100%'; canvas.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const clock = new THREE.Clock();
  let frameTimes = [], adaptTimer = 0, running = true, lastFocusKey = '';
  const facing = new THREE.Vector3();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;
    player.enabled = inputEnabled;
    player.update(dt, t, reducedMotion);
    facing.set(Math.sin(player.root.rotation.y), 0, Math.cos(player.root.rotation.y));
    interactions.update(player.root.position, t, { reducedMotion, facing });
    npcs.update(t, reducedMotion, dt);
    if (pointerDirty && lastPointerEvent) {
      pointerDirty = false;
      setPointer(lastPointerEvent);
      const hov = inputEnabled ? interactions.pick(raycaster) : null;
      interactions.setHovered(hov);
      canvas.style.cursor = hov ? 'pointer' : '';
    }
    const info = interactions.focusInfo();
    const fk = (interactions.focused?.id || '') + info.index + '/' + info.count + inputEnabled;
    if (fk !== lastFocusKey) {
      lastFocusKey = fk;
      hud?.showPrompt(inputEnabled && interactions.focused ? interactions.get(interactions.focused.id) : null, info);
    }
    renderer.render(scene, camera);
    // Adaptive resolution: if the GPU struggles for ~2 s, render fewer pixels.
    frameTimes.push(dt);
    if (frameTimes.length > 60) frameTimes.shift();
    adaptTimer += dt;
    if (adaptTimer > 2 && frameTimes.length === 60) {
      adaptTimer = 0;
      const avg = frameTimes.reduce((a, b) => a + b, 0) / 60;
      if (avg > 1 / 28 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); emit('quality', { pixelRatio: dpr }); }
    }
  }
  renderer.setAnimationLoop(frame);

  // ── Public API ──────────────────────────────────────────────────────────
  const api = {
    /** Resolves when models are loaded and the office is ready ({ assets, quality, interactions }). */
    ready,
    scene, camera, renderer,
    /** Subscribe: 'ready' | 'progress' | 'interact' | 'focus' | 'enter' | 'leave' | 'reset' | 'camera' | 'error' | 'quality'. Returns an unsubscribe fn. */
    on,
    off(type, fn) { listeners.get(type)?.delete(fn); },
    /** Callback for one interaction id. Returns an unsubscribe fn. */
    onInteract(id, fn) { return interactions.on(id, fn); },
    listInteractions() { return interactions.list(); },
    getInteraction(id) { return interactions.get(id); },
    /** Add a hotspot at runtime: { id, type, label, position:[x,y,z], radius, onInteract, data }. */
    addInteraction(def) { return interactions.add(def); },
    removeInteraction(id) { interactions.remove(id); },
    setInteractionEnabled(id, enabled) { interactions.setEnabled(id, enabled); },
    /** Relabel a hotspot for your module: { label?, prompt?, radius?, priority?, data? }. */
    updateInteraction(id, patch) { return interactions.update(id, patch); },
    /** Marker look: 'default' | 'active' | 'done' | 'hidden'. */
    setInteractionState(id, state) { interactions.setState(id, state); },
    triggerInteraction(id) { return interactions.trigger(id, 'api'); },
    /** Walk to a hotspot (or [x, z]). With { interact: true } it is used on arrival. */
    walkTo(target, { interact = false } = {}) {
      if (Array.isArray(target)) { player.walkTo(target[0], target[1]); return true; }
      const item = interactions.items.get(target);
      if (!item) return false;
      const p = interactions.worldPosition(item, new THREE.Vector3());
      const me = player.root.position;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      const inReach = () => interactions.distanceTo(item, player.root.position) <= item.radius + 0.05;
      const done = () => {
        if (interact && inReach()) interactions.trigger(item.id, 'click');
        else if (interact) hud?.toast('Can’t reach that from here — try walking closer.');
      };
      if (d <= item.radius * 0.95) { done(); return true; }
      const stand = Math.min(item.radius * 0.6, d);
      const ax = p.x + ((me.x - p.x) / d) * stand, az = p.z + ((me.z - p.z) / d) * stand;
      const free = collision.nearestFree(ax, az, player.radius);
      player.walkTo(free.x, free.z, done, 0.2);
      return true;
    },
    /** Move the player instantly to a named spawn or [x, z]. */
    teleport(target, rotationY) {
      const s = typeof target === 'string' ? layout.spawns[target] : null;
      if (s) player.setPosition(s.position[0], s.position[2], rotationY ?? s.rotationY);
      else if (Array.isArray(target)) player.setPosition(target[0], target[target.length === 3 ? 2 : 1], rotationY ?? 180);
      else throw new Error(`Unknown spawn "${target}"`);
    },
    resetPlayer() {
      const spawn = options.spawn ?? layout.defaultSpawn;
      api.teleport(spawn);
      if (player.mode !== 'follow') api.setCameraMode('follow');
      hud?.toast('Position reset');
      emit('reset', { spawn });
    },
    getPlayerPosition() { const p = player.root.position; return [p.x, p.y, p.z]; },
    getPlayer() { return player.root; },
    setPlayerModel(object3D) { player.setModel(object3D); },
    /** Pause movement + interactions (e.g. while a dialogue is open). Rendering continues. */
    setInputEnabled(enabled) { inputEnabled = !!enabled; if (!enabled) player.stop(); },
    setCameraMode(mode) {
      player.setMode(mode);
      arch.ceiling.visible = mode !== 'overview';
      hud?.setOverview(mode === 'overview');
      emit('camera', { mode });
    },
    addNpc(def) { const n = addNpc(def, npcs.npcs.size); renderer.shadowMap.needsUpdate = true; return n.root; },
    removeNpc(id) { npcs.remove(id); collision.removeById('npc:' + id); for (const i of interactions.list()) if (i.data?.npcId === id) interactions.remove(i.id); },
    getNpc(id) { return npcs.get(id)?.root || null; },
    /** Rename an NPC's name tag: { name?, role? }. */
    setNpcInfo(id, info) { npcs.setInfo(id, info); const it = interactions.list().find(i => i.data?.npcId === id); if (it && info.name) interactions.update(it.id, { label: info.name }); },
    /** Walk an NPC through [[x,z], ...] waypoints. Resolves true when it arrives. */
    async moveNpc(id, path, opts) {
      collision.removeById('npc:' + id);
      const arrived = await npcs.walk(id, path, opts);
      const p = npcs.get(id)?.root.position;
      if (p) collision.addFootprint({ x: p.x, z: p.z, size: [0.5, 0.5], id: 'npc:' + id });
      return arrived;
    },
    /** Put an NPC at [x, z] instantly (e.g. when restoring a saved game). */
    placeNpc(id, [x, z], rotationY) {
      const npc = npcs.get(id);
      if (!npc) return false;
      npc.walk?.resolve(false); npc.walk = null;
      npc.root.position.set(x, 0, z);
      if (rotationY !== undefined) npc.root.rotation.y = rotationY * DEG;
      collision.removeById('npc:' + id);
      collision.addFootprint({ x, z, size: [0.5, 0.5], id: 'npc:' + id });
      renderer.shadowMap.needsUpdate = true;
      return true;
    },
    /** Place a prop at runtime: { id, asset, position, rotationY?, interactions? }. Loads its GLB if needed. */
    addObject(def) { return addObject(def); },
    removeObject(id) { removeObject(id); },
    /** Swap an NPC's placeholder body for a real character (feet at y=0, facing +Z). */
    setNpcModel(id, object3D) { npcs.setModel(id, object3D); renderer.shadowMap.needsUpdate = true; },
    getObject(id) { return objects.get(id)?.object || null; },
    /** Put an image/canvas/texture on a display surface ('screen' | 'board' mesh) of a placed object. */
    setSurface(objectId, surfaceName, source) {
      const obj = objects.get(objectId)?.object;
      const mesh = obj?.getObjectByName(surfaceName);
      if (!mesh) return false;
      const tex = source.isTexture ? source : new THREE.CanvasTexture(source);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      mesh.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      return true;
    },
    getAssetReport() { return library.getReport(); },
    /** Register (or override) an asset entry before addObject() uses it. */
    registerAsset(id, entry) { registry[id] = { ...(registry[id] || {}), ...entry }; library.report.delete(id); library.templates.delete(id); },
    /** Re-render static shadows after moving furniture or swapping models. */
    refreshShadows() { renderer.shadowMap.needsUpdate = true; },
    getStats() { const i = renderer.info; return { drawCalls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, pixelRatio: dpr, quality }; },
    setDebug(on) {
      if (debugGroup) { scene.remove(debugGroup); debugGroup.traverse(o => o.geometry?.dispose()); debugGroup = null; }
      if (!on) return;
      debugGroup = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: '#ff3366', wireframe: true });
      for (const b of collision.boxes) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, 0.4, b.maxZ - b.minZ), m);
        mesh.position.set((b.minX + b.maxX) / 2, 0.2, (b.minZ + b.maxZ) / 2);
        debugGroup.add(mesh);
      }
      for (const i of interactions.items.values()) {
        const p = interactions.worldPosition(i, new THREE.Vector3());
        const ring = new THREE.Mesh(new THREE.RingGeometry(i.radius - 0.03, i.radius, 40), new THREE.MeshBasicMaterial({ color: '#33aaff', side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.03, p.z);
        debugGroup.add(ring);
      }
      scene.add(debugGroup);
    },
    /** Stop / restart the render loop (e.g. when the 3D view is hidden). */
    pause() { running = false; renderer.setAnimationLoop(null); },
    resume() { if (!running) { running = true; clock.getDelta(); renderer.setAnimationLoop(frame); } },
    dispose() {
      api.pause();
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      player.dispose();
      interactions.dispose();
      library.dispose();
      placeholders.dispose();
      arch.dispose();
      materials.dispose();
      envTex.dispose();
      scene.traverse(o => { if (o.isMesh || o.isLine || o.isSprite) o.geometry?.dispose?.(); });
      renderer.dispose();
      canvas.remove();
      hud?.dispose();
      container.classList.remove('cs-office');
      listeners.clear();
    },
  };
  return api;
}

function resolveQuality(requested, renderer) {
  if (requested !== 'auto') return requested;
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
    if (/nvidia|geforce|rtx|radeon rx|apple m\d/i.test(name)) return 'high';
  } catch { /* fall through */ }
  return 'medium'; // integrated GPUs (Intel / AMD APU) and unknown devices
}
