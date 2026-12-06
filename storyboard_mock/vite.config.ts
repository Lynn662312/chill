import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The shared environment engine in ../background imports 'three'; use this app's single copy.
    dedupe: ['three'],
  },
  server: {
    // Allow serving the teammates' engine from ../background/src.
    fs: { allow: ['..'] },
  },
});
