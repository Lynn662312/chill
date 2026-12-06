/**
 * Surgical Wing layout for Seri Medika Hospital.
 * Preserves the exact clinical spatial gameplay (Reception -> Ward 3A -> Scrub Room -> OT 1)
 * while removing ALL floating signboards / wall plaques and upgrading props to Blender/Poly Haven GLBs.
 */
export const WARD_BEDS = [-12.3, -9.7, -7.1, -4.5].map((x, i) => ({ n: i + 1, x, z: -7.7 }));
export const OR_TABLE: [number, number] = [9.4, -6.5];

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
  theatre?: boolean;
}

export const DOORS: DoorDef[] = [
  { id: 'door-ward', wall: 'ward-south', axis: 'x', fixed: -3, from: -8.9, to: -7.5, side: 1, slide: -1 },
  { id: 'door-supply', wall: 'supply-south', axis: 'x', fixed: -3, from: -1.7, to: -0.5, side: 1, slide: 1 },
  { id: 'door-scrub', wall: 'scrub-south', axis: 'x', fixed: -3, from: 2.2, to: 3.6, side: 1, slide: 1 },
  { id: 'door-theatre', wall: 'scrub-east', axis: 'z', fixed: 5, from: -7.6, to: -5.6, side: -1, double: true, theatre: true },
];

const doorOpenings = (wall: string) =>
  DOORS.filter((d) => d.wall === wall).map((d) => ({ type: 'door', from: d.from, to: d.to }));

const bedObjects = WARD_BEDS.flatMap(({ n, x, z }) => [
  {
    id: `ward-bed-${n}`,
    asset: n === 4 ? 'hospitalBedEmpty' : 'hospitalBed',
    position: [x, 0, z],
    rotationY: 0,
    interactions: [
      {
        id: `bed-${n}`,
        type: n === 4 ? 'document' : 'npc',
        label: n === 4 ? 'Bed 4 Chart' : `Bed ${n} Patient`,
        prompt: n === 4 ? 'Review Mr. Lim’s pre-op chart (Bed 4)' : `Check on Bed ${n} patient`,
        offset: [0.95, 1.0, 0.2],
        radius: 1.85,
      },
    ],
  },
  { id: `ward-monitor-${n}`, asset: 'bedsideMonitor', position: [x + 0.85, 0, z - 0.75], rotationY: 0 },
  { id: `ward-iv-${n}`, asset: 'ivStand', position: [x - 0.75, 0, z - 0.7], rotationY: 0 },
  { id: `ward-chair-${n}`, asset: 'visitorChair', position: [x + 0.95, 0, z + 0.65], rotationY: -90 },
  { id: `ward-table-${n}`, asset: 'sideTable', position: [x - 0.82, 0, z - 0.15], rotationY: 0 },
]);

const curtains = [-11.0, -8.4, -5.8].map((x) => ({
  id: `ward-curtain-${x}`,
  asset: 'curtain',
  position: [x, 0, -8.0],
  rotationY: 90,
}));

const [TX, TZ] = OR_TABLE;

export const hospitalLayout = {
  company: { name: '', tagline: '' },

  room: { minX: -14, maxX: 14, minZ: -10, maxZ: 10, height: 3.0, wallThickness: 0.2 },

  floorZones: [
    { id: 'floor', material: 'stone', minX: -14, maxX: 14, minZ: -10, maxZ: 10 },
    { id: 'ward-floor', material: 'timber', minX: -14, maxX: -3, minZ: -10, maxZ: -3 },
    { id: 'or-floor', material: 'stone', minX: 1, maxX: 14, minZ: -10, maxZ: -3 },
  ],

  walls: [
    {
      id: 'north',
      kind: 'exterior',
      from: [-14, -10],
      to: [14, -10],
      openings: [
        { type: 'window', from: -13.4, to: -11.2 },
        { type: 'window', from: -10.9, to: -8.7 },
        { type: 'window', from: -8.3, to: -6.1 },
        { type: 'window', from: -5.8, to: -3.6 },
      ],
    },
    { id: 'east', kind: 'exterior', from: [14, -10], to: [14, 10], openings: [{ type: 'window', from: 2.0, to: 7.6 }] },
    {
      id: 'south',
      kind: 'exterior',
      from: [-14, 10],
      to: [14, 10],
      openings: [
        { type: 'window', from: -12.6, to: -5.4 },
        { type: 'entrance', from: 8.8, to: 11.2 },
      ],
    },
    { id: 'west', kind: 'exterior', from: [-14, -10], to: [-14, 10], openings: [{ type: 'window', from: 2.6, to: 8.4 }] },

    // Ward 3A
    { id: 'ward-south', kind: 'exterior', from: [-14, -3], to: [-3, -3], openings: doorOpenings('ward-south') },
    { id: 'ward-east', kind: 'exterior', from: [-3, -10], to: [-3, -3] },
    // Supply room
    { id: 'supply-south', kind: 'exterior', from: [-3, -3], to: [1, -3], openings: doorOpenings('supply-south') },
    { id: 'supply-east', kind: 'exterior', from: [1, -10], to: [1, -3] },
    // Scrub room (only entrance to OT 1)
    { id: 'scrub-south', kind: 'exterior', from: [1, -3], to: [5, -3], openings: doorOpenings('scrub-south') },
    { id: 'scrub-east', kind: 'exterior', from: [5, -10], to: [5, -3], openings: doorOpenings('scrub-east') },
    // Operating theatre 1
    { id: 'or-south', kind: 'exterior', from: [5, -3], to: [14, -3] },

    // Clean architectural oak/plaster feature wall behind reception — ZERO wall signboard!
    { id: 'station-feature', kind: 'feature', from: [-2.6, 3.0], to: [2.6, 3.0], height: 2.6 },
  ],

  objects: [
    // Ward 3A
    ...bedObjects,
    ...curtains,
    { id: 'ward-sanitizer', asset: 'sanitizer', position: [-9.5, 0, -2.6], rotationY: 0 },
    { id: 'ward-plant', asset: 'plant', position: [-13.4, 0, -3.6] },
    { id: 'ward-bin', asset: 'wasteBin', position: [-3.5, 0, -3.5] },

    // Supply room
    { id: 'supply-cabinet-w', asset: 'medCabinet', position: [-2.6, 0, -6.0], rotationY: 90 },
    { id: 'supply-cabinet-e', asset: 'medCabinet', position: [0.6, 0, -6.0], rotationY: -90 },
    { id: 'supply-cabinet-n', asset: 'medCabinet', position: [-1.0, 0, -9.6], rotationY: 0 },

    // Scrub room
    {
      id: 'scrub-sink',
      asset: 'scrubSink',
      position: [3.0, 0, -9.6],
      rotationY: 0,
      interactions: [
        {
          id: 'scrub-sink',
          type: 'computer',
          label: 'Scrub Sink',
          prompt: 'Perform hands-on surgical hand scrub',
          offset: [0, 1.0, 0.7],
          radius: 1.85,
          priority: 2,
        },
      ],
    },
    { id: 'gown-rack', asset: 'gownRack', position: [1.45, 0, -6.6], rotationY: 90 },
    { id: 'scrub-sanitizer', asset: 'sanitizer', position: [4.55, 0, -3.55], rotationY: 0 },

    // Operating theatre 1
    {
      id: 'or-table',
      asset: 'operatingTable',
      position: [TX, 0, TZ],
      rotationY: 0,
      interactions: [
        {
          id: 'operating-table',
          type: 'workstation',
          label: 'Operating Table',
          prompt: 'Conduct WHO Time-Out and operate on Mr. Lim',
          offset: [0, 1.1, 1.0],
          radius: 2.1,
          priority: 3,
        },
      ],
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
    { id: 'or-clock', asset: 'wallClock', position: [TX, 2.35, -3.13], rotationY: 180 },
    { id: 'or-bin-a', asset: 'wasteBin', position: [6.0, 0, -3.6] },
    { id: 'or-bin-b', asset: 'wasteBin', position: [12.4, 0, -3.6] },

    // Corridor
    { id: 'gurney', asset: 'gurney', position: [11.0, 0, -2.4], rotationY: 90 },
    { id: 'corridor-plant', asset: 'plant', position: [-13.4, 0, -2.4] },

    // Lobby: architectural reception & warm waiting lounges (zero signboards)
    { id: 'nurse-station', asset: 'nurseStation', position: [0, 0, 4.4], rotationY: 0 },
    { id: 'waiting-chairs-1', asset: 'waitingChairs', position: [-9, 0, 6.2], rotationY: 0 },
    { id: 'waiting-chairs-2', asset: 'waitingChairs', position: [-9, 0, 8.6], rotationY: 180 },
    { id: 'waiting-chairs-3', asset: 'waitingChairs', position: [-12.9, 0, 4.0], rotationY: 90 },
    { id: 'waiting-chairs-4', asset: 'waitingChairs', position: [13.1, 0, 3.4], rotationY: -90 },
    { id: 'waiting-side-table-1', asset: 'sideTable', position: [-6.8, 0, 7.4], rotationY: 0 },
    { id: 'waiting-side-table-2', asset: 'sideTable', position: [12.2, 0, 5.4], rotationY: 0 },
    { id: 'waiting-water', asset: 'waterDispenser', position: [-13.5, 0, 9.4], rotationY: 0 },
    { id: 'waiting-plant-a', asset: 'plant', position: [-5.4, 0, 9.4] },
    { id: 'waiting-plant-b', asset: 'plant', position: [-13.4, 0, 1.4] },
    { id: 'lobby-plant-a', asset: 'plant', position: [8.0, 0, 9.4] },
    { id: 'lobby-plant-b', asset: 'plant', position: [12.0, 0, 9.4] },
    { id: 'entrance-sanitizer', asset: 'sanitizer', position: [12.4, 0, 8.9], rotationY: 0 },
    { id: 'wheelchair', asset: 'wheelchair', position: [13.2, 0, 7.6], rotationY: -100 },
  ],

  npcs: [
    {
      id: 'nurse-aina',
      name: 'Nurse Aina',
      role: 'Charge Nurse',
      position: [0.4, 0, 3.75],
      rotationY: 0,
      color: '#4e9fb0',
      interaction: { id: 'nurse-aina', type: 'npc', label: 'Nurse Aina', prompt: 'Talk to Nurse Aina', radius: 2.1, priority: 2 },
    },
    {
      id: 'nurse-ward',
      name: 'Nurse Ravi',
      role: 'Ward Nurse',
      position: [-6.0, 0, -4.4],
      rotationY: 160,
      color: '#4e9fb0',
      interaction: { id: 'nurse-ravi', type: 'npc', label: 'Nurse Ravi', prompt: 'Talk to Nurse Ravi', radius: 1.85 },
    },
    {
      id: 'anaesthetist',
      name: 'Dr. Farah',
      role: 'Anaesthetist',
      position: [TX + 1.35, 0, TZ - 0.05],
      rotationY: -90,
      color: '#2f7a5c',
      interaction: { id: 'dr-farah', type: 'npc', label: 'Dr. Farah', prompt: 'Consult Dr. Farah', radius: 1.85 },
    },
    {
      id: 'scrub-nurse',
      name: 'Nurse Mei',
      role: 'Scrub Nurse',
      position: [TX - 0.9, 0, TZ - 1.0],
      rotationY: 30,
      color: '#2f7a5c',
      interaction: { id: 'nurse-mei', type: 'npc', label: 'Nurse Mei', prompt: 'Consult Nurse Mei', radius: 1.85 },
    },
    {
      id: 'surgeon',
      name: 'Dr. Tan',
      role: 'Consultant Surgeon',
      position: [5.4, 0, -1.4],
      rotationY: 200,
      color: '#2f5f8a',
      interaction: { id: 'dr-tan', type: 'npc', label: 'Dr. Tan', prompt: 'Consult Dr. Tan', radius: 1.95 },
    },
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

export const WARD_PATIENTS: Record<
  number,
  { character: 'customer-bakery' | 'customer-cafe' | 'manager'; name: string; info: string; intro: string }
> = {
  1: {
    character: 'customer-bakery',
    name: 'Mdm. Siti Aminah, 67',
    info: 'Total knee replacement · Day 2',
    intro:
      'Good morning, Doctor! Physio said I can try taking a few steps this afternoon. My knee feels so much steadier already.',
  },
  2: {
    character: 'customer-cafe',
    name: 'Ms. Priya Nair, 29',
    info: 'Laparoscopic appendicectomy · Day 1',
    intro:
      'Morning, Doctor. The soreness is much lighter today and my sister is keeping me company. When can I move off porridge?',
  },
  3: {
    character: 'manager',
    name: 'Ms. Chen Mei Ling, 35',
    info: 'Laparoscopic cholecystectomy · Day 1',
    intro:
      'Hi Doctor. The keyhole sites are a little tender when I laugh, but I slept right through the night. Nurse Ravi says discharge might be tomorrow.',
  },
};

export const WARD_ROUND: { at: [number, number]; face: number }[] = [
  { at: [-6.0, -4.4], face: 160 },
  { at: [-11.3, -5.6], face: 180 },
  { at: [-8.7, -5.6], face: 180 },
];
