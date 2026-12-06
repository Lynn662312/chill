// Builds the desk keyboard prop from the supplied Hi3D scan. Run from background/:
//   node tools/prepare-keyboard.mjs && node tools/prepare-interiors.mjs
// The source 3d_assets/keyboard.glb is only read. It is a raw scan bundle: a keyboard tilted ~25 degrees,
// a floating mug, a mouse on a pad and stray fragments, normalised into a ~0.92 m box with 0.5 M triangles.
// This keeps only the keyboard, lays it flat, scales it to a real full-size keyboard (0.44 m wide) with
// its feet on y = 0 and its centre on the origin, and makes it light enough for a laptop GPU.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const WIDTH_M = 0.44;
const TARGET_TRIS = 12000;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '../../3d_assets/keyboard.glb');
const out = path.resolve(here, '../public/models/interiors/keyboard.glb');

const doc = await io.read(source);
const meshes = doc.getRoot().listMeshes();
if (meshes.length !== 1 || meshes[0].listPrimitives().length !== 1) throw new Error('Unexpected keyboard scan layout');
const primitive = meshes[0].listPrimitives()[0];
const p = primitive.getAttribute('POSITION').getArray();
const indices = primitive.getIndices().getArray();

// 1. The keyboard is the slab between the mug (behind and above it) and the mouse pad (in front and below).
const inKeyboard = (x, y, z) => x > -0.47 && x < 0.47 && z > -0.265 && z < 0.085 && y > -0.16 && y < 0.045;
const kept = [];
for (let t = 0; t < indices.length; t += 3) {
  const corners = [indices[t], indices[t + 1], indices[t + 2]];
  // Every corner inside: the scan has long slivers that bridge to the mug and the pad.
  if (corners.every(i => inKeyboard(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]))) kept.push(...corners);
}
if (kept.length < indices.length * 0.4 || kept.length > indices.length * 0.95) throw new Error('Unexpected keyboard crop: ' + kept.length / 3);
primitive.getIndices().setArray(Uint32Array.from(kept));
compactPrimitive(primitive);
// compactPrimitive swaps in new accessors: read the cropped positions from the primitive again.
const position = primitive.getAttribute('POSITION');

// 2. Lay it flat: least-squares plane y = a*x + b*z through the kept surface becomes the desk plane.
const v = position.getArray();
const n = v.length / 3;
const mean = [0, 0, 0];
for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) mean[d] += v[i * 3 + d] / n;
let sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0;
for (let i = 0; i < n; i++) {
  const x = v[i * 3] - mean[0], y = v[i * 3 + 1] - mean[1], z = v[i * 3 + 2] - mean[2];
  sxx += x * x; sxz += x * z; szz += z * z; sxy += x * y; szy += z * y;
}
const det = sxx * szz - sxz * sxz;
const slopeX = (sxy * szz - szy * sxz) / det, slopeZ = (szy * sxx - sxy * sxz) / det;
const unit = a => { const l = Math.hypot(...a); return a.map(c => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
let Y = unit([-slopeX, 1, -slopeZ]);
// Across the keys: world X projected into the plane. Then front (+Z) completes a right-handed frame.
const X = unit([1 - Y[0] * Y[0], -Y[0] * Y[1], -Y[0] * Y[2]]);
const Z = cross(X, Y);
Y = cross(Z, X);
if (Z[2] < 0.7) throw new Error('Keyboard front no longer faces +Z after levelling');
const tiltDeg = Math.acos(Y[1]) * 180 / Math.PI;

const flat = new Float32Array(v.length);
for (let i = 0; i < n; i++) {
  const q = [0, 1, 2].map(d => v[i * 3 + d] - mean[d]);
  for (const [d, axis] of [X, Y, Z].entries()) flat[i * 3 + d] = axis[0] * q[0] + axis[1] * q[1] + axis[2] * q[2];
}
// The scan's tilt legs and a cable stub hang below the back edge: they would hold the body off the desk.
// Drop anything more than 6 mm (at final size) below the underside of the body.
const ys = Array.from({ length: n }, (_, i) => flat[i * 3 + 1]).sort((a, b) => a - b);
const xs = Array.from({ length: n }, (_, i) => flat[i * 3]).sort((a, b) => a - b);
const roughScale = WIDTH_M / (xs[n - 1] - xs[0]);
const underside = ys[Math.floor(n * 0.03)];
const cut = underside - 0.006 / roughScale;
const levelIdx = primitive.getIndices().getArray();
const body = [];
for (let t = 0; t < levelIdx.length; t += 3) {
  const corners = [levelIdx[t], levelIdx[t + 1], levelIdx[t + 2]];
  if (corners.every(i => flat[i * 3 + 1] >= cut)) body.push(...corners);
}
position.setArray(flat);
primitive.getIndices().setArray(Uint32Array.from(body));
compactPrimitive(primitive);
const levelled = primitive.getAttribute('POSITION');
const lv = levelled.getArray();
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < lv.length; i += 3) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], lv[i + d]); hi[d] = Math.max(hi[d], lv[i + d]); }
// 3. Real size: 0.44 m wide, feet on y = 0, centred on the origin.
const scale = WIDTH_M / (hi[0] - lo[0]);
const sized = new Float32Array(lv.length);
for (let i = 0; i < lv.length; i += 3) {
  sized[i] = (lv[i] - (lo[0] + hi[0]) / 2) * scale;
  sized[i + 1] = (lv[i + 1] - lo[1]) * scale;
  sized[i + 2] = (lv[i + 2] - (lo[2] + hi[2]) / 2) * scale;
}
levelled.setArray(sized);
for (const node of doc.getRoot().listNodes()) { node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); }

// 4. Light: weld, simplify, smooth normals (the scan has none, which renders faceted), small WebP texture.
const tris = () => primitive.getIndices().getCount() / 3;
const before = tris();
await doc.transform(weld());
for (const error of [0.002, 0.005, 0.01, 0.02]) {
  if (tris() <= TARGET_TRIS * 1.2) break;
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIS / tris(), error, lockBorder: false }));
}
const finalTris = tris();
// Area-weighted vertex normals on the welded mesh, so the keys read as smooth plastic.
{
  const pos = primitive.getAttribute('POSITION').getArray();
  const idx = primitive.getIndices().getArray();
  const nrm = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const f = cross(e1, e2);
    for (const k of [a, b, c]) for (let d = 0; d < 3; d++) nrm[k + d] += f[d];
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const len = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= len; nrm[i + 1] /= len; nrm[i + 2] /= len;
  }
  primitive.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm)
    .setBuffer(doc.getRoot().listBuffers()[0]));
}
for (const material of doc.getRoot().listMaterials()) material.setName('keyboard').setMetallicFactor(0).setRoughnessFactor(0.62);
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86 }),
  prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(out, doc);
const size = [0, 1, 2].map(d => +((hi[d] - lo[d]) * scale).toFixed(3));
console.log(`keyboard.glb: ${before} -> ${finalTris} triangles, levelled ${tiltDeg.toFixed(1)} deg, ${size.join(' x ')} m`);
