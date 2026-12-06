/**
 * Asset manifest: one entry per 3D object in the scene.
 *
 * While `url` is null the scene uses a primitive placeholder. To use a real model:
 *   1. Put the Hi3D export in ../3d_assets/ (people/characters go in ../ai/)
 *   2. Optionally give it a name + simplify ratio in scripts/optimize-assets.mjs (CONFIG)
 *   3. Run `npm run assets` to make an optimized copy in public/models/
 *   4. Set url: '/doctor/models/<name>.glb' below
 *
 * Fitting: the model is scaled so its largest side equals `size` (meters), or so its height equals
 * `height` if given. Then it is centred on X/Z with its lowest point at y = 0 (for tools: the tip).
 * `rotation` is applied before fitting.
 *
 * Shading: 'lit' reacts to scene lights and shadows (good for things near the action);
 * 'baked' shows the texture as generated, unlit (good for backgrounds and dioramas).
 */
export interface AssetDef {
  url: string | null;
  size: number;
  height?: number;
  rotation?: [number, number, number];
  shading?: 'lit' | 'baked';
}

export const ASSETS = {
  // Operating room
  room: { url: null, size: 8 },
  orSuite: { url: '/doctor/models/or-suite.glb', size: 1, height: 3.0, rotation: [0, Math.PI, 0], shading: 'lit' },
  table: { url: '/doctor/models/operating-table.glb', size: 1, height: 0.93, rotation: [0, -Math.PI / 2, 0], shading: 'lit' },
  surgicalLight: { url: null, size: 0.7 },
  ivStand: { url: null, size: 1.9 },
  instrumentTray: { url: null, size: 0.7 },
  // Patient (ai/patient/): the surgical-site patch is always drawn on top of it
  patient: { url: null, size: 1.8 },
  // Instruments (3d_assets/tools/)
  sponge: { url: null, size: 0.16 },
  marker: { url: null, size: 0.14 },
  syringe: { url: null, size: 0.12 },
  scalpel: { url: null, size: 0.15 },
  forceps: { url: null, size: 0.14 },
  needleHolder: { url: null, size: 0.15 },
  gauze: { url: null, size: 0.07 },
} satisfies Record<string, AssetDef>;

export type AssetId = keyof typeof ASSETS;
