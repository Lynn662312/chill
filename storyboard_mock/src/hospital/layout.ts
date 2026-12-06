// ─────────────────────────────────────────────────────────────────────────────
// HOSPITAL LAYOUT: pure data for the teammates' shared environment engine
// (../background/src, createOfficeEnvironment). Same format as
// background/src/config/layout.js: metres, +X = east, +Z = south (entrance),
// rotationY in degrees (0 = object front faces south / +Z).
//
// One floor of a surgical wing. Every clinical room is enclosed and has a
// sliding door; the operating theatre has no corridor door and no windows:
// you enter it only through the scrub room, as in a real hospital.
//
//                          NORTH
//  z=-10 ┌────────────────────┬────────┬────────┬──────────────────────┐
//        │ WARD 3A (4 beds)   │ SUPPLY │ SCRUB  ║ OPERATING THEATRE 1   │
//        │                    │  ROOM  │  ROOM  ║ (sterile, no windows) │
//        │                    │        │ sinks  ║← double sliding door  │
//  z=-3  ├──────[door]────────┴─[door]─┴─[door]─┴──────────────────────┤
//   WEST │ corridor                                                     │ EAST
//  z=0.5 │                   ┌ feature wall ┐                            │
//        │ waiting area      │ RECEPTION /  │                 waiting    │
//        │                   │ NURSE STATION│                            │
//  z=10  └───────────────────────────────────────────[ENTRANCE]─────────┘
//                          SOUTH                       x: -14 … 14
// ─────────────────────────────────────────────────────────────────────────────

/** Ward beds: heads against the north wall, feet towards the ward door. */
export const WARD_BEDS = [-12.3, -9.7, -7.1, -4.5].map((x, i) => ({ n: i + 1, x, z: -7.7 }));
/** Operating table centre (the patient lies along X, head to the east). */
export const OR_TABLE: [number, number] = [9.4, -6.5];

/**
 * Sliding doors (drawn and animated by doors.ts; the wall openings below come from here).
 * `axis`: the direction the wall runs. `fixed`: the wall's other coordinate. `side`: the face the leaf
 * runs on (+1 = +Z / +X side). `slide`: which way a single leaf opens along the wall.
 */
export interface DoorDef {
  id: string;
  wall: string;
  axis: 'x' | 'z';
  fixed: number;
  from: number;
  to: number;
  side: 1 | -1;
  slide?: 1 | -1;
  double?: boolean;
  /** Theatre door: stainless with a round window. */
  theatre?: boolean;
}

export const DOORS: DoorDef[] = [
  { id: 'door-ward', wall: 'ward-south', axis: 'x', fixed: -3, from: -8.9, to: -7.5, side: 1, slide: -1 },
  { id: 'door-supply', wall: 'supply-south', axis: 'x', fixed: -3, from: -1.7, to: -0.5, side: 1, slide: 1 },
  { id: 'door-scrub', wall: 'scrub-south', axis: 'x', fixed: -3, from: 2.2, to: 3.6, side: 1, slide: 1 },
  { id: 'door-theatre', wall: 'scrub-east', axis: 'z', fixed: 5, from: -7.6, to: -5.6, side: -1, double: true, theatre: true },
];

const doorOpenings = (wall: string) => DOORS.filter((d) => d.wall === wall).map((d) => ({ type: 'door', from: d.from, to: d.to }));

const bedObjects = WARD_BEDS.flatMap(({ n, x, z }) => [
  {
    id: `ward-bed-${n}`, asset: n === 4 ? 'hospitalBedEmpty' : 'hospitalBed', position: [x, 0, z], rotationY: 0,
    interactions: [{
      id: `bed-${n}`, type: n === 4 ? 'document' : 'npc', label: n === 4 ? 'Bed 4 chart' : `Bed ${n} patient`,
      prompt: n === 4 ? 'Read the chart for bed 4' : `Check on the patient in bed ${n}`,
      offset: [0.95, 1.0, 0.2], radius: 1.8,
    }],
  },
  { id: `ward-monitor-${n}`, asset: 'bedsideMonitor', position: [x + 0.85, 0, z - 0.75], rotationY: 0 },
  { id: `ward-iv-${n}`, asset: 'ivStand', position: [x - 0.75, 0, z - 0.7], rotationY: 0 },
  { id: `ward-chair-${n}`, asset: 'visitorChair', position: [x + 0.95, 0, z + 0.65], rotationY: -90 },
]);

// Privacy curtains between the beds.
const curtains = [-11.0, -8.4, -5.8].map((x) => ({ id: `ward-curtain-${x}`, asset: 'curtain', position: [x, 0, -8.0], rotationY: 90 }));

const [TX, TZ] = OR_TABLE;

export const hospitalLayout = {
  company: { name: 'Seri Medika Hospital', tagline: 'Kuala Lumpur · Surgical Wing' },

  room: { minX: -14, maxX: 14, minZ: -10, maxZ: 10, height: 3.0, wallThickness: 0.2 },

  floorZones: [
    { id: 'floor', material: 'stone', minX: -14, maxX: 14, minZ: -10, maxZ: 10 },
    { id: 'ward-floor', material: 'timber', minX: -14, maxX: -3, minZ: -10, maxZ: -3 },
    { id: 'or-floor', material: 'stone', minX: 1, maxX: 14, minZ: -10, maxZ: -3 },
  ],

  walls: [
    // Exterior: windows only where patients and visitors are (the ward and the lobby).
    { id: 'north', kind: 'exterior', from: [-14, -10], to: [14, -10], openings: [
      { type: 'window', from: -13.4, to: -11.2 }, { type: 'window', from: -10.9, to: -8.7 },
      { type: 'window', from: -8.3, to: -6.1 }, { type: 'window', from: -5.8, to: -3.6 } ] },
    { id: 'east', kind: 'exterior', from: [14, -10], to: [14, 10], openings: [{ type: 'window', from: 2.0, to: 7.6 }] },
    { id: 'south', kind: 'exterior', from: [-14, 10], to: [14, 10], openings: [
      { type: 'window', from: -12.6, to: -5.4 }, { type: 'entrance', from: 8.8, to: 11.2 } ] },
    { id: 'west', kind: 'exterior', from: [-14, -10], to: [-14, 10], openings: [{ type: 'window', from: 2.6, to: 8.4 }] },

    // Ward 3A
    { id: 'ward-south', kind: 'exterior', from: [-14, -3], to: [-3, -3], openings: doorOpenings('ward-south') },
    { id: 'ward-east', kind: 'exterior', from: [-3, -10], to: [-3, -3] },
    // Supply room
    { id: 'supply-south', kind: 'exterior', from: [-3, -3], to: [1, -3], openings: doorOpenings('supply-south') },
    { id: 'supply-east', kind: 'exterior', from: [1, -10], to: [1, -3] },
    // Scrub room (the only way into the theatre)
    { id: 'scrub-south', kind: 'exterior', from: [1, -3], to: [5, -3], openings: doorOpenings('scrub-south') },
    { id: 'scrub-east', kind: 'exterior', from: [5, -10], to: [5, -3], openings: doorOpenings('scrub-east') },
    // Operating theatre 1: solid on the corridor side
    { id: 'or-south', kind: 'exterior', from: [5, -3], to: [14, -3] },

    // Free-standing feature wall behind reception, carrying the hospital name.
    { id: 'station-feature', kind: 'feature', from: [-2.6, 3.0], to: [2.6, 3.0], height: 2.6, sign: 'south' },
  ],

  objects: [
    // ── Ward 3A ──
    ...bedObjects,
    ...curtains,
    { id: 'ward-sign', asset: 'signWard', position: [-8.2, 2.5, -2.86], rotationY: 0 },
    { id: 'ward-sanitizer', asset: 'sanitizer', position: [-9.5, 0, -2.6], rotationY: 0 },
    { id: 'ward-plant', asset: 'plant', position: [-13.4, 0, -3.6] },
    { id: 'ward-bin', asset: 'wasteBin', position: [-3.5, 0, -3.5] },

    // ── Supply room ──
    { id: 'supply-cabinet-w', asset: 'medCabinet', position: [-2.6, 0, -6.0], rotationY: 90 },
    { id: 'supply-cabinet-e', asset: 'medCabinet', position: [0.6, 0, -6.0], rotationY: -90 },
    { id: 'supply-cabinet-n', asset: 'medCabinet', position: [-1.0, 0, -9.6], rotationY: 0 },
    { id: 'supply-sign', asset: 'signSupply', position: [-1.1, 2.5, -2.86], rotationY: 0 },

    // ── Scrub room ──
    {
      id: 'scrub-sink', asset: 'scrubSink', position: [3.0, 0, -9.6], rotationY: 0,
      interactions: [{ id: 'scrub-sink', type: 'computer', label: 'Scrub sink', prompt: 'Scrub in (surgical hand wash)', offset: [0, 1.0, 0.7], radius: 1.7, priority: 2 }],
    },
    { id: 'gown-rack', asset: 'gownRack', position: [1.45, 0, -6.6], rotationY: 90 },
    { id: 'scrub-sanitizer', asset: 'sanitizer', position: [4.6, 0, -3.5], rotationY: 0 },
    { id: 'scrub-sign', asset: 'signScrub', position: [2.9, 2.5, -2.86], rotationY: 0 },
    { id: 'restricted-sign', asset: 'signRestricted', position: [4.86, 2.5, -6.6], rotationY: -90 },

    // ── Operating theatre 1 ──
    {
      id: 'or-table', asset: 'operatingTable', position: [TX, 0, TZ], rotationY: 0,
      interactions: [{
        id: 'operating-table', type: 'workstation', label: 'Operating table', prompt: 'Begin the operation on Mr. Lim',
        offset: [0, 1.1, 1.0], radius: 2.0, priority: 3,
      }],
    },
    { id: 'or-light', asset: 'surgicalLight', position: [TX, 0, TZ], rotationY: 0 },
    { id: 'or-tray', asset: 'instrumentTray', position: [TX - 0.2, 0, TZ - 1.05], rotationY: 0 },
    { id: 'or-back-table', asset: 'backTable', position: [TX - 2.2, 0, TZ - 2.3], rotationY: 0 },
    { id: 'or-anesthesia', asset: 'anesthesiaMachine', position: [TX + 1.75, 0, TZ - 0.9], rotationY: -90 },
    { id: 'or-monitor', asset: 'bedsideMonitor', position: [TX + 1.6, 0, TZ + 0.85], rotationY: -120 },
    { id: 'or-suction', asset: 'suctionUnit', position: [TX + 2.1, 0, TZ + 1.5] },
    { id: 'or-cabinet-ne', asset: 'steelCabinet', position: [12.8, 0, -9.6], rotationY: 0 },
    { id: 'or-cabinet-nw', asset: 'steelCabinet', position: [6.2, 0, -9.6], rotationY: 0 },
    { id: 'or-cabinet-e', asset: 'steelCabinet', position: [13.6, 0, -4.6], rotationY: -90 },
    { id: 'or-xray', asset: 'xrayViewer', position: [13.86, 1.6, -7.2], rotationY: -90 },
    { id: 'or-clock', asset: 'wallClock', position: [TX, 2.4, -3.13], rotationY: 180 },
    { id: 'or-bin-a', asset: 'wasteBin', position: [6.0, 0, -3.6] },
    { id: 'or-bin-b', asset: 'wasteBin', position: [12.4, 0, -3.6] },
    { id: 'or-sign', asset: 'signTheatre', position: [9.5, 2.5, -2.86], rotationY: 0 },

    // ── Corridor ──
    { id: 'gurney', asset: 'gurney', position: [11.0, 0, -2.4], rotationY: 90 },
    { id: 'corridor-plant', asset: 'plant', position: [-13.4, 0, -2.4] },

    // ── Lobby: reception, waiting areas ──
    { id: 'nurse-station', asset: 'nurseStation', position: [0, 0, 4.4], rotationY: 0 },
    { id: 'waiting-chairs-1', asset: 'waitingChairs', position: [-9, 0, 6.2], rotationY: 0 },
    { id: 'waiting-chairs-2', asset: 'waitingChairs', position: [-9, 0, 8.6], rotationY: 180 },
    { id: 'waiting-chairs-3', asset: 'waitingChairs', position: [-12.9, 0, 4.0], rotationY: 90 },
    { id: 'waiting-chairs-4', asset: 'waitingChairs', position: [13.1, 0, 3.4], rotationY: -90 },
    { id: 'waiting-water', asset: 'waterDispenser', position: [-13.5, 0, 9.4], rotationY: 0 },
    { id: 'waiting-plant-a', asset: 'plant', position: [-5.4, 0, 9.4] },
    { id: 'waiting-plant-b', asset: 'plant', position: [-13.4, 0, 1.4] },
    { id: 'lobby-plant-a', asset: 'plant', position: [8.0, 0, 9.4] },
    { id: 'lobby-plant-b', asset: 'plant', position: [12.0, 0, 9.4] },
    { id: 'entrance-sanitizer', asset: 'sanitizer', position: [12.4, 0, 8.9], rotationY: 0 },
    { id: 'wheelchair', asset: 'wheelchair', position: [13.2, 0, 7.6], rotationY: -100 },
  ],

  // Staff (procedural figures from the engine; models can be swapped with setNpcModel).
  npcs: [
    { id: 'nurse-aina', name: 'Nurse Aina', role: 'Charge nurse', position: [0.4, 0, 3.75], rotationY: 0, color: '#4e9fb0',
      interaction: { id: 'nurse-aina', type: 'npc', label: 'Nurse Aina', radius: 2.0, priority: 2 } },
    { id: 'nurse-ward', name: 'Nurse Ravi', role: 'Ward nurse', position: [-6.0, 0, -4.4], rotationY: 160, color: '#4e9fb0',
      interaction: { id: 'nurse-ravi', type: 'npc', label: 'Nurse Ravi', radius: 1.7 } },
    { id: 'anaesthetist', name: 'Dr. Farah', role: 'Anaesthetist', position: [TX + 1.35, 0, TZ - 0.05], rotationY: -90, color: '#2f7a5c',
      interaction: { id: 'dr-farah', type: 'npc', label: 'Dr. Farah', radius: 1.7 } },
    { id: 'scrub-nurse', name: 'Nurse Mei', role: 'Scrub nurse', position: [TX - 0.9, 0, TZ - 1.0], rotationY: 30, color: '#2f7a5c',
      interaction: { id: 'nurse-mei', type: 'npc', label: 'Nurse Mei', radius: 1.7 } },
    { id: 'surgeon', name: 'Dr. Tan', role: 'Consultant surgeon', position: [5.4, 0, -1.4], rotationY: 200, color: '#2f5f8a',
      interaction: { id: 'dr-tan', type: 'npc', label: 'Dr. Tan', radius: 1.8 } },
  ],

  spawns: {
    entrance: { position: [10, 0, 8.6], rotationY: 180 },
    station: { position: [0, 0, 6.2], rotationY: 180 },
    ward: { position: [-8.2, 0, -1.6], rotationY: 180 },
    scrub: { position: [2.9, 0, -1.6], rotationY: 180 },
  },
  defaultSpawn: 'entrance',

  lighting: { panelSpacing: 2.6, panelSize: [1.2, 0.6] },
};
