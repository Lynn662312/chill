// Static batching: merge a subtree's plain meshes that share a material into
// one mesh per material. Cuts draw calls for box-built placeholders and walls
// (important on integrated GPUs) while keeping each object/wall its own node.
// Meshes with a name (display surfaces like 'screen' / 'board') are kept as-is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStaticMeshes(root, { keepNamed = true, includeTransparent = false } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o === root) return;
    if (keepNamed && o.name) return;
    if (!o.visible || Array.isArray(o.material) || (o.material.transparent && !includeTransparent)) return;
    const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  let removed = 0;
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const geos = meshes.map(m => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, meshes[0].material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    for (const m of meshes) m.parent.remove(m);
    root.add(mesh);
    removed += meshes.length - 1;
  }
  // Drop groups left empty by the merge.
  const empty = [];
  root.traverse(o => { if (o !== root && o.type === 'Group' && o.children.length === 0) empty.push(o); });
  empty.forEach(g => g.parent?.remove(g));
  return removed;
}
