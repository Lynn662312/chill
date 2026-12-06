import * as THREE from 'three';

export type DoctorSpeakerId =
  | 'dr-tan'
  | 'dr-farah'
  | 'nurse-aina'
  | 'nurse-ravi'
  | 'nurse-mei'
  | 'patient-lim';

export type SurgicalToolId =
  | 'sponge'
  | 'marker'
  | 'syringe'
  | 'scalpel'
  | 'forceps'
  | 'needleHolder'
  | 'gauze';

export const TOOL_ORDER: SurgicalToolId[] = [
  'sponge',
  'marker',
  'syringe',
  'scalpel',
  'forceps',
  'needleHolder',
  'gauze',
];

export const TOOL_META: Record<
  SurgicalToolId,
  { name: string; short: string; model: string; hint: string }
> = {
  sponge: {
    name: 'Iodine Sponge',
    short: 'Sponge',
    model: 'models/or/sponge.glb',
    hint: 'Drag across the dashed sterile field to disinfect with povidone-iodine.',
  },
  marker: {
    name: 'Skin Marker',
    short: 'Marker',
    model: 'models/or/marker.glb',
    hint: 'Trace steadily along the dotted incision guide.',
  },
  syringe: {
    name: 'Lignocaine Syringe',
    short: 'Syringe',
    model: 'models/or/syringe.glb',
    hint: 'Press and hold on each of the 4 perimeter targets until the anaesthetic wheal inflates.',
  },
  scalpel: {
    name: 'No. 15 Scalpel',
    short: 'Scalpel',
    model: 'models/or/scalpel.glb',
    hint: 'Drag slowly along your marked line. Switch to gauze if bleeding builds up.',
  },
  forceps: {
    name: 'Tissue Forceps',
    short: 'Forceps',
    model: 'models/or/forceps.glb',
    hint: 'Hold the exposed cyst and drag smoothly upward to extract the capsule intact.',
  },
  needleHolder: {
    name: 'Needle Holder',
    short: 'Suture',
    model: 'models/or/needle-holder.glb',
    hint: 'Drag across each blue stitch target (left to right) to approximate the wound edges.',
  },
  gauze: {
    name: 'Sterile Gauze',
    short: 'Gauze',
    model: 'models/or/gauze.glb',
    hint: 'Hold directly on pooled blood for haemostasis, or place over the sutured wound to dress.',
  },
};

export interface HospitalProgress {
  checkedIn: boolean;
  chartReviewed: boolean;
  scrubbed: boolean;
  timeoutDone: boolean;
  operations: number;
}

export interface SurgeryVitals {
  hr: number;
  sys: number;
  dia: number;
  spo2: number;
  bloodLoss: number;
}

export interface SurgeryMistake {
  atMs: number;
  text: string;
  penalty: number;
}

export interface SurgeryMetrics {
  coverage: number;
  injections: number;
  removed: boolean;
  stitched: number;
  bandaged: boolean;
  haemostasisBlots: number;
}

export const emptySurgeryMetrics = (): SurgeryMetrics => ({
  coverage: 0,
  injections: 0,
  removed: false,
  stitched: 0,
  bandaged: false,
  haemostasisBlots: 0,
});

export type SurgeryStepId =
  | 'scrub'
  | 'mark'
  | 'anesthesia'
  | 'incision'
  | 'remove'
  | 'suture'
  | 'bandage';

export interface SurgeryStepDef {
  id: SurgeryStepId;
  title: string;
  shortTitle: string;
  tool: SurgicalToolId;
  instruction: string;
  check: (m: SurgeryMetrics) => boolean;
  progress: (m: SurgeryMetrics) => number;
  onComplete?: { anesthetized?: boolean; bleedRate?: number };
}

export const FATAL_BLOOD_LOSS = 800;
export const BASE_VITALS: SurgeryVitals = { hr: 92, sys: 134, dia: 86, spo2: 98, bloodLoss: 0 };

/** Shared world dimensions (metres). Patient lies along X, head at +X. */
export const TABLE_TOP = 0.9;
export const BODY_HEIGHT = 0.2;

export interface SitePoint {
  x: number;
  y: number;
}

export const SITE = {
  width: 0.4,
  height: 0.26,
  center: new THREE.Vector3(0, TABLE_TOP + BODY_HEIGHT + 0.002, 0),
};

export const CANVAS_W = 1024;
export const CANVAS_H = Math.round((CANVAS_W * SITE.height) / SITE.width);

export const GUIDE = { a: { x: -0.08, y: -0.02 }, b: { x: 0.08, y: 0.02 } };

export const lerpGuide = (t: number): SitePoint => ({
  x: GUIDE.a.x + (GUIDE.b.x - GUIDE.a.x) * t,
  y: GUIDE.a.y + (GUIDE.b.y - GUIDE.a.y) * t,
});

export const GUIDE_SAMPLES: SitePoint[] = Array.from({ length: 25 }, (_, i) => lerpGuide(i / 24));
export const SUTURE_POINTS: SitePoint[] = [0.12, 0.31, 0.5, 0.69, 0.88].map(lerpGuide);
export const ANESTHESIA_POINTS: SitePoint[] = [
  { x: -0.105, y: -0.026 },
  { x: 0.105, y: 0.026 },
  { x: -0.012, y: 0.045 },
  { x: 0.012, y: -0.045 },
];
export const SCRUB_AREA = { minX: -0.13, maxX: 0.13, minY: -0.08, maxY: 0.08, cell: 0.02 };
export const SCRUB_COLS = Math.round((SCRUB_AREA.maxX - SCRUB_AREA.minX) / SCRUB_AREA.cell);
export const SCRUB_ROWS = Math.round((SCRUB_AREA.maxY - SCRUB_AREA.minY) / SCRUB_AREA.cell);
export const SCRUB_DAB_RADIUS = 0.025;
export const CYST_RADIUS = 0.018;

export const SURGERY_STEPS: SurgeryStepDef[] = [
  {
    id: 'scrub',
    title: 'Disinfect Surgical Field',
    shortTitle: 'Prep',
    tool: 'sponge',
    instruction: 'Sweep the povidone-iodine sponge across the dashed field until fully prepped.',
    check: (m) => m.coverage >= 0.85,
    progress: (m) => Math.min(1, m.coverage / 0.85),
  },
  {
    id: 'mark',
    title: 'Mark Elliptical Incision',
    shortTitle: 'Mark',
    tool: 'marker',
    instruction: 'Trace carefully along the dotted surgical guide with the skin marker.',
    check: (m) => m.coverage >= 0.9,
    progress: (m) => Math.min(1, m.coverage / 0.9),
  },
  {
    id: 'anesthesia',
    title: 'Infiltrate Local Anaesthetic',
    shortTitle: 'Block',
    tool: 'syringe',
    instruction: 'Press and hold at each of the 4 blue rings until the lignocaine wheal raises.',
    check: (m) => m.injections >= ANESTHESIA_POINTS.length,
    progress: (m) => Math.min(1, m.injections / ANESTHESIA_POINTS.length),
    onComplete: { anesthetized: true },
  },
  {
    id: 'incision',
    title: 'Make Controlled Incision',
    shortTitle: 'Incise',
    tool: 'scalpel',
    instruction: 'Cut steadily along your marked line. Press gauze (7) on blood anytime for haemostasis.',
    check: (m) => m.coverage >= 0.92,
    progress: (m) => Math.min(1, m.coverage / 0.92),
    onComplete: { bleedRate: 3.0 },
  },
  {
    id: 'remove',
    title: 'Extract Epidermoid Cyst',
    shortTitle: 'Excise',
    tool: 'forceps',
    instruction: 'Grip the cyst with forceps and drag smoothly upward to lift the capsule intact. Blot bleeding with gauze (7).',
    check: (m) => m.removed,
    progress: (m) => (m.removed ? 1 : 0),
  },
  {
    id: 'suture',
    title: 'Close with Interrupted Sutures',
    shortTitle: 'Suture',
    tool: 'needleHolder',
    instruction: 'Drag across each active stitch ring (left to right) to draw the wound edges together.',
    check: (m) => m.stitched >= SUTURE_POINTS.length,
    progress: (m) => Math.min(1, m.stitched / SUTURE_POINTS.length),
    onComplete: { bleedRate: 0 },
  },
  {
    id: 'bandage',
    title: 'Apply Sterile Dressing',
    shortTitle: 'Dress',
    tool: 'gauze',
    instruction: 'Place sterile gauze directly over the closed incision to complete the dressing.',
    check: (m) => m.bandaged,
    progress: (m) => (m.bandaged ? 1 : 0),
  },
];

export const distSite = (a: SitePoint, b: SitePoint) => Math.hypot(a.x - b.x, a.y - b.y);

export function distToGuide(p: SitePoint) {
  const { a, b } = GUIDE;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return distSite(p, { x: a.x + dx * t, y: a.y + dy * t });
}

export const siteToWorld = (p: SitePoint, lift = 0) =>
  new THREE.Vector3(SITE.center.x + p.x, SITE.center.y + lift, SITE.center.z - p.y);

export const toPx = (p: SitePoint): [number, number] => [
  (p.x / SITE.width + 0.5) * CANVAS_W,
  (0.5 - p.y / SITE.height) * CANVAS_H,
];

export const metersToPx = (m: number) => (m / SITE.width) * CANVAS_W;

export interface SkinState {
  scrubDabs: SitePoint[];
  scrubCells: Set<number>;
  markStrokes: SitePoint[][];
  injected: Set<number>;
  injectingIndex: number | null;
  injectingProgress: number; // 0..1 while holding syringe
  cutStrokes: SitePoint[][];
  bloodPools: Array<{ p: SitePoint; r: number; alpha: number }>;
  opened: boolean;
  cystExtracted: boolean;
  stitches: number;
  activeSutureDrag: { index: number; from: SitePoint; to: SitePoint } | null;
  bandaged: boolean;
}

export const createInitialSkinState = (): SkinState => ({
  scrubDabs: [],
  scrubCells: new Set(),
  markStrokes: [],
  injected: new Set(),
  injectingIndex: null,
  injectingProgress: 0,
  cutStrokes: [],
  bloodPools: [],
  opened: false,
  cystExtracted: false,
  stitches: 0,
  activeSutureDrag: null,
  bandaged: false,
});

function strokePath(ctx: CanvasRenderingContext2D, pts: SitePoint[]) {
  if (!pts.length) return;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = toPx(p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

export function drawSurgicalSkin(
  ctx: CanvasRenderingContext2D,
  s: SkinState,
  step: SurgeryStepId | undefined
) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  // Warm realistic skin tone gradient with subtle micro-texture variation
  const base = ctx.createRadialGradient(
    CANVAS_W / 2,
    CANVAS_H / 2,
    45,
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.62
  );
  base.addColorStop(0, '#eec09d');
  base.addColorStop(0.65, '#dfa885');
  base.addColorStop(1, '#c38b6b');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle pore shading near centre
  ctx.fillStyle = 'rgba(130, 74, 48, 0.045)';
  for (let i = 0; i < 42; i++) {
    const px = ((i * 197) % (CANVAS_W - 80)) + 40;
    const py = ((i * 113) % (CANVAS_H - 60)) + 30;
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subcutaneous epidermoid cyst prominence before incision
  if (!s.opened) {
    const [cx, cy] = toPx({ x: 0, y: 0 });
    const g = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, metersToPx(0.032));
    g.addColorStop(0, 'rgba(255, 238, 206, 0.88)');
    g.addColorStop(0.55, 'rgba(226, 174, 134, 0.52)');
    g.addColorStop(1, 'rgba(200, 140, 110, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, metersToPx(0.032), 0, Math.PI * 2);
    ctx.fill();
    // Tiny central punctum typical of an epidermoid cyst
    ctx.fillStyle = 'rgba(110, 68, 48, 0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Povidone-iodine amber antiseptic coat
  ctx.fillStyle = 'rgba(154, 68, 16, 0.27)';
  for (const d of s.scrubDabs) {
    const [x, y] = toPx(d);
    ctx.beginPath();
    ctx.arc(x, y, metersToPx(SCRUB_DAB_RADIUS), 0, Math.PI * 2);
    ctx.fill();
  }
  if (step === 'scrub') {
    ctx.strokeStyle = 'rgba(32, 98, 178, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([14, 10]);
    const [x0, y0] = toPx({ x: SCRUB_AREA.minX, y: SCRUB_AREA.maxY });
    const [x1, y1] = toPx({ x: SCRUB_AREA.maxX, y: SCRUB_AREA.minY });
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([]);
  }

  // Marking guide
  if (step === 'mark') {
    ctx.strokeStyle = 'rgba(72, 42, 132, 0.58)';
    ctx.lineWidth = 5;
    ctx.setLineDash([3, 15]);
    strokePath(ctx, [GUIDE.a, GUIDE.b]);
    ctx.setLineDash([]);
  }

  // Gentian violet skin marker line
  ctx.strokeStyle = '#5a2a96';
  ctx.lineWidth = 5;
  s.markStrokes.forEach((st) => strokePath(ctx, st));

  // Local anaesthetic wheals + live hold-to-infiltrate progress rings
  ANESTHESIA_POINTS.forEach((p, i) => {
    const [x, y] = toPx(p);
    if (s.injected.has(i)) {
      const wg = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, metersToPx(0.011));
      wg.addColorStop(0, 'rgba(255, 246, 236, 0.92)');
      wg.addColorStop(1, 'rgba(242, 214, 194, 0.45)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(x, y, metersToPx(0.011), 0, Math.PI * 2);
      ctx.fill();
    } else if (step === 'anesthesia') {
      const activeHold = s.injectingIndex === i && s.injectingProgress > 0;
      if (activeHold) {
        const whealR = metersToPx(0.004 + 0.007 * s.injectingProgress);
        ctx.fillStyle = 'rgba(255, 244, 232, 0.72)';
        ctx.beginPath();
        ctx.arc(x, y, whealR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(
          x,
          y,
          metersToPx(0.013),
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * Math.min(1, s.injectingProgress)
        );
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(28, 114, 212, 0.92)';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(x, y, metersToPx(0.011), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  });

  // Pooled blood on surgical surface (blottable with sterile gauze!)
  for (const pool of s.bloodPools) {
    if (pool.alpha <= 0.02) continue;
    const [bx, by] = toPx(pool.p);
    const rPx = metersToPx(pool.r);
    const bg = ctx.createRadialGradient(bx, by, rPx * 0.15, bx, by, rPx);
    bg.addColorStop(0, `rgba(128, 10, 18, ${Math.min(0.88, pool.alpha)})`);
    bg.addColorStop(0.7, `rgba(164, 18, 24, ${Math.min(0.6, pool.alpha * 0.75)})`);
    bg.addColorStop(1, 'rgba(164, 18, 24, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, rPx, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wound incision state
  const closed = s.stitches >= SUTURE_POINTS.length;
  if (s.opened && !closed) {
    // Subcutaneous edges + dark wound cavity
    ctx.strokeStyle = '#5c0910';
    ctx.lineWidth = 24;
    strokePath(ctx, [GUIDE.a, GUIDE.b]);
    ctx.strokeStyle = s.cystExtracted ? '#8e1420' : '#a81924';
    ctx.lineWidth = 12;
    strokePath(ctx, [GUIDE.a, GUIDE.b]);
  } else if (closed) {
    ctx.strokeStyle = '#7e2428';
    ctx.lineWidth = 3.5;
    strokePath(ctx, [GUIDE.a, GUIDE.b]);
  }
  if (!s.opened) {
    ctx.strokeStyle = '#9e1620';
    ctx.lineWidth = 4.5;
    s.cutStrokes.forEach((st) => strokePath(ctx, st));
  }

  // Interrupted nylon sutures + live drag-across feedback
  const [ax, ay] = toPx(GUIDE.a);
  const [bx, by] = toPx(GUIDE.b);
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  SUTURE_POINTS.forEach((p, i) => {
    const [x, y] = toPx(p);
    if (i < s.stitches) {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x - nx * 20, y - ny * 20);
      ctx.lineTo(x + nx * 20, y + ny * 20);
      ctx.stroke();
      // Tiny surgical knot offset to one side
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(x + nx * 13, y + ny * 13, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (step === 'suture') {
      const isCurrent = i === s.stitches;
      ctx.strokeStyle = isCurrent ? 'rgba(37, 138, 255, 1)' : 'rgba(37, 110, 200, 0.45)';
      ctx.lineWidth = isCurrent ? 4.5 : 3;
      ctx.beginPath();
      ctx.arc(x, y, metersToPx(0.0095), 0, Math.PI * 2);
      ctx.stroke();
      if (isCurrent) {
        // Show cross-incision drag arrows perpendicular to wound
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x - nx * 24, y - ny * 24);
        ctx.lineTo(x + nx * 24, y + ny * 24);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  });

  if (s.activeSutureDrag) {
    const [fx, fy] = toPx(s.activeSutureDrag.from);
    const [tx, ty] = toPx(s.activeSutureDrag.to);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }

  // Sterile adhesive gauze dressing
  if (s.bandaged) {
    const [cx, cy] = toPx({ x: 0, y: 0 });
    const w = metersToPx(0.22);
    const h = metersToPx(0.11);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(by - ay, bx - ax));
    // Soft adhesive border
    ctx.fillStyle = 'rgba(248, 248, 243, 0.94)';
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 14;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowBlur = 0;
    // Absorbent central pad
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-w * 0.36, -h * 0.36, w * 0.72, h * 0.72);
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 1;
    for (let gx = -w * 0.36; gx < w * 0.36; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, -h * 0.36);
      ctx.lineTo(gx, h * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  }
}
