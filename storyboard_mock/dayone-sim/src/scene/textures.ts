import * as THREE from 'three';
import type { RoleType, SlideItem } from '../types/simulation';

export function createOakFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#c8a982';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankRows = 8;
  const plankH = size / plankRows;
  const tones = ['#cfb28b', '#c6a57c', '#d5b995', '#be9b72', '#ccb088'];

  for (let row = 0; row < plankRows; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 140 + ((row * 53) % 90);
    for (let seg = -1; seg <= 2; seg++) {
      const x = seg * 256 + offset - 256;
      const w = 256;
      const tone = tones[(row * 3 + seg + 5) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, w, plankH);

      // Subtle wood grain streaks
      ctx.strokeStyle = 'rgba(110, 78, 42, 0.14)';
      ctx.lineWidth = 1;
      bCtx.strokeStyle = 'rgba(155, 155, 155, 0.35)';
      for (let g = 0; g < 10; g++) {
        const gy = y + 5 + (g / 10) * (plankH - 10);
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + w * 0.33, gy + Math.sin(g + row) * 2, x + w * 0.66, gy - Math.cos(g) * 2, x + w, gy);
        ctx.stroke();

        bCtx.beginPath();
        bCtx.moveTo(x, gy);
        bCtx.lineTo(x + w, gy);
        bCtx.stroke();
      }

      // Plank seams
      ctx.strokeStyle = 'rgba(72, 50, 28, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, plankH - 1);

      bCtx.strokeStyle = '#303030';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x + 0.5, y + 0.5, w - 1, plankH - 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(7, 7);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(7, 7);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createCarpetTexture(maxAnisotropy: number, baseHex = '#6c7785'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const shade = ((x * 13 + y * 29) % 19) - 9;
      ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(x, y, 3, 3);
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 35, 0.55)');
  grad.addColorStop(0.55, 'rgba(15, 23, 35, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 35, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWallArtTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, 512, 384);

  if (variant === 0) {
    // Bauhaus geometric architecture print
    ctx.fillStyle = '#1f3a52';
    ctx.fillRect(42, 48, 210, 288);
    ctx.fillStyle = '#d88c51';
    ctx.beginPath();
    ctx.arc(325, 192, 108, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#24292e';
    ctx.fillRect(210, 175, 180, 16);
  } else if (variant === 1) {
    // Soft sage botanical waves
    ctx.fillStyle = '#e7ece8';
    ctx.fillRect(28, 28, 456, 328);
    ctx.fillStyle = '#3d6357';
    ctx.beginPath();
    ctx.arc(170, 290, 130, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#c49a6c';
    ctx.beginPath();
    ctx.arc(350, 145, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d2b28';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, 416, 288);
  } else {
    // Horizon minimal stripes
    ctx.fillStyle = '#222b38';
    ctx.fillRect(36, 40, 440, 170);
    ctx.fillStyle = '#e3b37a';
    ctx.beginPath();
    ctx.arc(256, 210, 64, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#c9d2db';
    ctx.fillRect(36, 210, 440, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWallSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1c2430';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d4a359';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAREERSIM', 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PcScreenRenderState {
  pcId: 'desk' | 'colleague';
  role: RoleType;
  poweredOn: boolean;
  unlocked: boolean;
  activeAppTitle: string | null;
  notesPreview: string;
  crmCount: number;
  leadsUnlocked: boolean;
}

export function createDynamicMonitorCanvas(maxAnisotropy: number): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 380;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return { canvas, texture };
}

export function drawPcMonitorScreen(
  canvas: HTMLCanvasElement,
  state: PcScreenRenderState
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. POWERED OFF / STANDBY (Default state when user starts in workspace!)
  if (!state.poweredOn) {
    const offGrad = ctx.createLinearGradient(0, 0, 640, 380);
    offGrad.addColorStop(0, '#090c12');
    offGrad.addColorStop(1, '#111622');
    ctx.fillStyle = offGrad;
    ctx.fillRect(0, 0, 640, 380);

    // Subtle matte glass sheen
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(360, 0);
    ctx.lineTo(140, 380);
    ctx.lineTo(0, 380);
    ctx.closePath();
    ctx.fill();

    // Subtle standby power indicator dot
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(614, 360, 4.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Shared Windows 11 dark-blue radial wallpaper
  const grad = ctx.createRadialGradient(380, 170, 20, 340, 190, 380);
  grad.addColorStop(0, '#1d5bd6');
  grad.addColorStop(0.5, '#0c2357');
  grad.addColorStop(1, '#040a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 380);

  // 2. LOCK SCREEN (Powered on, waiting for password)
  if (!state.unlocked) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(320, 130, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.pcId === 'desk' ? 'Intern PC' : 'Alex PC', 320, 196);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(210, 218, 220, 34);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(210, 218, 220, 34);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 13px sans-serif';
    ctx.fillText('Enter Password...', 320, 240);
    ctx.textAlign = 'left';
    return;
  }

  // 3. UNLOCKED WINDOWS 11 DESKTOP + EXACT CURRENT WINDOW MIRROR
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = col === 0 ? '#38bdf8' : '#fbbf24';
      ctx.fillRect(20 + col * 46, 20 + row * 54, 22, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(16 + col * 46, 46 + row * 54, 30, 5);
    }
  }

  if (state.activeAppTitle) {
    ctx.fillStyle = '#14171f';
    ctx.fillRect(132, 34, 472, 282);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(132, 34, 472, 282);

    ctx.fillStyle = '#1e222d';
    ctx.fillRect(132, 34, 472, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(state.activeAppTitle.slice(0, 38), 148, 55);

    const lower = state.activeAppTitle.toLowerCase();
    if (lower.includes('notepad')) {
      const lines = (state.notesPreview.trim() || 'Write notes here...').split('\n').slice(0, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '400 13px monospace';
      lines.forEach((line, idx) => {
        ctx.fillText(line.slice(0, 48), 150, 92 + idx * 24);
      });
    } else if (lower.includes('command')) {
      ctx.fillStyle = '#090b10';
      ctx.fillRect(134, 66, 468, 248);
      ctx.fillStyle = '#34d399';
      ctx.font = '500 13px monospace';
      ctx.fillText('Microsoft Windows [Version 11.0]', 148, 92);
      ctx.fillText(
        state.pcId === 'desk' ? 'C:\\Users\\Intern> _' : 'C:\\Users\\Alex> _',
        148,
        122
      );
    } else if (lower.includes('crm')) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(`CRM Pipeline · ${state.crmCount} saved clients`, 150, 96);
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(150, 114 + i * 42, 430, 30);
      }
    } else if (lower.includes('directory')) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(
        state.leadsUnlocked ? 'Lead Directory — Unlocked' : 'Lead Directory — Call 555-0100',
        150,
        96
      );
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(150, 114 + i * 42, 430, 28);
      }
    } else {
      // File Explorer / Edge / Specs / Calendar / Tasks preview
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(144, 78, 108, 224);
      ctx.fillStyle = '#334155';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(268, 86 + i * 38, 310 - (i % 2) * 55, 16);
      }
    }
  }

  // Centered Windows 11 dark taskbar
  ctx.fillStyle = 'rgba(10, 14, 24, 0.95)';
  ctx.fillRect(0, 344, 640, 36);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(256, 353, 16, 16);
  ctx.fillStyle = '#27272a';
  ctx.fillRect(280, 353, 84, 16);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(374, 353, 14, 16);
}

export function drawSlideToCanvas(
  canvas: HTMLCanvasElement,
  slides: SlideItem[],
  activeIndex: number,
  role: RoleType,
  laptopConnected = true
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  if (!laptopConnected) {
    ctx.fillStyle = '#0c111a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HDMI 1  ·  NO SIGNAL', w / 2, h / 2 - 48);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Connect Your Laptop to Present', w / 2, h / 2 + 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Pick up your laptop from your desk and bring it here', w / 2, h / 2 + 64);
    ctx.textAlign = 'left';
    return;
  }

  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, slides.length - 1)));
  const slide = slides[safeIndex] || {
    id: 'empty',
    title: 'CareerSim Presentation',
    bullets: ['Write your notes in notes.txt on your laptop.'],
  };

  // Crisp architectural slide canvas
  ctx.fillStyle = '#f5f4f0';
  ctx.fillRect(0, 0, w, h);

  // Top dark header bar
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, w, 78);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CAREERSIM  ·  HDMI CONNECTED', 44, 48);

  ctx.fillStyle = '#d6d3d1';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${role === 'sales' ? 'Sales Review' : 'Product Pitch'}  ·  ${safeIndex + 1} / ${Math.max(1, slides.length)}`,
    w - 44,
    47
  );
  ctx.textAlign = 'left';

  // Slide Title
  ctx.fillStyle = '#09090b';
  ctx.font = '700 46px "Plus Jakarta Sans", sans-serif';
  wrapCanvasText(ctx, slide.title || 'Untitled Slide', 52, 152, w - 104, 54, 2);

  // Subtle hairline divider
  ctx.fillStyle = '#a8a29e';
  ctx.fillRect(52, 222, w - 104, 2);

  // Bullets
  let cursorY = 278;
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  const bullets = slide.bullets.filter((b) => b.trim().length > 0);
  const displayBullets = bullets.length > 0 ? bullets : ['Add talking points in CareerOS'];

  for (let i = 0; i < Math.min(5, displayBullets.length); i++) {
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(64, cursorY - 10, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18181b';
    cursorY = wrapCanvasText(ctx, displayBullets[i], 86, cursorY, w - 140, 40, 2);
    cursorY += 24;
    if (cursorY > h - 60) break;
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let linesDrawn = 0;
  let currY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, currY);
      linesDrawn++;
      if (linesDrawn >= maxLines) return currY + lineHeight;
      line = words[n];
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line && linesDrawn < maxLines) {
    ctx.fillText(line, x, currY);
    currY += lineHeight;
  }
  return currY;
}
