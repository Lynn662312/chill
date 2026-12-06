import {
  ANESTHESIA_POINTS,
  CANVAS_H,
  CANVAS_W,
  GUIDE,
  SCRUB_AREA,
  SUTURE_POINTS,
  metersToPx,
  toPx,
  type P,
} from './site';
import type { Step } from '../procedure/steps';

/** Everything drawn on the skin texture. Mutated by the interaction handlers, then redrawn. */
export interface SkinState {
  scrubDabs: P[];
  scrubCells: Set<number>;
  markStrokes: P[][];
  injected: Set<number>;
  cutStrokes: P[][];
  opened: boolean; // incision complete
  stitches: number;
  bandaged: boolean;
}

export const newSkin = (): SkinState => ({
  scrubDabs: [],
  scrubCells: new Set(),
  markStrokes: [],
  injected: new Set(),
  cutStrokes: [],
  opened: false,
  stitches: 0,
  bandaged: false,
});

export const SCRUB_COLS = Math.round((SCRUB_AREA.maxX - SCRUB_AREA.minX) / SCRUB_AREA.cell);
export const SCRUB_ROWS = Math.round((SCRUB_AREA.maxY - SCRUB_AREA.minY) / SCRUB_AREA.cell);
export const SCRUB_DAB_RADIUS = 0.025;

function strokePath(ctx: CanvasRenderingContext2D, pts: P[]) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = toPx(p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function guideLine(ctx: CanvasRenderingContext2D) {
  strokePath(ctx, [GUIDE.a, GUIDE.b]);
}

function ring(ctx: CanvasRenderingContext2D, p: P, rMeters: number) {
  const [x, y] = toPx(p);
  ctx.beginPath();
  ctx.arc(x, y, metersToPx(rMeters), 0, Math.PI * 2);
  ctx.stroke();
}

export function drawSkin(ctx: CanvasRenderingContext2D, s: SkinState, step: Step['id'] | undefined) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  // Base skin with soft shading toward the drape edges.
  const base = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, 50, CANVAS_W / 2, CANVAS_H / 2, CANVAS_W * 0.62);
  base.addColorStop(0, '#efc2a0');
  base.addColorStop(1, '#c99272');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // The cyst: a raised, slightly yellow bump (before it is removed).
  if (!s.opened) {
    const [cx, cy] = toPx({ x: 0, y: 0 });
    const g = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, metersToPx(0.03));
    g.addColorStop(0, 'rgba(255,236,200,0.85)');
    g.addColorStop(0.6, 'rgba(225,170,130,0.5)');
    g.addColorStop(1, 'rgba(200,140,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, metersToPx(0.03), 0, Math.PI * 2);
    ctx.fill();
  }

  // Iodine.
  ctx.fillStyle = 'rgba(150, 66, 14, 0.28)';
  for (const d of s.scrubDabs) {
    const [x, y] = toPx(d);
    ctx.beginPath();
    ctx.arc(x, y, metersToPx(SCRUB_DAB_RADIUS), 0, Math.PI * 2);
    ctx.fill();
  }
  if (step === 'scrub') {
    ctx.strokeStyle = 'rgba(40, 90, 160, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    const [x0, y0] = toPx({ x: SCRUB_AREA.minX, y: SCRUB_AREA.maxY });
    const [x1, y1] = toPx({ x: SCRUB_AREA.maxX, y: SCRUB_AREA.minY });
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([]);
  }

  // Guide dots (only while marking).
  if (step === 'mark') {
    ctx.strokeStyle = 'rgba(70, 40, 120, 0.55)';
    ctx.lineWidth = 5;
    ctx.setLineDash([2, 16]);
    guideLine(ctx);
    ctx.setLineDash([]);
  }

  // Marker strokes.
  ctx.strokeStyle = '#5b2d91';
  ctx.lineWidth = 5;
  s.markStrokes.forEach((st) => strokePath(ctx, st));

  // Anesthetic wheals + targets.
  ANESTHESIA_POINTS.forEach((p, i) => {
    if (s.injected.has(i)) {
      const [x, y] = toPx(p);
      ctx.fillStyle = 'rgba(255, 240, 230, 0.75)';
      ctx.beginPath();
      ctx.arc(x, y, metersToPx(0.009), 0, Math.PI * 2);
      ctx.fill();
    } else if (step === 'anesthesia') {
      ctx.strokeStyle = 'rgba(30, 110, 200, 0.9)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ring(ctx, p, 0.01);
      ctx.setLineDash([]);
    }
  });

  // Cuts in progress / the open wound / the closed wound.
  const closed = s.stitches >= SUTURE_POINTS.length;
  if (s.opened && !closed) {
    ctx.strokeStyle = '#6e0c12';
    ctx.lineWidth = 22;
    guideLine(ctx);
    ctx.strokeStyle = '#a3151f';
    ctx.lineWidth = 10;
    guideLine(ctx);
  } else if (closed) {
    ctx.strokeStyle = '#8a2a2a';
    ctx.lineWidth = 3;
    guideLine(ctx);
  }
  if (!s.opened) {
    ctx.strokeStyle = '#9e1620';
    ctx.lineWidth = 4;
    s.cutStrokes.forEach((st) => strokePath(ctx, st));
  }

  // Stitch targets and stitches.
  const [ax, ay] = toPx(GUIDE.a);
  const [bx, by] = toPx(GUIDE.b);
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  SUTURE_POINTS.forEach((p, i) => {
    const [x, y] = toPx(p);
    if (i < s.stitches) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - nx * 18, y - ny * 18);
      ctx.lineTo(x + nx * 18, y + ny * 18);
      ctx.stroke();
    } else if (step === 'suture') {
      ctx.strokeStyle = i === s.stitches ? 'rgba(40, 140, 255, 1)' : 'rgba(40, 110, 200, 0.55)';
      ctx.lineWidth = i === s.stitches ? 4 : 3;
      ring(ctx, p, 0.009);
    }
  });

  // Dressing.
  if (s.bandaged) {
    const [cx, cy] = toPx({ x: 0, y: 0 });
    const w = metersToPx(0.21);
    const h = metersToPx(0.1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(by - ay, bx - ax));
    ctx.fillStyle = '#f8f8f3';
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 12;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 1;
    for (let gx = -w / 2; gx < w / 2; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, -h / 2);
      ctx.lineTo(gx, h / 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
