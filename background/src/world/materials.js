// Shared, cached materials. Small procedural canvas textures (≤256 px) keep
// download size at zero and GPU memory low.
import * as THREE from 'three';

function canvasTexture(size, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

function noise(ctx, size, base, spread, count, alpha = 0.18, seed = 7) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const v = Math.floor((rand() - 0.5) * spread);
    ctx.fillStyle = `rgba(${128 + v},${128 + v},${128 + v},${alpha})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
}

export function createMaterials() {
  const cache = new Map();
  const std = (key, params) => {
    if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial(params));
    return cache.get(key);
  };

  // 60 cm carpet tiles with a quarter-turn pile look.
  const carpetTex = (base, line) => canvasTexture(256, (ctx, n) => {
    noise(ctx, n, base, 90, 9000, 0.22);
    ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.strokeRect(1, 1, n - 2, n - 2);
    ctx.globalAlpha = 0.06; ctx.fillStyle = '#000';
    for (let y = 0; y < n; y += 4) ctx.fillRect(0, y, n / 2, 1);
    for (let x = n / 2; x < n; x += 4) ctx.fillRect(x, n / 2, 1, n / 2);
  });

  const m = {
    carpet: std('carpet', { map: carpetTex('#8c9093', 'rgba(60,64,68,0.35)'), roughness: 0.98 }),
    carpetDark: std('carpetDark', { map: carpetTex('#6f7477', 'rgba(40,44,48,0.35)'), roughness: 0.98 }),
    stone: std('stone', { map: canvasTexture(256, (ctx, n) => {
      noise(ctx, n, '#dcd8cf', 40, 5000, 0.12, 3);
      ctx.strokeStyle = 'rgba(150,145,135,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, n, n);
    }), roughness: 0.55 }),
    timber: std('timber', { map: canvasTexture(256, (ctx, n) => {
      ctx.fillStyle = '#c9a77c'; ctx.fillRect(0, 0, n, n);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#c29f73' : '#cfae84'; ctx.fillRect(0, i * n / 8, n, n / 8 - 1);
        ctx.fillStyle = 'rgba(90,60,30,0.08)';
        for (let k = 0; k < 30; k++) ctx.fillRect(Math.random() * n, i * n / 8 + Math.random() * n / 8, 40 + Math.random() * 60, 1);
      }
    }), roughness: 0.6 }),
    ceiling: std('ceiling', { map: canvasTexture(128, (ctx, n) => {
      noise(ctx, n, '#f1f1ee', 20, 1500, 0.1, 11);
      ctx.strokeStyle = '#c9cac6'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, n, n);
    }), roughness: 1, side: THREE.FrontSide }),
    wall: std('wall', { color: '#eceae4', roughness: 0.92 }),
    wallAccent: std('wallAccent', { color: '#3e5a57', roughness: 0.85 }),
    skirting: std('skirting', { color: '#7c7f80', roughness: 0.7 }),
    frame: std('frame', { color: '#4b5157', roughness: 0.45, metalness: 0.6 }),
    frameLight: std('frameLight', { color: '#b9bec2', roughness: 0.4, metalness: 0.7 }),
    wood: std('wood', { color: '#cfae86', roughness: 0.55 }),
    woodDark: std('woodDark', { color: '#8a6748', roughness: 0.6 }),
    white: std('white', { color: '#f4f3ef', roughness: 0.6 }),
    greyLight: std('greyLight', { color: '#c9cccd', roughness: 0.7 }),
    grey: std('grey', { color: '#8f9496', roughness: 0.7 }),
    charcoal: std('charcoal', { color: '#2f3336', roughness: 0.6 }),
    black: std('black', { color: '#16181a', roughness: 0.4, metalness: 0.2 }),
    fabric: std('fabric', { color: '#58707a', roughness: 0.95 }),
    fabricWarm: std('fabricWarm', { color: '#b98d5c', roughness: 0.95 }),
    leaf: std('leaf', { color: '#4f7c48', roughness: 0.8 }),
    leafLight: std('leafLight', { color: '#6a9a5a', roughness: 0.8 }),
    pot: std('pot', { color: '#e3ddd2', roughness: 0.7 }),
    paper: std('paper', { color: '#fbfaf6', roughness: 0.9 }),
    screenOff: std('screenOff', { color: '#14181c', roughness: 0.25, metalness: 0.3 }),
    lightPanel: new THREE.MeshBasicMaterial({ color: '#fffdf4' }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#dfeeed', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0,
      depthWrite: false, side: THREE.DoubleSide,
    }),
    frosted: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, roughness: 0.9, depthWrite: false, side: THREE.DoubleSide }),
    windowGlass: new THREE.MeshBasicMaterial({ color: '#cfe3ee', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
  };
  m.tex = canvasTexture;
  m.solid = (color, roughness = 0.7, metalness = 0) => std(`c:${color}:${roughness}:${metalness}`, { color, roughness, metalness });
  m.dispose = () => {
    for (const mat of [...cache.values(), m.lightPanel, m.glass, m.frosted, m.windowGlass]) { mat.map?.dispose(); mat.dispose(); }
  };
  return m;
}

/** Canvas texture with text, e.g. signage and name tags. */
export function textTexture(lines, { width = 512, height = 128, bg = null, fg = '#1f2a2a', font = '600 54px "Segoe UI", system-ui, sans-serif', align = 'center' } = {}) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height); }
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = align;
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((line, i) => {
    const l = typeof line === 'string' ? { text: line } : line;
    ctx.font = l.font || font;
    ctx.fillStyle = l.color || fg;
    const x = align === 'center' ? width / 2 : 24;
    ctx.fillText(l.text, x, (height / (arr.length + 1)) * (i + 1), width - 32);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
