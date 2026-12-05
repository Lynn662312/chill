// ─────────────────────────────────────────────────────────────────────────────
// OFFICE LAYOUT — pure data. Edit positions here; no code changes needed.
//
// Units: metres. World axes: +X = east, +Z = south (towards the entrance),
// +Y = up. Floor plan spans x ∈ [-14, 14], z ∈ [-10, 10].
// rotationY is in DEGREES. An object's front (local +Z) faces:
//     0 → south (+Z)    90 → east (+X)    180 → north (-Z)    -90 → west (-X)
//
//                           NORTH (windows, city view)
//   z=-10 ┌───────────────┬───────────────────┬──────────────┐
//         │ MEETING ROOM  │  PLANNING AREA    │  MANAGER     │
//         │ screen  table │  board  printer   │  OFFICE      │
//   z=-3.5├──glass─door───┘                   └─door─glass───┤
//    WEST │ team                                             │ EAST
//         │ desk   OPEN-PLAN WORKSTATIONS 1–6     ┌─logo─┐   │
//         │ row                                   │RECEPT│   │
//         │        PANTRY                         └──────┘ ⌂ │
//   z=10  └──────────────────────────────────────[ENTRANCE]──┘
//                                  SOUTH
//
// Content in this file is generic on purpose: no career-specific logic.
// Career modules attach behaviour to the interaction ids listed below.
// ─────────────────────────────────────────────────────────────────────────────

export const layout = {
  company: {
    name: 'BeliFlow',            // fictional company from the proposal; change freely
    tagline: 'Kuala Lumpur · Level 18',
  },

  room: { minX: -14, maxX: 14, minZ: -10, maxZ: 10, height: 3.2, wallThickness: 0.2 },

  // Floor finishes. Later zones paint over earlier ones.
  floorZones: [
    { id: 'carpet', material: 'carpet', minX: -14, maxX: 14, minZ: -10, maxZ: 10 },
    { id: 'meeting-carpet', material: 'carpetDark', minX: -14, maxX: -5, minZ: -10, maxZ: -3.5 },
    { id: 'manager-carpet', material: 'carpetDark', minX: 7, maxX: 14, minZ: -10, maxZ: -3.5 },
    { id: 'reception-floor', material: 'stone', minX: 6.5, maxX: 14, minZ: 3.8, maxZ: 10 },
    { id: 'pantry-floor', material: 'timber', minX: -10.4, maxX: -3.2, minZ: 7.6, maxZ: 10 },
  ],

  // Wall segments must be axis-aligned. Openings use absolute coordinates
  // along the wall's axis. kind: exterior | glass | feature.
  // Opening types: window (keeps collision), door / entrance (walkable gap).
  walls: [
    { id: 'north', kind: 'exterior', from: [-14, -10], to: [14, -10], openings: [
      { type: 'window', from: -13.3, to: -5.7 }, { type: 'window', from: -4.4, to: -0.6 },
      { type: 'window', from: 2.8, to: 6.4 }, { type: 'window', from: 7.6, to: 13.3 } ] },
    { id: 'east', kind: 'exterior', from: [14, -10], to: [14, 10], openings: [
      { type: 'window', from: -9.3, to: -4.2 }, { type: 'window', from: -2.6, to: 2.8 } ] },
    { id: 'south', kind: 'exterior', from: [-14, 10], to: [14, 10], openings: [
      { type: 'entrance', from: 9.4, to: 11.6 } ] },
    { id: 'west', kind: 'exterior', from: [-14, -10], to: [-14, 10], openings: [
      { type: 'window', from: -2.2, to: 6.6 } ] },
    { id: 'meeting-east', kind: 'glass', from: [-5, -10], to: [-5, -3.5] },
    { id: 'meeting-south', kind: 'glass', from: [-14, -3.5], to: [-5, -3.5], openings: [
      { type: 'door', from: -6.7, to: -5.5 } ] },
    { id: 'manager-west', kind: 'glass', from: [7, -10], to: [7, -3.5] },
    { id: 'manager-south', kind: 'glass', from: [7, -3.5], to: [14, -3.5], openings: [
      { type: 'door', from: 7.4, to: 8.6 } ] },
    { id: 'reception-feature', kind: 'feature', from: [8.5, 3.6], to: [12.5, 3.6], height: 2.7, sign: 'south' },
  ],

  // Placed objects. `asset` refers to src/config/assets.js.
  // `interactions` offsets are in the object's local space (front = +Z) and
  // rotate with it, so moving an object moves its hotspots.
  objects: [
    // ── Reception & entrance ──
    { id: 'reception-desk', asset: 'receptionDesk', position: [10.5, 0, 5.3], rotationY: 0,
      interactions: [{ id: 'reception', type: 'reception', label: 'Reception', offset: [0, 1.1, 0.9], radius: 2.2 }] },
    { id: 'reception-phone', asset: 'telephone', position: [11.6, 1.08, 5.05], rotationY: 200,
      interactions: [{ id: 'telephone-reception', type: 'telephone', label: 'Reception telephone', offset: [0, 0.1, 0], radius: 1.7 }] },
    { id: 'reception-chair', asset: 'officeChair', position: [10.2, 0, 4.35], rotationY: 0 },
    { id: 'waiting-sofa', asset: 'sofa', position: [13.35, 0, 7.4], rotationY: -90 },
    { id: 'waiting-table', asset: 'coffeeTable', position: [12.25, 0, 7.4], rotationY: 90 },
    { id: 'plant-entrance-a', asset: 'plant', position: [8.7, 0, 9.4] },
    { id: 'plant-entrance-b', asset: 'plant', position: [13.4, 0, 9.4] },
    { id: 'plant-reception', asset: 'plant', position: [13.4, 0, 4.3] },

    // ── Open-plan workstations (front/chair side faces +Z) ──
    ...[
      [-5.6, -0.7], [-2.25, -0.7], [1.1, -0.7],
      [-5.6, 3.3], [-2.25, 3.3], [1.1, 3.3],
    ].map(([x, z], i) => ({
      id: `workstation-${i + 1}-desk`, asset: 'workstation', position: [x, 0, z], rotationY: 0,
      interactions: [{ id: `workstation-${i + 1}`, type: 'workstation', label: i === 0 ? 'Your workstation' : `Workstation ${i + 1}`,
        offset: [0, 0.9, 1.1], radius: 1.7, data: { seat: i + 1, assignedToPlayer: i === 0 } }],
    })),
    // The player's desk (workstation 1) gets a computer hotspot plus a phone and documents.
    { id: 'computer-1-hotspot', asset: null, position: [-5.3, 1.05, -1.05], rotationY: 0,
      interactions: [{ id: 'computer-1', type: 'computer', label: 'Computer', offset: [0, 0, 0], radius: 1.6, priority: 2,
        data: { seat: 1 } }] },
    { id: 'workstation-1-phone', asset: 'telephone', position: [-4.5, 0.765, -0.85], rotationY: -20,
      interactions: [{ id: 'telephone-1', type: 'telephone', label: 'Desk telephone', offset: [0, 0.1, 0], radius: 1.8, priority: 1 }] },
    { id: 'workstation-1-docs', asset: 'documents', position: [-6.05, 0.765, -0.85], rotationY: 12,
      interactions: [{ id: 'documents-desk', type: 'document', label: 'Documents', offset: [0, 0.05, 0], radius: 1.6, priority: 1 }] },

    // Ambient team desks along the west windows (Hi3D row model).
    { id: 'team-desk-row', asset: 'workstationRow', position: [-12.1, 0, 2.4], rotationY: 0 },

    // ── Meeting room ──
    { id: 'meeting-table', asset: 'meetingTable', position: [-9.4, 0, -6.75], rotationY: 0,
      interactions: [{ id: 'meeting-table', type: 'meeting-table', label: 'Meeting table', offset: [2.6, 0.8, 0], radius: 2.0 }] },
    ...[-10.8, -9.4, -8.0].flatMap(x => [
      { id: `meeting-chair-n${x}`, asset: 'officeChair', position: [x, 0, -7.9], rotationY: 0 },
      { id: `meeting-chair-s${x}`, asset: 'officeChair', position: [x, 0, -5.6], rotationY: 180 },
    ]),
    { id: 'presentation-screen', asset: 'presentationScreen', position: [-13.8, 0, -6.75], rotationY: 90,
      interactions: [{ id: 'presentation-screen', type: 'presentation-screen', label: 'Presentation screen', offset: [0, 1.5, 1.3], radius: 2.0 }] },
    { id: 'meeting-docs', asset: 'documents', position: [-8.6, 0.76, -6.6], rotationY: -8,
      interactions: [{ id: 'documents-meeting', type: 'document', label: 'Meeting notes', offset: [0, 0.05, 0], radius: 1.5, priority: 1 }] },
    { id: 'plant-meeting', asset: 'plant', position: [-5.6, 0, -9.4] },

    // ── Planning area ──
    { id: 'planning-board', asset: 'planningBoard', position: [1.0, 0, -9.65], rotationY: 0,
      interactions: [{ id: 'planning-board', type: 'planning-board', label: 'Planning board', offset: [0, 1.4, 1.2], radius: 2.2 }] },
    { id: 'printer', asset: 'printer', position: [5.6, 0, -9.4], rotationY: 0 },
    { id: 'cabinet-planning', asset: 'cabinet', position: [-3.1, 0, -9.65], rotationY: 0 },
    { id: 'plant-planning', asset: 'plant', position: [-4.4, 0, -4.2] },

    // ── Manager office ──
    { id: 'manager-desk', asset: 'executiveDesk', position: [10.6, 0, -7.4], rotationY: 0 },
    { id: 'manager-chair', asset: 'officeChair', position: [10.6, 0, -8.35], rotationY: 0 },
    { id: 'visitor-chair-a', asset: 'officeChair', position: [9.9, 0, -6.1], rotationY: 180 },
    { id: 'visitor-chair-b', asset: 'officeChair', position: [11.3, 0, -6.1], rotationY: 180 },
    { id: 'manager-phone', asset: 'telephone', position: [11.35, 0.76, -7.25], rotationY: 160,
      interactions: [{ id: 'telephone-manager', type: 'telephone', label: 'Manager telephone', offset: [0, 0.1, 0], radius: 1.5, priority: 1 }] },
    { id: 'manager-docs', asset: 'documents', position: [9.95, 0.76, -7.2], rotationY: 8,
      interactions: [{ id: 'documents-manager', type: 'document', label: 'Manager documents', offset: [0, 0.05, 0], radius: 1.5, priority: 1 }] },
    { id: 'manager-cabinet', asset: 'cabinet', position: [13.6, 0, -6.8], rotationY: -90 },
    { id: 'plant-manager', asset: 'plant', position: [7.6, 0, -9.4] },

    // ── Pantry / break area ──
    { id: 'pantry', asset: 'pantryCounter', position: [-7.2, 0, 9.6], rotationY: 180 },
    { id: 'water', asset: 'waterDispenser', position: [-4.8, 0, 9.6], rotationY: 180 },
    { id: 'plant-pantry', asset: 'plant', position: [-3.4, 0, 9.4] },
    { id: 'cabinet-open', asset: 'cabinet', position: [4.6, 0, 9.65], rotationY: 180 },
  ],

  // Placeholder NPCs. The character team can replace each one at runtime with
  // env.setNpcModel(id, object3D) — the id, position and hotspot stay the same.
  npcs: [
    { id: 'manager', name: 'Manager', role: 'Manager', position: [12.1, 0, -7.7], rotationY: -60, color: '#2f4a6d',
      interaction: { id: 'manager', type: 'manager', label: 'Manager', radius: 1.9 } },
    { id: 'receptionist', name: 'Receptionist', role: 'Receptionist', position: [10.9, 0, 4.35], rotationY: 0, color: '#8a4f6b',
      interaction: { id: 'npc-receptionist', type: 'npc', label: 'Receptionist', radius: 1.6, priority: 1 } },
    { id: 'colleague-a', name: 'Team Lead', role: 'Team Lead', position: [2.9, 0, -0.1], rotationY: -100, color: '#5b7c62',
      interaction: { id: 'npc-colleague-a', type: 'npc', label: 'Team Lead', radius: 1.6 } },
    { id: 'colleague-b', name: 'Colleague', role: 'Colleague', position: [-0.6, 0, 1.6], rotationY: 200, color: '#a2683c',
      interaction: { id: 'npc-colleague-b', type: 'npc', label: 'Colleague', radius: 1.6 } },
    { id: 'colleague-c', name: 'Colleague', role: 'Colleague', position: [3.0, 0, -8.2], rotationY: 200, color: '#6b5a8e',
      interaction: { id: 'npc-colleague-c', type: 'npc', label: 'Colleague', radius: 1.6 } },
  ],

  // Named spawn points for the player (rotationY: direction the player faces).
  spawns: {
    entrance: { position: [10.5, 0, 8.7], rotationY: 180 },
    reception: { position: [10.5, 0, 6.9], rotationY: 180 },
    desk: { position: [-5.6, 0, 0.45], rotationY: 180 },
    meetingRoom: { position: [-6.1, 0, -4.6], rotationY: -90 },
    managerOffice: { position: [8.0, 0, -4.6], rotationY: 140 },
    planning: { position: [1.0, 0, -6.6], rotationY: 180 },
  },
  defaultSpawn: 'entrance',

  // Ceiling light panel grid (emissive meshes; no per-panel real-time lights).
  lighting: { panelSpacing: 2.8, panelSize: [1.2, 0.6] },
};
