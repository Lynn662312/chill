import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base './' keeps every asset path relative, so the built folder can be
// dropped into any host path (or copied into the final app's public dir).
export default defineConfig({
  base: './',
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        assetViewer: resolve(import.meta.dirname, 'asset-viewer.html'),
        sales: resolve(import.meta.dirname, 'sales.html'),
      },
    },
  },
});
