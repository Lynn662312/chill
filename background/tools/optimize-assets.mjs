// Creates lightweight copies of the shared Hi3D models for laptop GPUs.
// Source models in ../3d_assets are only READ, never modified.
//
//   npm run optimize-assets                # process new/changed models
//   npm run optimize-assets -- --force     # rebuild everything
//   npm run optimize-assets -- --tris=20000 --texture=512
//
// Output: public/models/optimized/<slug>.glb + public/models/optimized/manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, getBounds, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_DIR = path.resolve(here, '../../3d_assets');
const OUT_DIR = path.resolve(here, '../public/models/optimized');
const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const budgets = JSON.parse(fs.readFileSync(path.join(here, 'optimize.config.json'), 'utf8'));
function settingsFor(file) {
  const s = { ...budgets.defaults, ...(budgets.overrides?.[file] || {}) };
  if (args.tris) s.tris = Number(args.tris);
  if (args.texture) s.texture = Number(args.texture);
  return s;
}
const UV_WEIGHT = Number(args.uvweight || 1);
const PERMISSIVE_ERROR = Number(args.perr || 0.05);

export function slugFor(file) {
  return path.basename(file, '.glb').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function countTris(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const idx = prim.getIndices();
    tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
  }
  return Math.round(tris);
}

await MeshoptSimplifier.ready;
fs.mkdirSync(OUT_DIR, { recursive: true });
const manifestPath = path.join(OUT_DIR, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const sources = fs.readdirSync(SOURCE_DIR).filter(f => f.toLowerCase().endsWith('.glb')).sort();
for (const file of sources) {
  const src = path.join(SOURCE_DIR, file);
  const slug = slugFor(file);
  const out = path.join(OUT_DIR, slug + '.glb');
  const stat = fs.statSync(src);
  const settings = settingsFor(file);
  const TARGET_TRIS = settings.tris;
  const TEXTURE_SIZE = settings.texture;
  const prev = manifest[slug];
  if (!args.force && prev && prev.sourceBytes === stat.size && prev.sourceMtime === stat.mtimeMs &&
      JSON.stringify(prev.settings) === JSON.stringify(settings) && fs.existsSync(out)) {
    console.log(`skip  ${file} (up to date)`);
    continue;
  }
  console.log(`read  ${file} (${(stat.size / 1e6).toFixed(1)} MB)`);
  const doc = await io.read(src);
  const sourceTris = countTris(doc);
  await doc.transform(weld());
  // Hi3D meshes have many UV seams, so a strict error bound can stall far above
  // the budget. Relax the bound step by step until the model fits.
  for (const error of [0.01, 0.02, 0.04, 0.08, 0.15]) {
    const current = countTris(doc);
    if (current <= TARGET_TRIS * 1.25) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIS / current, error, lockBorder: false }));
    console.log(`      error<=${error}: ${current} -> ${countTris(doc)} tris`);
  }
  // Seam-locked meshes: allow collapses across UV seams ('Permissive') while
  // counting UV distortion in the error metric, so textures stay mapped.
  if (countTris(doc) > TARGET_TRIS * 2) {
    const before = countTris(doc);
    for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!indices || !pos || !uv) continue;
      const share = (indices.getCount() / 3) / before;
      const targetIndexCount = Math.max(3, Math.floor(TARGET_TRIS * share) * 3);
      const [result] = MeshoptSimplifier.simplifyWithAttributes(
        new Uint32Array(indices.getArray()), new Float32Array(pos.getArray()), 3,
        new Float32Array(uv.getArray()), 2, [UV_WEIGHT, UV_WEIGHT], null,
        targetIndexCount, PERMISSIVE_ERROR, ['Permissive']);
      indices.setArray(new Uint32Array(result));
      compactPrimitive(prim);
    }
    console.log(`      permissive: ${before} -> ${countTris(doc)} tris`);
  }
  await doc.transform(dedup(), prune());
  for (const texture of doc.getRoot().listTextures()) {
    const image = texture.getImage();
    if (!image) continue;
    const resized = await sharp(Buffer.from(image))
      .resize(TEXTURE_SIZE, TEXTURE_SIZE, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    texture.setImage(new Uint8Array(resized)).setMimeType('image/jpeg');
  }
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  await io.write(out, doc);
  const outBytes = fs.statSync(out).size;
  manifest[slug] = {
    source: '3d_assets/' + file,
    file: 'models/optimized/' + slug + '.glb',
    sourceBytes: stat.size,
    sourceMtime: stat.mtimeMs,
    sourceTris,
    settings,
    tris: countTris(doc),
    bytes: outBytes,
    bounds: { min: min.map(v => +v.toFixed(4)), max: max.map(v => +v.toFixed(4)), size: max.map((v, i) => +(v - min[i]).toFixed(4)) },
  };
  console.log(`wrote ${path.relative(process.cwd(), out)}  ${sourceTris} -> ${manifest[slug].tris} tris, ${(outBytes / 1e6).toFixed(2)} MB`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('manifest:', path.relative(process.cwd(), manifestPath));
