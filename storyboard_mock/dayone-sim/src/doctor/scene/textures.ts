import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/** Small procedural textures for the room shell, so no image files are needed. */
function make(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

/** Seamless vinyl sheet floor with welded seams every 2 m (one tile = 2 m). */
export const floorTexture = (sizeX: number, sizeZ: number) =>
  make(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#b7c4c0';
      ctx.fillRect(0, 0, 512, 512);
      speckle(ctx, 512, 512, 5000, 0.08);
      ctx.strokeStyle = 'rgba(70, 90, 86, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 510, 510);
    },
    [sizeX / 2, sizeZ / 2],
  );

/** Wall: light panel with a darker protective band at trolley height (one tile = 1.2 m wide, full height). */
export const wallTexture = (width: number) =>
  make(
    256,
    640,
    (ctx) => {
      ctx.fillStyle = '#d6e4e1';
      ctx.fillRect(0, 0, 256, 640);
      speckle(ctx, 256, 640, 1500, 0.04);
      // bump rail band (0.8–1.0 m) and skirting (0–0.12 m); canvas y=640 is the floor
      const yOf = (m: number) => 640 - (m / 3.05) * 640;
      ctx.fillStyle = '#7fa3a0';
      ctx.fillRect(0, yOf(1.0), 256, yOf(0.8) - yOf(1.0));
      ctx.fillStyle = '#6a8582';
      ctx.fillRect(0, yOf(0.12), 256, 640 - yOf(0.12));
      ctx.strokeStyle = 'rgba(60, 80, 78, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.lineTo(1, 640);
      ctx.stroke();
    },
    [width / 1.2, 1],
  );

/** Ceiling tiles, 0.6 m grid (one tile = 1.2 m). */
export const ceilingTexture = (sizeX: number, sizeZ: number) =>
  make(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#eef2f1';
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 256, 1200, 0.05);
      ctx.strokeStyle = 'rgba(120, 130, 128, 0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 128, 128);
      ctx.strokeRect(128, 0, 128, 128);
      ctx.strokeRect(0, 128, 128, 128);
      ctx.strokeRect(128, 128, 128, 128);
    },
    [sizeX / 1.2, sizeZ / 1.2],
  );
