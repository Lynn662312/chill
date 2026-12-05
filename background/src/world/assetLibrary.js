// Loads GLB models listed in config/assets.js once each, normalises them
// (orientation, scale, base on floor) and hands out cheap clones that share
// geometry, materials and textures. Anything missing, disabled or failing to
// load is replaced by a procedural placeholder so the office always renders.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const DEG = Math.PI / 180;

export class AssetLibrary {
  constructor({ registry, baseUrl = './', placeholders, manager, maxAnisotropy = 4 }) {
    this.registry = registry;
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
    this.placeholders = placeholders;
    this.loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    this.templates = new Map(); // assetId -> { object, size }
    this.report = new Map();    // assetId -> { source: 'glb' | 'placeholder', reason?, file? }
    this.maxAnisotropy = maxAnisotropy;
  }

  /** Load every enabled GLB referenced by `assetIds` (deduplicated, in parallel). */
  async preload(assetIds) {
    const ids = [...new Set(assetIds)].filter(Boolean);
    await Promise.all(ids.map(id => this.#load(id)));
    return this.getReport();
  }

  async #load(id) {
    if (this.templates.has(id) || this.report.has(id)) return;
    const entry = this.registry[id];
    if (!entry) { this.report.set(id, { source: 'placeholder', reason: 'not in asset registry' }); return; }
    if (!entry.file || entry.enabled === false) {
      this.report.set(id, { source: 'placeholder', reason: entry.file ? 'disabled in config' : 'no model yet' });
      return;
    }
    const url = /^(https?:)?\/\//.test(entry.file) || entry.file.startsWith('/') ? entry.file : this.baseUrl + entry.file;
    try {
      const gltf = await this.loader.loadAsync(url);
      this.templates.set(id, this.#normalise(gltf.scene, entry));
      this.report.set(id, { source: 'glb', file: entry.file });
    } catch (err) {
      console.warn(`[office] model for "${id}" failed to load (${url}); using placeholder.`, err);
      this.report.set(id, { source: 'placeholder', reason: 'load failed: ' + (err?.message || err), file: entry.file });
    }
  }

  #normalise(scene, entry) {
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = entry.castShadow !== false;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        // Hi3D exports metallic = 1 + a metal/rough map; damp it so furniture
        // doesn't read as chrome under the cheap environment lighting.
        if (m.metalness !== undefined && entry.maxMetalness !== null) m.metalness = Math.min(m.metalness, entry.maxMetalness ?? 0.35);
        if (m.map) m.map.anisotropy = this.maxAnisotropy;
      }
    });
    const pivot = new THREE.Group();
    const inner = new THREE.Group();
    inner.rotation.y = (entry.rotationY || 0) * DEG;
    inner.add(scene);
    pivot.add(inner);
    pivot.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(pivot);
    const size = box.getSize(new THREE.Vector3());
    const fit = entry.fit || {};
    let s = 1;
    if (fit.scale) s = fit.scale;
    else if (fit.height) s = fit.height / size.y;
    else if (fit.width) s = fit.width / size.x;
    else if (fit.depth) s = fit.depth / size.z;
    else if (fit.max) s = fit.max / Math.max(size.x, size.y, size.z);
    inner.scale.setScalar(s);
    pivot.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(pivot);
    const center = box.getCenter(new THREE.Vector3());
    inner.position.set(-center.x, -box.min.y, -center.z);
    if (entry.offset) inner.position.add(new THREE.Vector3(...entry.offset));
    pivot.updateMatrixWorld(true);
    const finalSize = new THREE.Box3().setFromObject(pivot).getSize(new THREE.Vector3());
    return { object: pivot, size: finalSize };
  }

  /**
   * Create an instance of an asset. Returns { object, source, footprint } where
   * footprint is { size: [w, d], offset: [x, z] } or null (walk-through).
   */
  instantiate(id) {
    const entry = this.registry[id] || {};
    const template = this.templates.get(id);
    let object, source, size;
    if (template) {
      object = template.object.clone(true);
      size = template.size;
      source = 'glb';
    } else {
      object = this.placeholders.create(entry.placeholder || id);
      size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      source = 'placeholder';
    }
    object.userData.assetId = id;
    object.userData.assetSource = source;
    let footprint = null;
    if (entry.collider !== false) {
      if (entry.collider?.size) footprint = { size: entry.collider.size, offset: entry.collider.offset || [0, 0] };
      else {
        const k = entry.colliderScale ?? 0.9;
        footprint = { size: [size.x * k, size.z * k], offset: [0, 0] };
      }
      // A placeholder can be smaller than the configured GLB collider — never
      // block more than ~10 % beyond what is actually drawn.
      if (source === 'placeholder' && entry.collider?.size) {
        footprint.size = [Math.min(footprint.size[0], size.x * 1.1), Math.min(footprint.size[1], size.z * 1.1)];
      }
    }
    return { object, source, footprint, size };
  }

  getReport() {
    return Object.fromEntries(this.report);
  }

  dispose() {
    for (const { object } of this.templates.values()) {
      object.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) m[k]?.dispose();
          m.dispose();
        }
      });
    }
    this.templates.clear();
  }
}
