// Second pass for scripts/optimize-assets.mjs: add smooth vertex normals (Hi3D exports have none)
// and compress geometry with Meshopt. Usage: node scripts/normals-meshopt.mjs file.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/** Area-weighted smooth normals for an indexed triangle primitive (keeps the mesh welded). */
function addSmoothNormals(doc, prim) {
  if (prim.getAttribute('NORMAL') || prim.getMode() !== 4) return;
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  if (!pos || !idx) return;
  const n = new Float32Array(pos.getCount() * 3);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < idx.getCount(); i += 3) {
    const ia = idx.getScalar(i), ib = idx.getScalar(i + 1), ic = idx.getScalar(i + 2);
    pos.getElement(ia, a); pos.getElement(ib, b); pos.getElement(ic, c);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [ia, ib, ic]) { n[v * 3] += nx; n[v * 3 + 1] += ny; n[v * 3 + 2] += nz; }
  }
  for (let v = 0; v < n.length; v += 3) {
    const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1;
    n[v] /= l; n[v + 1] /= l; n[v + 2] /= l;
  }
  const acc = doc.createAccessor().setType('VEC3').setArray(n).setBuffer(pos.getBuffer());
  prim.setAttribute('NORMAL', acc);
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

for (const file of process.argv.slice(2)) {
  const doc = await io.read(file);
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) addSmoothNormals(doc, prim);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(file, doc);
  console.log(`  smooth normals + meshopt: ${file}`);
}
