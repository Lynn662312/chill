// Generic interaction hotspots. Knows nothing about careers: it only tracks
// stable ids, positions and radii, highlights what is in reach, and emits
// events. Career modules decide what an interaction *means*.
import * as THREE from 'three';

export const INTERACTION_TYPES = [
  'reception', 'workstation', 'computer', 'telephone', 'meeting-table',
  'planning-board', 'presentation-screen', 'manager', 'npc', 'document',
];

const VERBS = {
  reception: 'Check in at', workstation: 'Sit at', computer: 'Use', telephone: 'Use',
  'meeting-table': 'Join', 'planning-board': 'View', 'presentation-screen': 'View',
  manager: 'Talk to', npc: 'Talk to', document: 'Read',
};
const COLORS = {
  reception: '#d9a441', workstation: '#3d8f80', computer: '#3d7fbf', telephone: '#8a6bbf',
  'meeting-table': '#c2763d', 'planning-board': '#c9a227', 'presentation-screen': '#5b8fd1',
  manager: '#d0564b', npc: '#d0564b', document: '#7d8f3d',
};

export class InteractionManager {
  constructor({ scene, emit, markers = 'nearby' }) {
    this.scene = scene;
    this.emit = emit;
    this.markerMode = markers; // 'all' | 'nearby' | 'none'
    this.items = new Map();
    this.callbacks = new Map(); // id -> Set<fn>
    this.inRange = new Set();
    this.focused = null;
    this.hovered = null;
    this.group = new THREE.Group();
    this.group.name = 'interactions';
    scene.add(this.group);
    this.pickables = [];

    this.markerGeo = new THREE.OctahedronGeometry(0.09, 0);
    this.proxyGeo = new THREE.BoxGeometry(1, 1, 1);
    this.proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const outlineGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.outline = new THREE.LineSegments(outlineGeo, new THREE.LineBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.95, depthTest: false }));
    this.outline.renderOrder = 10;
    this.outline.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 40), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.hoverOutline = this.outline.clone();
    this.hoverOutline.material = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthTest: false });
    this.group.add(this.outline, this.ring, this.hoverOutline);
  }

  /**
   * Register a hotspot.
   * def: { id, type, label?, position: [x,y,z] | Vector3, radius?, priority?, prompt?,
   *        data?, enabled?, onInteract?, object? (Object3D to highlight & click),
   *        follow? (Object3D whose position the hotspot tracks, e.g. an NPC) }
   */
  add(def) {
    if (!def.id) throw new Error('Interaction needs an id');
    if (this.items.has(def.id)) throw new Error(`Duplicate interaction id "${def.id}"`);
    const position = def.position instanceof THREE.Vector3 ? def.position.clone() : new THREE.Vector3(...(def.position || [0, 1, 0]));
    const item = {
      id: def.id,
      type: def.type || 'generic',
      label: def.label || def.id,
      prompt: def.prompt || `${VERBS[def.type] || 'Interact with'} ${def.label || def.id}`,
      position,
      radius: def.radius ?? 1.8,
      priority: def.priority ?? 0,
      data: def.data || {},
      enabled: def.enabled !== false,
      object: def.object || null,
      follow: def.follow || null,
      state: 'default',
    };
    // Invisible pick proxy: cheap click target instead of raycasting dense GLBs.
    const proxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
    proxy.userData.interactionId = item.id;
    this.#fitProxy(item, proxy);
    item.proxy = proxy;
    (item.follow || this.group).add(proxy);
    this.pickables.push(proxy);
    // Floating marker
    const marker = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color: COLORS[item.type] || '#ffd166', transparent: true, opacity: 0.9 }));
    marker.userData.interactionId = item.id;
    item.marker = marker;
    this.group.add(marker);
    this.items.set(item.id, item);
    if (def.onInteract) this.on(item.id, def.onInteract);
    return this.#public(item);
  }

  #fitProxy(item, proxy) {
    if (item.object && !item.follow) {
      const box = new THREE.Box3().setFromObject(item.object);
      const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.3, 0.3, 0.3));
      proxy.scale.copy(size).multiplyScalar(1.05);
      proxy.position.copy(box.getCenter(new THREE.Vector3()));
      item.bounds = { center: proxy.position.clone(), size: proxy.scale.clone() };
    } else if (item.follow) {
      proxy.scale.set(0.7, 1.8, 0.7);
      proxy.position.set(0, 0.9, 0);
      item.bounds = null;
    } else {
      proxy.scale.set(0.6, 0.6, 0.6);
      proxy.position.copy(item.position);
      item.bounds = { center: item.position.clone(), size: proxy.scale.clone() };
    }
  }

  remove(id) {
    const item = this.items.get(id);
    if (!item) return;
    item.proxy.parent?.remove(item.proxy);
    this.group.remove(item.marker);
    item.marker.material.dispose();
    this.pickables = this.pickables.filter(p => p !== item.proxy);
    this.items.delete(id);
    this.callbacks.delete(id);
    if (this.focused === item) this.#setFocus(null);
    this.inRange.delete(id);
  }

  get(id) { const i = this.items.get(id); return i ? this.#public(i) : null; }
  list() { return [...this.items.values()].map(i => this.#public(i)); }

  /** Change label / prompt / radius / priority / data of an existing hotspot. */
  update(id, patch = {}) {
    const i = this.items.get(id);
    if (!i) return null;
    for (const k of ['label', 'prompt', 'radius', 'priority', 'data']) if (patch[k] !== undefined) i[k] = patch[k];
    if (patch.label !== undefined && patch.prompt === undefined) i.prompt = `${VERBS[i.type] || 'Interact with'} ${patch.label}`;
    if (this.focused === i) this.emit('focus', this.#public(i));
    return this.#public(i);
  }

  setEnabled(id, enabled) {
    const i = this.items.get(id);
    if (i) i.enabled = enabled;
  }

  /** Visual state for markers: 'default' | 'active' (attention) | 'done' (dimmed). */
  setState(id, state) {
    const i = this.items.get(id);
    if (i) i.state = state;
  }

  on(id, fn) {
    if (!this.callbacks.has(id)) this.callbacks.set(id, new Set());
    this.callbacks.get(id).add(fn);
    return () => this.callbacks.get(id)?.delete(fn);
  }

  worldPosition(item, target = new THREE.Vector3()) {
    if (item.follow) return target.copy(item.follow.position).add(new THREE.Vector3(0, item.position.y, 0));
    return target.copy(item.position);
  }

  /** Find the hotspot hit by a raycaster (proxies only). */
  pick(raycaster) {
    const hit = raycaster.intersectObjects(this.pickables, false)[0];
    if (!hit) return null;
    const item = this.items.get(hit.object.userData.interactionId);
    return item && item.enabled ? item : null;
  }

  distanceTo(item, playerPos) {
    const p = this.worldPosition(item, _v);
    return Math.hypot(p.x - playerPos.x, p.z - playerPos.z);
  }

  /** Per-frame update: proximity events, focus, markers and highlight. */
  update(playerPos, time, { reducedMotion = false, facing = null } = {}) {
    const candidates = [];
    for (const item of this.items.values()) {
      const d = this.distanceTo(item, playerPos);
      const near = item.enabled && d <= item.radius;
      if (near && !this.inRange.has(item.id)) { this.inRange.add(item.id); this.emit('enter', this.#public(item)); }
      if (!near && this.inRange.has(item.id)) { this.inRange.delete(item.id); this.emit('leave', this.#public(item)); }
      if (near) {
        // Closer, higher-priority and in-front-of-the-player hotspots win.
        let score = d / item.radius - item.priority * 0.35;
        if (facing && d > 0.2) {
          const p = this.worldPosition(item, _v);
          const dot = ((p.x - playerPos.x) * facing.x + (p.z - playerPos.z) * facing.z) / d;
          score += (1 - dot) * 0.3;
        }
        candidates.push({ item, score });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    const key = candidates.map(c => c.item.id).sort().join('|');
    if (key !== this.candidateKey) { this.candidateKey = key; this.cycleIndex = 0; }
    this.candidates = candidates.map(c => c.item);
    const best = this.candidates.length ? this.candidates[this.cycleIndex % this.candidates.length] : null;
    for (const item of this.items.values()) {
      const d = this.distanceTo(item, playerPos);
      // markers
      const m = item.marker;
      const show = item.enabled && this.markerMode !== 'none' && (this.markerMode === 'all' || d < 9 || item.state === 'active') && item.state !== 'hidden';
      m.visible = show;
      if (show) {
        const base = this.worldPosition(item, _v);
        const top = item.bounds ? item.bounds.center.y + item.bounds.size.y / 2 : base.y + 1.2;
        m.position.set(base.x, Math.max(top + 0.35, 1.1) + (reducedMotion ? 0 : Math.sin(time * 2 + d) * 0.05), base.z);
        if (item.follow) m.position.y = 2.35;
        m.rotation.y = reducedMotion ? 0 : time * 1.2;
        const focused = item === best;
        // 'active' = the current goal: visible from anywhere, larger and pulsing.
        m.scale.setScalar(focused ? 1.6 : item.state === 'active' ? 2.1 + (reducedMotion ? 0 : Math.sin(time * 4) * 0.25) : 1);
        m.material.opacity = item.state === 'done' ? 0.35 : 0.9;
      }
    }
    if (best !== this.focused) this.#setFocus(best);
    this.#placeHighlight(this.outline, this.focused, time, true);
    this.#placeHighlight(this.hoverOutline, this.hovered && this.hovered !== this.focused ? this.hovered : null, time, false);
  }

  #placeHighlight(outline, item, time, withRing) {
    if (!item) {
      outline.visible = false;
      if (withRing) this.ring.visible = false;
      return;
    }
    outline.visible = true;
    if (item.follow) {
      outline.position.copy(item.follow.position).add(new THREE.Vector3(0, 0.95, 0));
      outline.scale.set(0.75, 1.9, 0.75);
    } else {
      outline.position.copy(item.bounds.center);
      outline.scale.copy(item.bounds.size).multiplyScalar(1.04);
    }
    outline.material.opacity = 0.65 + Math.sin(time * 5) * 0.3;
    if (withRing) {
      this.ring.visible = true;
      const p = this.worldPosition(item, _v);
      this.ring.position.set(p.x, 0.02, p.z);
      this.ring.scale.setScalar(1 + Math.sin(time * 4) * 0.06);
    }
  }

  #setFocus(item) {
    this.focused = item;
    this.emit('focus', item ? this.#public(item) : null);
  }

  setHovered(item) { this.hovered = item; }

  /** Cycle focus between hotspots currently in reach (Tab key). */
  cycle() {
    if ((this.candidates?.length || 0) > 1) this.cycleIndex = (this.cycleIndex + 1) % this.candidates.length;
  }

  /** How many hotspots are in reach and which one (1-based) is focused. */
  focusInfo() {
    const n = this.candidates?.length || 0;
    return { count: n, index: n ? (this.cycleIndex % n) + 1 : 0 };
  }

  /** Fire an interaction (from key, click or code). Returns false if unknown/disabled. */
  trigger(id, source = 'api', extra = {}) {
    const item = this.items.get(id);
    if (!item || !item.enabled) return false;
    const detail = { ...this.#public(item), source, ...extra };
    for (const fn of this.callbacks.get(id) || []) {
      try { fn(detail); } catch (e) { console.error(`[office] onInteract("${id}") threw`, e); }
    }
    this.emit('interact', detail);
    return true;
  }

  #public(item) {
    const p = this.worldPosition(item, new THREE.Vector3());
    return {
      id: item.id, type: item.type, label: item.label, prompt: item.prompt,
      position: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)],
      radius: item.radius, priority: item.priority, enabled: item.enabled, state: item.state,
      data: item.data,
    };
  }

  dispose() {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.markerGeo.dispose(); this.proxyGeo.dispose(); this.proxyMat.dispose();
    this.outline.geometry.dispose(); this.outline.material.dispose(); this.hoverOutline.material.dispose();
    this.ring.geometry.dispose(); this.ring.material.dispose();
    this.scene.remove(this.group);
  }
}

const _v = new THREE.Vector3();
