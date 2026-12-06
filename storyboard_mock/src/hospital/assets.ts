// ─────────────────────────────────────────────────────────────────────────────
// HOSPITAL ASSET REGISTRY for the shared environment engine (same format as
// background/src/config/assets.js) + the procedural placeholders it builds
// when there is no GLB (passed to the engine as `placeholderBuilders`).
//
// Conventions (engine): model front faces local +Z, footprint centred on the
// origin, base on y = 0. `collider` = walk-blocking footprint [width, depth].
// Beds: head end at local -Z, feet at +Z. Mattress top at BED_TOP.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const BED_TOP = 0.62;
/** Height of the operating table pad (fit height of the Hi3D table). */
export const OR_TABLE_TOP = 0.93;

export const hospitalAssets: Record<string, Record<string, unknown>> = {
  // Hi3D models (optimized copies in public/models/, see scripts/optimize-assets.mjs)
  operatingTable: {
    file: 'models/operating-table.glb', fit: { height: OR_TABLE_TOP }, rotationY: -90,
    collider: { size: [2.1, 0.8] }, placeholder: 'opTablePlaceholder',
  },
  // Procedural props
  hospitalBed: { file: null, placeholder: 'hospitalBed', collider: { size: [1.1, 2.2] } },
  hospitalBedEmpty: { file: null, placeholder: 'hospitalBedEmpty', collider: { size: [1.1, 2.2] } },
  bedsideMonitor: { file: null, placeholder: 'bedsideMonitor', collider: { size: [0.4, 0.4] } },
  ivStand: { file: null, placeholder: 'ivStand', collider: { size: [0.35, 0.35] } },
  visitorChair: { file: null, placeholder: 'visitorChair', collider: { size: [0.5, 0.5] } },
  curtain: { file: null, placeholder: 'curtain', collider: { size: [2.6, 0.1] } },
  medCabinet: { file: null, placeholder: 'medCabinet', collider: { size: [1.2, 0.5] } },
  surgicalLight: { file: null, placeholder: 'surgicalLight', collider: false },
  instrumentTray: { file: null, placeholder: 'instrumentTray', collider: { size: [0.7, 0.4] } },
  anesthesiaMachine: { file: null, placeholder: 'anesthesiaMachine', collider: { size: [0.75, 0.65] } },
  scrubSink: { file: null, placeholder: 'scrubSink', collider: { size: [1.9, 0.6] } },
  gownRack: { file: null, placeholder: 'gownRack', collider: { size: [1.0, 0.45] } },
  nurseStation: { file: null, placeholder: 'nurseStation', collider: { size: [4.0, 1.1] } },
  waitingChairs: { file: null, placeholder: 'waitingChairs', collider: { size: [2.5, 0.6] } },
  wheelchair: { file: null, placeholder: 'wheelchair', collider: { size: [0.7, 1.0] } },
  gurney: { file: null, placeholder: 'gurney', collider: { size: [0.75, 2.0] } },
  sanitizer: { file: null, placeholder: 'sanitizer', collider: { size: [0.3, 0.3] } },
  signWard: { file: null, placeholder: 'signWard', collider: false },
  signTheatre: { file: null, placeholder: 'signTheatre', collider: false },
  signSupply: { file: null, placeholder: 'signSupply', collider: false },
  signScrub: { file: null, placeholder: 'signScrub', collider: false },
  signRestricted: { file: null, placeholder: 'signRestricted', collider: false },
  signReception: { file: null, placeholder: 'signReception', collider: false },
  backTable: { file: null, placeholder: 'backTable', collider: { size: [1.4, 0.7] } },
  steelCabinet: { file: null, placeholder: 'steelCabinet', collider: { size: [1.2, 0.5] } },
  suctionUnit: { file: null, placeholder: 'suctionUnit', collider: { size: [0.45, 0.45] } },
  xrayViewer: { file: null, placeholder: 'xrayViewer', collider: false },
  wasteBin: { file: null, placeholder: 'wasteBin', collider: { size: [0.4, 0.4] } },
  wallClock: { file: null, placeholder: 'wallClock', collider: false },
};

// ── Builder helpers ──────────────────────────────────────────────────────────
const matCache = new Map<string, THREE.Material>();
function mat(color: string, opts: THREE.MeshStandardMaterialParameters = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts }));
  return matCache.get(key)!;
}
const STEEL = { metalness: 0.75, roughness: 0.3 };
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 16);

type V3 = [number, number, number];
function B(g: THREE.Object3D, m: THREE.Material, [sx, sy, sz]: V3, [x, y, z]: V3, rot?: V3) {
  const mesh = new THREE.Mesh(boxGeo, m);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(...rot);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
function C(g: THREE.Object3D, m: THREE.Material, r: number, h: number, [x, y, z]: V3, rot?: V3) {
  const mesh = new THREE.Mesh(cylGeo, m);
  mesh.scale.set(r, h, r);
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(...rot);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function plane(g: THREE.Object3D, m: THREE.Material, w: number, h: number, [x, y, z]: V3, rotY = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  g.add(mesh);
  return mesh;
}

let monitorTex: THREE.Texture | null = null;
function monitorScreen() {
  monitorTex ??= canvasTex(256, 160, (ctx) => {
    ctx.fillStyle = '#04100c';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#38f28c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x < 256; x++) {
      const p = (x % 64) / 64;
      const y = 50 - (p > 0.3 && p < 0.34 ? 34 : p > 0.34 && p < 0.37 ? -10 : Math.sin(p * 20) * 2);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = '#38f28c';
    ctx.fillText('72', 12, 130);
    ctx.fillStyle = '#f2e14c';
    ctx.fillText('118/76', 70, 130);
    ctx.fillStyle = '#4cd3f2';
    ctx.fillText('98', 200, 130);
  });
  return new THREE.MeshBasicMaterial({ map: monitorTex, toneMapped: false });
}

function signBuilder(text: string, sub: string) {
  let tex: THREE.Texture | null = null;
  return (g: THREE.Group) => {
    tex ??= canvasTex(512, 128, (ctx) => {
      ctx.fillStyle = '#1f6f8b';
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 52px system-ui, sans-serif';
      ctx.fillText(text, 24, 62);
      ctx.font = '400 30px system-ui, sans-serif';
      ctx.fillStyle = '#cfe9f2';
      ctx.fillText(sub, 24, 106);
    });
    B(g, mat('#1f6f8b'), [1.6, 0.4, 0.04], [0, 0, 0]);
    plane(g, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 1.58, 0.38, [0, 0, 0.021]);
    plane(g, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 1.58, 0.38, [0, 0, -0.021], Math.PI);
  };
}

function bed(g: THREE.Group, occupied: boolean) {
  const frame = mat('#d9dee2', { roughness: 0.45, metalness: 0.3 });
  const sheet = mat('#f4f6f7', { roughness: 0.95 });
  const blanket = mat('#7fb3c9', { roughness: 0.95 });
  // Wheels, base, legs
  for (const x of [-0.4, 0.4]) for (const z of [-0.95, 0.95]) {
    C(g, mat('#2a2d30'), 0.05, 0.04, [x, 0.05, z], [0, 0, Math.PI / 2]);
    C(g, mat('#9aa3a8', STEEL), 0.025, 0.36, [x, 0.25, z]);
  }
  B(g, frame, [0.95, 0.08, 2.1], [0, 0.46, 0]);
  B(g, sheet, [0.9, 0.12, 2.0], [0, BED_TOP - 0.06, 0]); // mattress
  B(g, frame, [1.0, 0.75, 0.06], [0, 0.72, -1.06]); // headboard
  B(g, frame, [1.0, 0.45, 0.06], [0, 0.6, 1.06]); // footboard
  B(g, mat('#ffffff', { roughness: 0.9 }), [0.24, 0.32, 0.01], [0.2, 0.64, 1.1]); // chart clipboard
  for (const s of [-1, 1]) B(g, frame, [0.03, 0.2, 0.9], [s * 0.49, BED_TOP + 0.12, -0.4]); // side rails
  B(g, mat('#ffffff', { roughness: 1 }), [0.6, 0.1, 0.35], [0, BED_TOP + 0.05, -0.78]); // pillow
  if (occupied) {
    // Blanket over the patient from the chest down (the character model lies under it).
    B(g, blanket, [0.94, 0.26, 1.42], [0, BED_TOP + 0.11, 0.31]);
    for (const s of [-1, 1]) B(g, blanket, [0.02, 0.36, 1.42], [s * 0.47, BED_TOP - 0.04, 0.31]);
    B(g, sheet, [0.95, 0.05, 0.2], [0, BED_TOP + 0.21, -0.36]); // folded sheet edge at the chest
  } else {
    B(g, blanket, [0.92, 0.03, 0.5], [0, BED_TOP + 0.015, 0.7]); // folded at the foot
  }
}

export const hospitalPlaceholders: Record<string, (g: THREE.Group, M: Record<string, THREE.Material>) => void> = {
  hospitalBed: (g) => bed(g, true),
  hospitalBedEmpty: (g) => bed(g, false),

  bedsideMonitor(g) {
    C(g, mat('#3b4146'), 0.2, 0.03, [0, 0.015, 0]);
    C(g, mat('#b8c0c5', STEEL), 0.02, 1.3, [0, 0.67, 0]);
    B(g, mat('#e9edef'), [0.42, 0.3, 0.1], [0, 1.45, 0]);
    plane(g, monitorScreen(), 0.36, 0.23, [0, 1.46, 0.051]);
  },

  ivStand(g) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      B(g, mat('#9aa3a8', STEEL), [0.3, 0.02, 0.03], [Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14], [0, -a, 0]);
    }
    C(g, mat('#c3cbd0', STEEL), 0.012, 1.9, [0, 0.98, 0]);
    B(g, mat('#c3cbd0', STEEL), [0.4, 0.015, 0.015], [0, 1.9, 0]);
    B(g, mat('#e6f4ff', { transparent: true, opacity: 0.7, roughness: 0.1 }), [0.1, 0.17, 0.04], [0.14, 1.75, 0]);
    C(g, mat('#e6f4ff', { transparent: true, opacity: 0.6 }), 0.003, 0.6, [0.14, 1.36, 0]);
  },

  visitorChair(g) {
    const seat = mat('#5b8aa0', { roughness: 0.8 });
    for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) C(g, mat('#8f989d', STEEL), 0.015, 0.45, [x, 0.225, z]);
    B(g, seat, [0.46, 0.06, 0.46], [0, 0.47, 0]);
    B(g, seat, [0.46, 0.45, 0.05], [0, 0.72, -0.22]);
  },

  curtain(g) {
    const fabric = mat('#a9d3dc', { roughness: 1, side: THREE.DoubleSide });
    // Ceiling rail + pleated panel (alternating angled strips)
    B(g, mat('#c3cbd0', STEEL), [2.6, 0.03, 0.03], [0, 2.75, 0]);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x = -1.3 + (i + 0.5) * (2.6 / n);
      B(g, fabric, [2.6 / n + 0.01, 2.2, 0.012], [x, 1.4, (i % 2 ? 1 : -1) * 0.025], [0, (i % 2 ? 1 : -1) * 0.35, 0]);
    }
  },

  medCabinet(g) {
    B(g, mat('#e8ecee', { roughness: 0.5 }), [1.2, 2.0, 0.5], [0, 1.0, 0]);
    B(g, mat('#cfe7ef', { transparent: true, opacity: 0.35, roughness: 0.05 }), [1.12, 1.1, 0.01], [0, 1.4, 0.255]);
    const colors = ['#4f8fd6', '#ffffff', '#7cc39a', '#f0c35a'];
    for (const y of [0.95, 1.3, 1.65]) {
      B(g, mat('#f5f7f8'), [1.12, 0.015, 0.45], [0, y - 0.08, 0]);
      for (let i = 0; i < 5; i++) B(g, mat(colors[(i + Math.round(y * 10)) % 4]), [0.16, 0.12, 0.2], [-0.42 + i * 0.21, y - 0.01, 0.05]);
    }
    B(g, mat('#c9d0d4', STEEL), [1.12, 0.006, 0.01], [0, 0.42, 0.255]);
  },

  surgicalLight(g) {
    // Ceiling mount, articulated arm, two lamp heads over the table.
    C(g, mat('#e3e8ea', STEEL), 0.12, 0.08, [0, 2.96, 0]);
    C(g, mat('#e3e8ea', STEEL), 0.03, 0.55, [0, 2.65, 0]);
    B(g, mat('#e3e8ea', STEEL), [0.9, 0.06, 0.06], [0.3, 2.38, 0]);
    for (const [x, z] of [[-0.15, 0.1], [0.7, -0.1]] as [number, number][]) {
      C(g, mat('#e3e8ea', STEEL), 0.02, 0.3, [x, 2.22, z]);
      C(g, mat('#f2f4f5', { roughness: 0.4 }), 0.32, 0.09, [x, 2.05, z]);
      C(g, new THREE.MeshBasicMaterial({ color: '#fffbe8', toneMapped: false }), 0.27, 0.01, [x, 2.0, z]);
    }
  },

  instrumentTray(g) {
    C(g, mat('#3b4146'), 0.2, 0.03, [0.25, 0.015, 0]);
    C(g, mat('#c3cbd0', STEEL), 0.02, 1.0, [0.25, 0.5, 0]);
    B(g, mat('#cfd7dc', STEEL), [0.7, 0.025, 0.36], [0, 1.0, 0]);
    B(g, mat('#3f86a8', { roughness: 1 }), [0.66, 0.006, 0.32], [0, 1.016, 0]); // sterile drape
    for (let i = 0; i < 6; i++) B(g, mat('#dfe5e8', STEEL), [0.015, 0.01, 0.16], [-0.25 + i * 0.1, 1.025, 0]);
  },

  anesthesiaMachine(g) {
    B(g, mat('#e6eaec', { roughness: 0.5 }), [0.7, 1.0, 0.55], [0, 0.6, 0]);
    for (const x of [-0.3, 0.3]) for (const z of [-0.22, 0.22]) C(g, mat('#2a2d30'), 0.04, 0.05, [x, 0.04, z], [0, 0, Math.PI / 2]);
    B(g, mat('#3b4146'), [0.6, 0.4, 0.06], [0, 1.4, -0.05]);
    plane(g, monitorScreen(), 0.54, 0.34, [0, 1.4, -0.015]);
    for (const [x, c] of [[-0.25, '#2e8b57'], [-0.12, '#f5f5f5'], [0.01, '#3c6fd1']] as [number, string][])
      C(g, mat(c, { roughness: 0.4 }), 0.05, 0.6, [x, 0.65, 0.3]); // gas cylinders
    B(g, mat('#d0d6d9'), [0.65, 0.04, 0.5], [0, 1.12, 0]);
  },

  scrubSink(g) {
    const steel = mat('#d6dde1', STEEL);
    B(g, steel, [1.8, 0.85, 0.55], [0, 0.425, 0]);
    B(g, mat('#b9c3c8', STEEL), [1.7, 0.25, 0.45], [0, 0.95, 0]); // trough
    B(g, mat('#eef3f4', { roughness: 0.3 }), [1.8, 0.8, 0.04], [0, 1.5, -0.26]); // splash back
    for (const x of [-0.55, 0, 0.55]) {
      C(g, steel, 0.015, 0.25, [x, 1.25, -0.12], [Math.PI / 3, 0, 0]); // gooseneck taps
      B(g, mat('#f7f7f2'), [0.14, 0.2, 0.06], [x, 1.7, -0.22]); // soap dispensers
    }
  },

  gownRack(g) {
    const steel = mat('#c3cbd0', STEEL);
    for (const x of [-0.45, 0.45]) C(g, steel, 0.015, 1.7, [x, 0.85, 0]);
    B(g, steel, [0.95, 0.02, 0.02], [0, 1.7, 0]);
    for (let i = 0; i < 5; i++) B(g, mat('#3f8f74', { roughness: 1 }), [0.14, 0.95, 0.32], [-0.32 + i * 0.16, 1.2, 0]);
  },

  nurseStation(g) {
    const front = mat('#f2f4f3', { roughness: 0.6 });
    const top = mat('#7fb7c4', { roughness: 0.4 });
    B(g, front, [3.8, 1.1, 0.12], [0, 0.55, 0.42]); // front fascia
    B(g, mat('#2f8fa3'), [3.8, 0.1, 0.13], [0, 0.85, 0.425]); // accent stripe
    B(g, top, [3.9, 0.05, 0.3], [0, 1.12, 0.38]); // ledge
    B(g, mat('#d8cfc0'), [3.7, 0.04, 0.75], [0, 0.75, 0]); // desk
    for (const s of [-1, 1]) B(g, front, [0.12, 1.1, 0.95], [s * 1.9, 0.55, 0]);
    for (const x of [-1.0, 0.4]) {
      B(g, mat('#16181a'), [0.05, 0.25, 0.05], [x, 0.89, -0.15]);
      B(g, mat('#16181a'), [0.55, 0.34, 0.03], [x, 1.18, -0.15]);
    }
    B(g, mat('#f7f7f2'), [0.3, 0.06, 0.4], [1.3, 0.8, -0.1]); // files
  },

  waitingChairs(g) {
    const steel = mat('#9aa3a8', STEEL);
    B(g, steel, [2.4, 0.05, 0.06], [0, 0.35, 0]);
    for (const x of [-1.0, 1.0]) B(g, steel, [0.06, 0.35, 0.4], [x, 0.175, 0]);
    for (let i = 0; i < 4; i++) {
      const x = -0.9 + i * 0.6;
      B(g, mat('#3f7f99', { roughness: 0.8 }), [0.5, 0.06, 0.48], [x, 0.45, 0.02]);
      B(g, mat('#3f7f99', { roughness: 0.8 }), [0.5, 0.45, 0.05], [x, 0.7, -0.22], [-0.12, 0, 0]);
    }
  },

  wheelchair(g) {
    const steel = mat('#b8c0c5', STEEL);
    for (const s of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 24), mat('#2a2d30'));
      wheel.position.set(s * 0.3, 0.3, -0.05);
      wheel.rotation.y = Math.PI / 2;
      g.add(wheel);
      C(g, mat('#2a2d30'), 0.05, 0.03, [s * 0.22, 0.05, 0.38], [0, 0, Math.PI / 2]);
      B(g, steel, [0.02, 0.6, 0.02], [s * 0.24, 0.6, -0.25]);
    }
    B(g, mat('#2a3540'), [0.46, 0.05, 0.45], [0, 0.5, 0]);
    B(g, mat('#2a3540'), [0.46, 0.45, 0.04], [0, 0.78, -0.24]);
  },

  gurney(g) {
    const steel = mat('#c3cbd0', STEEL);
    for (const x of [-0.3, 0.3]) for (const z of [-0.85, 0.85]) {
      C(g, mat('#2a2d30'), 0.05, 0.04, [x, 0.05, z], [0, 0, Math.PI / 2]);
      C(g, steel, 0.02, 0.7, [x, 0.4, z]);
    }
    B(g, steel, [0.68, 0.05, 1.95], [0, 0.76, 0]);
    B(g, mat('#f4f6f7', { roughness: 0.95 }), [0.64, 0.08, 1.9], [0, 0.82, 0]);
    B(g, mat('#ffffff'), [0.45, 0.08, 0.3], [0, 0.9, -0.75]);
  },

  sanitizer(g) {
    C(g, mat('#c3cbd0', STEEL), 0.02, 1.2, [0, 0.6, 0]);
    C(g, mat('#3b4146'), 0.15, 0.03, [0, 0.015, 0]);
    B(g, mat('#f7f7f2'), [0.14, 0.24, 0.1], [0, 1.25, 0]);
    B(g, mat('#2f8fa3'), [0.1, 0.06, 0.02], [0, 1.3, 0.055]);
  },

  opTablePlaceholder(g) {
    B(g, mat('#39424a', STEEL), [2.0, 0.08, 0.55], [0, OR_TABLE_TOP - 0.04, 0]);
    C(g, mat('#b9c2c8', STEEL), 0.1, OR_TABLE_TOP - 0.1, [0, (OR_TABLE_TOP - 0.1) / 2, 0]);
  },

  signWard: signBuilder('Ward 3A', 'Wad · 4 beds'),
  signTheatre: signBuilder('Operating Theatre 1', 'Entry via scrub room · Staff only'),
  signSupply: signBuilder('Supply Room', 'Bilik Bekalan'),
  signScrub: signBuilder('Scrub Room · OT 1', 'Bilik Cuci Tangan · Staff only'),
  signRestricted: signBuilder('Restricted Area', 'Sterile zone · Scrubbed staff only'),
  signReception: signBuilder('Reception · Admissions', 'Kaunter Pendaftaran'),

  // Back table: large steel instrument table, draped, beside the operating table.
  backTable(g) {
    const steel = mat('#cfd7dc', STEEL);
    for (const x of [-0.62, 0.62]) for (const z of [-0.3, 0.3]) C(g, steel, 0.02, 0.9, [x, 0.45, z]);
    B(g, steel, [1.35, 0.03, 0.66], [0, 0.9, 0]);
    B(g, mat('#3f86a8', { roughness: 1 }), [1.4, 0.18, 0.7], [0, 0.84, 0]); // drape hanging over the edges
    for (let i = 0; i < 9; i++) B(g, mat('#e3e8ea', STEEL), [0.02, 0.012, 0.2], [-0.5 + i * 0.12, 0.94, -0.1]);
    B(g, mat('#e3e8ea', STEEL), [0.3, 0.05, 0.2], [0.4, 0.955, 0.18]); // kidney dish
  },

  steelCabinet(g) {
    const steel = mat('#d6dde1', STEEL);
    B(g, steel, [1.2, 1.9, 0.5], [0, 0.95, 0]);
    B(g, mat('#cfe7ef', { transparent: true, opacity: 0.3, roughness: 0.05 }), [0.56, 1.0, 0.01], [-0.29, 1.35, 0.255]);
    B(g, mat('#cfe7ef', { transparent: true, opacity: 0.3, roughness: 0.05 }), [0.56, 1.0, 0.01], [0.29, 1.35, 0.255]);
    for (const y of [1.0, 1.35, 1.7]) for (let i = 0; i < 4; i++) B(g, mat(i % 2 ? '#ffffff' : '#9fc6e0'), [0.2, 0.14, 0.25], [-0.42 + i * 0.28, y, 0.05]);
    for (const y of [0.25, 0.55]) B(g, mat('#c3cbd0', STEEL), [1.1, 0.26, 0.01], [0, y, 0.255]);
  },

  suctionUnit(g) {
    C(g, mat('#3b4146'), 0.2, 0.03, [0, 0.03, 0]);
    C(g, mat('#c3cbd0', STEEL), 0.02, 0.9, [0, 0.45, 0]);
    B(g, mat('#e6eaec'), [0.35, 0.25, 0.3], [0, 0.95, 0]);
    for (const x of [-0.09, 0.09]) C(g, mat('#e9f3f6', { transparent: true, opacity: 0.6 }), 0.07, 0.22, [x, 0.6, 0.12]);
  },

  xrayViewer(g) {
    B(g, mat('#e6eaec'), [1.2, 0.7, 0.06], [0, 0, 0]);
    plane(g, new THREE.MeshBasicMaterial({ color: '#f4f8ff', toneMapped: false }), 1.1, 0.6, [0, 0, 0.031]);
    for (const x of [-0.28, 0.28]) plane(g, mat('#2b3138', { roughness: 0.4 }), 0.42, 0.5, [x, 0, 0.033]);
  },

  wasteBin(g) {
    C(g, mat('#f2c23a'), 0.18, 0.55, [0, 0.275, 0]);
    C(g, mat('#3b4146'), 0.19, 0.04, [0, 0.57, 0]);
  },

  wallClock(g) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), mat('#ffffff'));
    face.position.z = 0.03;
    g.add(face);
    C(g, mat('#3b4146'), 0.22, 0.05, [0, 0, 0], [Math.PI / 2, 0, 0]);
    B(g, mat('#16181a'), [0.015, 0.14, 0.005], [0, 0.06, 0.035]);
    B(g, mat('#16181a'), [0.1, 0.015, 0.005], [0.05, 0, 0.035]);
  },
};
