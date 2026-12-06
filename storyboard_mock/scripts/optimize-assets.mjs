// Optimizes .glb files from ../3d_assets and ../ai into public/models/
// (weld + simplify + normals + Meshopt geometry + WebP textures at 2048px).
//
// Usage: npm run assets            (all files)
//        npm run assets -- table   (only files whose name contains "table")
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

/**
 * Per-file settings, matched by a substring of the file name. Hi3D meshes are very dense
 * (0.4M–2M triangles), so they are simplified: `simplify` = fraction of triangles to keep.
 * Files not listed get a name derived from their file name and DEFAULT_SIMPLIFY.
 */
const CONFIG = [
  { match: 'Realistic 3D Operating Table', out: 'operating-table', simplify: 0.2 },
  { match: 'Realistic Modern Hospital Building', out: 'hospital-building', simplify: 0.08 },
  { match: 'Untitled_allparts_20261206_080926', out: 'or-suite', simplify: 0.08 },
];
const DEFAULT_SIMPLIFY = 0.25;

const root = resolve(import.meta.dirname, '..', '..');
const sources = ['3d_assets', 'ai'].map((d) => join(root, d));
const outDir = resolve(import.meta.dirname, '..', 'public', 'models');
const filter = process.argv[2]?.toLowerCase();

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.toLowerCase().endsWith('.glb') ? [p] : [];
  });

const slug = (file) =>
  basename(file, '.glb')
    .replace(/^Hi3D_/i, '')
    .replace(/_allparts_(\d+)_(\d+)$/i, (_, d, t) => (/^Hi3D_Untitled/i.test(basename(file)) ? `-${d}-${t}` : ''))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

mkdirSync(outDir, { recursive: true });
// Skip Git LFS pointer stubs (files not downloaded with `git lfs pull`).
const isLfsPointer = (f) => statSync(f).size < 1024 && readFileSync(f, 'utf8').startsWith('version https://git-lfs');
const files = sources
  .filter(existsSync)
  .flatMap(walk)
  .filter((f) => (isLfsPointer(f) ? (console.log(`skip (Git LFS pointer, run git lfs pull): ${basename(f)}`), false) : true))
  .filter((f) => !filter || basename(f).toLowerCase().includes(filter));
if (!files.length) console.log('No .glb files found.');

for (const file of files) {
  const cfg = CONFIG.find((c) => basename(file).includes(c.match));
  const out = join(outDir, `${cfg?.out ?? slug(file)}.glb`);
  const ratio = cfg?.simplify ?? DEFAULT_SIMPLIFY;
  console.log(`→ ${basename(file)}  ⇒  public/models/${basename(out)}  (keep ${ratio * 100}% triangles)`);
  const cli = (args) => execFileSync('npx', ['--yes', '@gltf-transform/cli', ...args], { stdio: 'inherit' });
  // 1. simplify + texture compression, 2. smooth normals (Hi3D files have none), 3. Meshopt geometry compression.
  // Meshopt (not Draco) so the same files load in the teammates' background/ engine and in React Three Fiber.
  cli([
    'optimize', file, out,
    '--compress', 'false',
    '--texture-compress', 'webp',
    '--texture-size', '2048',
    '--simplify-ratio', String(ratio),
    '--simplify-error', '0.0005',
  ]);
  execFileSync('node', [resolve(import.meta.dirname, 'normals-meshopt.mjs'), out], { stdio: 'inherit' });
}
