// Placeholder people: NPCs and the player avatar. Simple, recognisable, cheap
// (≈ 600 triangles each). The character team swaps visuals at runtime with
// env.setNpcModel(id, object3D) / env.setPlayerModel(object3D); ids, positions
// and interaction hotspots stay the same.
import * as THREE from 'three';
import { textTexture } from './materials.js';

const DEG = Math.PI / 180;
const geo = {
  torso: new THREE.CapsuleGeometry(0.2, 0.42, 4, 10),
  head: new THREE.SphereGeometry(0.13, 14, 10),
  hair: new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI / 1.9),
  limb: new THREE.CapsuleGeometry(0.065, 0.55, 3, 8),
  arm: new THREE.CapsuleGeometry(0.05, 0.46, 3, 8),
  shoe: new THREE.BoxGeometry(0.11, 0.07, 0.24),
  shadow: new THREE.CircleGeometry(0.34, 20),
};
const skinTones = ['#c99a76', '#a87452', '#e0b896', '#8d5b3e', '#d4a682'];
const matCache = new Map();
const mat = (color, rough = 0.8) => {
  const k = color + rough;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return matCache.get(k);
};
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false });

/** Build a stylised standing figure (≈1.7 m). Front faces +Z. */
export function createFigure({ color = '#4d6b7a', skin, trousers = '#2d3338', hair = '#231c18', seed = 0 } = {}) {
  const g = new THREE.Group();
  const s = skin || skinTones[seed % skinTones.length];
  const parts = {};
  const add = (name, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    parts[name] = m;
    return m;
  };
  add('legL', geo.limb, mat(trousers), -0.1, 0.4, 0);
  add('legR', geo.limb, mat(trousers), 0.1, 0.4, 0);
  for (const [n, x] of [['shoeL', -0.1], ['shoeR', 0.1]]) add(n, geo.shoe, mat('#1b1d1f', 0.5), x, 0.035, 0.04);
  add('torso', geo.torso, mat(color), 0, 1.1, 0).scale.set(1, 1, 0.75);
  add('armL', geo.arm, mat(color), -0.27, 1.08, 0).rotation.z = 0.08;
  add('armR', geo.arm, mat(color), 0.27, 1.08, 0).rotation.z = -0.08;
  add('head', geo.head, mat(s, 0.7), 0, 1.6, 0.01);
  add('hair', geo.hair, mat(hair, 0.9), 0, 1.625, -0.005).rotation.x = -0.25;
  const shadow = new THREE.Mesh(geo.shadow, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  g.add(shadow);
  g.userData.parts = parts;
  return g;
}

/** Animate a figure: walking swing when `speed` > 0, gentle breathing otherwise. */
export function animateFigure(figure, time, speed = 0) {
  const p = figure.userData.parts;
  if (!p) return;
  const swing = speed > 0.05 ? Math.sin(time * 9) * Math.min(speed / 2.5, 1) * 0.6 : 0;
  p.legL.rotation.x = swing; p.legR.rotation.x = -swing;
  p.armL.rotation.x = -swing * 0.8; p.armR.rotation.x = swing * 0.8;
  p.torso.position.y = 1.1 + Math.sin(time * 1.8) * 0.006;
  p.head.position.y = 1.6 + Math.sin(time * 1.8) * 0.006;
  p.hair.position.y = 1.625 + Math.sin(time * 1.8) * 0.006;
}

function nameTag(text, sub) {
  const tex = textTexture([
    { text, font: '600 44px "Segoe UI", system-ui, sans-serif', color: '#ffffff' },
    ...(sub && sub !== text ? [{ text: sub, font: '400 30px "Segoe UI", system-ui, sans-serif', color: '#d9e6e3' }] : []),
  ], { width: 512, height: 140, bg: 'rgba(28,44,42,0.78)' });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sprite.scale.set(0.95, 0.26, 1);
  sprite.position.y = 2.05;
  sprite.renderOrder = 5;
  return sprite;
}

export class NpcManager {
  constructor(scene, { showNameTags = true } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    scene.add(this.group);
    this.npcs = new Map();
    this.showNameTags = showNameTags;
  }

  add(def, index = this.npcs.size) {
    const root = new THREE.Group();
    root.name = 'npc:' + def.id;
    root.position.set(...def.position);
    root.rotation.y = (def.rotationY || 0) * DEG;
    const visual = createFigure({ color: def.color, skin: def.skin, seed: index + 1 });
    root.add(visual);
    let tag = null;
    if (this.showNameTags) { tag = nameTag(def.name || def.id, def.role); root.add(tag); }
    root.userData.npcId = def.id;
    this.group.add(root);
    const npc = { id: def.id, def, root, visual, tag, phase: index * 1.7 };
    this.npcs.set(def.id, npc);
    return npc;
  }

  get(id) { return this.npcs.get(id); }

  /** Replace the placeholder body with a real character model (feet at y=0, facing +Z). */
  setModel(id, object3D) {
    const npc = this.npcs.get(id);
    if (!npc) throw new Error(`Unknown NPC "${id}"`);
    npc.root.remove(npc.visual);
    npc.visual = object3D;
    npc.root.add(object3D);
    return npc;
  }

  /** Change the name tag text (e.g. a career module casting "Manager" as "Puan Aisyah"). */
  setInfo(id, { name, role } = {}) {
    const npc = this.npcs.get(id);
    if (!npc) throw new Error(`Unknown NPC "${id}"`);
    if (name !== undefined) npc.def.name = name;
    if (role !== undefined) npc.def.role = role;
    if (npc.tag) {
      npc.root.remove(npc.tag);
      npc.tag.material.map.dispose(); npc.tag.material.dispose();
      npc.tag = nameTag(npc.def.name || id, npc.def.role);
      npc.root.add(npc.tag);
    }
  }

  /**
   * Walk an NPC along [[x, z], ...] waypoints (no pathfinding: give clear
   * waypoints). Resolves when the last point is reached; optional final
   * facing in degrees. A new walk replaces any walk in progress.
   */
  walk(id, path, { speed = 1.3, rotationY } = {}) {
    const npc = this.npcs.get(id);
    if (!npc) return Promise.reject(new Error(`Unknown NPC "${id}"`));
    npc.walk?.resolve(false);
    return new Promise(resolve => { npc.walk = { path: path.map(p => [...p]), speed, rotationY, resolve }; });
  }

  remove(id) {
    const npc = this.npcs.get(id);
    if (!npc) return;
    npc.walk?.resolve(false);
    this.group.remove(npc.root);
    this.npcs.delete(id);
  }

  update(time, reducedMotion, dt = 0.016) {
    for (const npc of this.npcs.values()) {
      let speed = 0;
      const w = npc.walk;
      if (w) {
        const p = npc.root.position;
        const [tx, tz] = w.path[0];
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        const step = w.speed * dt;
        if (d <= step) {
          p.x = tx; p.z = tz; w.path.shift();
          if (!w.path.length) {
            if (w.rotationY !== undefined) npc.root.rotation.y = w.rotationY * DEG;
            npc.walk = null; w.resolve(true);
          }
        } else {
          p.x += (dx / d) * step; p.z += (dz / d) * step;
          npc.root.rotation.y = Math.atan2(dx, dz);
          speed = w.speed;
        }
      }
      if (!reducedMotion || speed) animateFigure(npc.visual, time + npc.phase, speed);
    }
  }
}
