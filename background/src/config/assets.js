// ─────────────────────────────────────────────────────────────────────────────
// ASSET REGISTRY — maps a stable asset id (used by layout.js) to a 3D model.
//
// To swap in a new Hi3D model later:
//   1. Drop the .glb into the root 3d_assets/ folder (teammates own that folder).
//   2. Run `npm run optimize-assets` in background/ → creates
//      public/models/optimized/<slug>.glb (slug = lower-case file name).
//   3. Open /asset-viewer.html to see what it looks like and which way it faces.
//   4. Set `file` (and `fit`, `rotationY`) below. Nothing else needs to change.
//
// Every entry has a procedural `placeholder` that is used when `file` is null,
// `enabled` is false, or the model fails to load — the office always works.
//
// Conventions (after rotationY is applied):
//   • Model FRONT faces local +Z (the side a person approaches / sits on).
//   • Model is re-centred so its footprint centre sits at the origin, base on y=0.
//   • `fit` scales uniformly so the chosen bounding-box dimension (metres) matches.
//   • `collider` is the walk-blocking footprint in metres (local, before
//     placement rotation): { size: [width, depth], offset: [x, z] }.
//     Omit it to use the scaled bounding box × `colliderScale` (default 0.9).
//     Use collider: false for things you can walk through.
//
// Identification notes come from rendering each model (asset-viewer.html),
// NOT from the file names, which are just Hi3D export timestamps.
// ─────────────────────────────────────────────────────────────────────────────

export const assets = {
  // Hi3D-2026-12-05.glb — single complete workstation: wood desk, two monitors,
  // keyboard, grey privacy partition, drawer pedestal and black mesh chair.
  // Chair/seat side faces +Z. Small grey slab artefact on its +X end.
  workstation: {
    file: 'models/optimized/hi3d-2026-12-05.glb',
    source: '3d_assets/Hi3D-2026-12-05.glb',
    enabled: true,
    // Measured by raycast: desktop at y≈0.76 m, local x −0.65…1.29, z −0.55…0
    // (chair sits at z≈+0.3…0.55). Scale chosen so the desk is standard height.
    fit: { height: 1.2 },
    rotationY: 0,
    collider: { size: [2.45, 1.4], offset: [0.05, -0.05] },
    placeholder: 'workstation',
  },

  // Hi3D-2026-12-05 (1).glb — a row of three cubicle desks with chairs, plus
  // two loose chairs, laid out along its local Z axis (~8 m long once scaled).
  // Used as ambient "other team" desks; not an interaction target by default.
  workstationRow: {
    file: 'models/optimized/hi3d-2026-12-05-1.glb',
    source: '3d_assets/Hi3D-2026-12-05 (1).glb',
    enabled: true,
    fit: { height: 1.2 },
    rotationY: 0,
    collider: { size: [2.0, 7.0], offset: [0, 0] },
    placeholder: 'workstationRow',
  },

  // Hi3D-2026-12-05 (4).glb — black ergonomic mesh office chair with headrest.
  // Seat faces +Z. Re-used for meeting room, manager office and reception.
  officeChair: {
    file: 'models/optimized/hi3d-2026-12-05-4.glb',
    source: '3d_assets/Hi3D-2026-12-05 (4).glb',
    enabled: true,
    fit: { height: 1.15 },
    rotationY: 0,
    collider: { size: [0.55, 0.55], offset: [0, 0] },
    placeholder: 'officeChair',
  },

  // Hi3D-2026-12-05 (3).glb — cluttered L-desk with drawers, monitor, plant and
  // papers, but with large floating grey shard artefacts. Disabled until a
  // cleaner version is generated; the manager desk uses a placeholder instead.
  clutteredDesk: {
    file: 'models/optimized/hi3d-2026-12-05-3.glb',
    source: '3d_assets/Hi3D-2026-12-05 (3).glb',
    enabled: false,
    fit: { width: 3.2 },
    rotationY: 0,
    placeholder: 'executiveDesk',
  },

  // ── Not generated yet: procedural placeholders until teammates add models ──
  receptionDesk:     { file: null, placeholder: 'receptionDesk', collider: { size: [3.6, 1.0], offset: [0, 0] } },
  executiveDesk:     { file: null, placeholder: 'executiveDesk', collider: { size: [2.0, 0.95], offset: [0, 0] } },
  meetingTable:      { file: null, placeholder: 'meetingTable', collider: { size: [4.0, 1.5], offset: [0, 0] } },
  presentationScreen:{ file: null, placeholder: 'presentationScreen', collider: { size: [2.6, 0.4], offset: [0, 0] } },
  planningBoard:     { file: null, placeholder: 'planningBoard', collider: { size: [3.4, 0.5], offset: [0, 0] } },
  computer:          { file: null, placeholder: 'computer', collider: false },
  telephone:         { file: null, placeholder: 'telephone', collider: false },
  documents:         { file: null, placeholder: 'documents', collider: false },
  sofa:              { file: null, placeholder: 'sofa', collider: { size: [2.2, 0.9], offset: [0, 0] } },
  coffeeTable:       { file: null, placeholder: 'coffeeTable', collider: { size: [1.1, 0.6], offset: [0, 0] } },
  plant:             { file: null, placeholder: 'plant', collider: { size: [0.55, 0.55], offset: [0, 0] } },
  cabinet:           { file: null, placeholder: 'cabinet', collider: { size: [1.6, 0.5], offset: [0, 0] } },
  pantryCounter:     { file: null, placeholder: 'pantryCounter', collider: { size: [3.2, 0.7], offset: [0, 0] } },
  printer:           { file: null, placeholder: 'printer', collider: { size: [0.8, 0.65], offset: [0, 0] } },
  waterDispenser:    { file: null, placeholder: 'waterDispenser', collider: { size: [0.4, 0.4], offset: [0, 0] } },
};
