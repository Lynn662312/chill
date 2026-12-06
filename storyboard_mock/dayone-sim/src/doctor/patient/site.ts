import { Vector3 } from 'three';

/** Shared world dimensions (meters). The patient lies along X, head at +X. */
export const TABLE_TOP = 0.9;
export const BODY_HEIGHT = 0.2;

/** A 2D point on the surgical site, in meters from its centre. x = toward the head, y = toward the far side. */
export interface P {
  x: number;
  y: number;
}

/** The exposed skin patch (surgical site) on the abdomen. */
export const SITE = {
  width: 0.4,
  height: 0.26,
  center: new Vector3(0, TABLE_TOP + BODY_HEIGHT + 0.002, 0),
};

/** Canvas resolution of the skin texture (keeps the patch aspect ratio). */
export const CANVAS_W = 1024;
export const CANVAS_H = Math.round((CANVAS_W * SITE.height) / SITE.width);

/** The planned incision: a straight line across the cyst. */
export const GUIDE = { a: { x: -0.08, y: -0.02 }, b: { x: 0.08, y: 0.02 } };

const lerpGuide = (t: number): P => ({
  x: GUIDE.a.x + (GUIDE.b.x - GUIDE.a.x) * t,
  y: GUIDE.a.y + (GUIDE.b.y - GUIDE.a.y) * t,
});

/** Points along the guide the player must pass near (drag steps). */
export const GUIDE_SAMPLES: P[] = Array.from({ length: 25 }, (_, i) => lerpGuide(i / 24));

export const SUTURE_POINTS: P[] = [0.12, 0.31, 0.5, 0.69, 0.88].map(lerpGuide);

export const ANESTHESIA_POINTS: P[] = [
  { x: -0.105, y: -0.026 },
  { x: 0.105, y: 0.026 },
  { x: -0.012, y: 0.045 },
  { x: 0.012, y: -0.045 },
];

/** Area that must be disinfected. */
export const SCRUB_AREA = { minX: -0.13, maxX: 0.13, minY: -0.08, maxY: 0.08, cell: 0.02 };

export const CYST_RADIUS = 0.018;

export const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function distToGuide(p: P) {
  const { a, b } = GUIDE;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return dist(p, { x: a.x + dx * t, y: a.y + dy * t });
}

/** Site point -> world position (the patch faces up; site +y is world -z). */
export const siteToWorld = (p: P, lift = 0) =>
  new Vector3(SITE.center.x + p.x, SITE.center.y + lift, SITE.center.z - p.y);

/** Site point -> skin canvas pixel. */
export const toPx = (p: P): [number, number] => [
  (p.x / SITE.width + 0.5) * CANVAS_W,
  (0.5 - p.y / SITE.height) * CANVAS_H,
];

export const metersToPx = (m: number) => (m / SITE.width) * CANVAS_W;
