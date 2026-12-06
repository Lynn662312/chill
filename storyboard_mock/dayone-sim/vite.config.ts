import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

import { assetFiles } from '../../background/product-manager/src/layout.js';
import { salesFloorAssets, salesFloorObjects } from '../../background/modules/sales/assets.js';

const usedSalesAssets = new Set(salesFloorObjects.map(item => item.asset));
const runtimeModels = new Set([
  ...assetFiles.map(asset => 'models/workplace/' + asset.id + '.glb'),
  ...Object.entries(salesFloorAssets).flatMap(([id, asset]) => usedSalesAssets.has(id) && asset.file ? [asset.file] : []),
]);
const background = path.resolve(import.meta.dirname, '../../background');
const sharedPublic = path.join(background, 'public');

// Include every authored interactive prop and both baked floor plans.
const interiors = JSON.parse(fs.readFileSync(path.join(sharedPublic, 'models/interiors/manifest.json'), 'utf8'));
for (const file of Object.keys(interiors)) runtimeModels.add('models/interiors/' + file);
const keyboard = 'models/interiors/keyboard.glb';
if (fs.existsSync(path.join(sharedPublic, keyboard))) runtimeModels.add(keyboard);

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'shared-office-models',
        generateBundle() {
          for (const file of runtimeModels) {
            const source = fs.readFileSync(path.join(sharedPublic, file));
            if (source.toString('ascii', 0, 4) !== 'glTF') {
              this.error(file + ' is not a GLB. Run git lfs pull from the repository root before building.');
            }
            this.emitFile({ type: 'asset', fileName: file, source });
          }
          for (const file of ['MESHOPT-LICENSE.md', 'THREE-LICENSE.txt']) {
            this.emitFile({ type: 'asset', fileName: file, source: fs.readFileSync(path.join(sharedPublic, file)) });
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      dedupe: ['three'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      fs: {
        allow: [import.meta.dirname, ...['src', 'modules/sales', 'product-manager/src'].map(dir => path.join(background, dir))],
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
