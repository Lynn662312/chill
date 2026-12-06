import * as THREE from 'three';

export const BED_TOP = 0.62;
export const OR_TABLE_TOP = 0.93;

/**
 * Hospital asset registry — EVERY single clinical furniture item, table, bed, chair,
 * machine, and decorative prop loads a sculpted Blender + Poly Haven PBR GLB.
 * Zero unrefined blocks and zero wall/overhead signboards.
 */
export const hospitalAssets: Record<string, Record<string, unknown>> = {
  operatingTable: {
    file: 'models/operating-table.glb',
    fit: { height: OR_TABLE_TOP },
    rotationY: -90,
    maxMetalness: null,
    collider: { size: [2.1, 0.8] },
  },
  hospitalBed: {
    file: 'models/hospital/hospital-bed.glb',
    fit: { height: 1.07 },
    maxMetalness: null,
    collider: { size: [1.08, 2.2] },
  },
  hospitalBedEmpty: {
    file: 'models/hospital/hospital-bed-empty.glb',
    fit: { height: 1.07 },
    maxMetalness: null,
    collider: { size: [1.08, 2.2] },
  },
  bedsideMonitor: {
    file: 'models/hospital/bedside-monitor.glb',
    fit: { height: 1.61 },
    maxMetalness: null,
    collider: { size: [0.46, 0.46] },
  },
  ivStand: {
    file: 'models/hospital/iv-stand.glb',
    fit: { height: 1.95 },
    maxMetalness: null,
    collider: { size: [0.38, 0.38] },
  },
  visitorChair: {
    file: 'models/hospital/visitor-chair.glb',
    fit: { height: 0.88 },
    maxMetalness: null,
    collider: { size: [0.52, 0.54] },
  },
  sideTable: {
    file: 'models/hospital/side-table.glb',
    fit: { height: 0.56 },
    maxMetalness: null,
    collider: { size: [0.54, 0.44] },
  },
  curtain: {
    file: 'models/hospital/curtain.glb',
    fit: { width: 2.64 },
    offset: [0, 0.36, 0],
    maxMetalness: null,
    collider: { size: [2.6, 0.1] },
  },
  medCabinet: {
    file: 'models/hospital/med-cabinet.glb',
    fit: { height: 1.94 },
    maxMetalness: null,
    collider: { size: [1.2, 0.52] },
  },
  surgicalLight: {
    file: 'models/hospital/surgical-light.glb',
    fit: { height: 1.1 },
    offset: [0, 1.9, 0],
    maxMetalness: null,
    castShadow: false,
    collider: false,
  },
  instrumentTray: {
    file: 'models/hospital/instrument-tray.glb',
    fit: { height: 1.03 },
    maxMetalness: null,
    collider: { size: [0.7, 0.48] },
  },
  anesthesiaMachine: {
    file: 'models/hospital/anesthesia-machine.glb',
    fit: { height: 1.78 },
    maxMetalness: null,
    collider: { size: [0.76, 0.72] },
  },
  scrubSink: {
    file: 'models/hospital/scrub-sink.glb',
    fit: { height: 1.95 },
    maxMetalness: null,
    collider: { size: [1.86, 0.58] },
  },
  gownRack: {
    file: 'models/hospital/gown-rack.glb',
    fit: { height: 1.75 },
    maxMetalness: null,
    collider: { size: [0.98, 0.46] },
  },
  nurseStation: {
    file: 'models/hospital/nurse-station.glb',
    fit: { width: 4.04 },
    maxMetalness: null,
    collider: { size: [4.0, 1.08] },
  },
  waitingChairs: {
    file: 'models/hospital/waiting-chairs.glb',
    fit: { width: 2.48 },
    maxMetalness: null,
    collider: { size: [2.46, 0.58] },
  },
  wheelchair: {
    file: 'models/hospital/wheelchair.glb',
    fit: { height: 0.96 },
    maxMetalness: null,
    collider: { size: [0.7, 0.96] },
  },
  gurney: {
    file: 'models/hospital/gurney.glb',
    fit: { height: 0.96 },
    maxMetalness: null,
    collider: { size: [0.75, 2.02] },
  },
  sanitizer: {
    file: 'models/hospital/sanitizer.glb',
    fit: { height: 1.36 },
    maxMetalness: null,
    collider: { size: [0.34, 0.34] },
  },
  backTable: {
    file: 'models/hospital/back-table.glb',
    fit: { height: 0.98 },
    maxMetalness: null,
    collider: { size: [1.42, 0.72] },
  },
  steelCabinet: {
    file: 'models/hospital/steel-cabinet.glb',
    fit: { height: 1.94 },
    maxMetalness: null,
    collider: { size: [1.2, 0.52] },
  },
  suctionUnit: {
    file: 'models/hospital/suction-unit.glb',
    fit: { height: 1.08 },
    maxMetalness: null,
    collider: { size: [0.44, 0.44] },
  },
  xrayViewer: {
    file: 'models/hospital/xray-viewer.glb',
    fit: { width: 1.24 },
    maxMetalness: null,
    castShadow: false,
    collider: false,
  },
  wasteBin: {
    file: 'models/hospital/waste-bin.glb',
    fit: { height: 0.58 },
    maxMetalness: null,
    collider: { size: [0.4, 0.42] },
  },
  wallClock: {
    file: 'models/hospital/wall-clock.glb',
    fit: { width: 0.34 },
    maxMetalness: null,
    castShadow: false,
    collider: false,
  },
  plant: {
    file: 'models/hospital/plant.glb',
    fit: { height: 1.32 },
    maxMetalness: null,
    collider: { size: [0.56, 0.56] },
  },
  waterDispenser: {
    file: 'models/hospital/water-cooler.glb',
    fit: { height: 1.33 },
    maxMetalness: null,
    collider: { size: [0.38, 0.4] },
  },
};

/** Empty fallback builders map — every asset above resolves to a real sculpted GLB. */
export const hospitalPlaceholders: Record<string, (g: THREE.Group) => void> = {};
