// Builds the office shell from layout data: floor finishes, exterior walls with
// windows and entrance, glass partitions with doors, a feature wall, the ceiling
// with light panels, and a distant Kuala Lumpur-style skyline outside.
import * as THREE from 'three';
import { textTexture } from './materials.js';
import { mergeStaticMeshes } from './merge.js';

const SILL = 0.45;      // window sill height
const WINDOW_HEAD = 2.75;
const DOOR_HEAD = 2.25;

export function buildArchitecture({ layout, materials: M, collision }) {
  const group = new THREE.Group();
  group.name = 'architecture';
  const ceiling = new THREE.Group();
  ceiling.name = 'ceiling';
  const cameraBlockers = [];   // meshes the camera ray tests against
  const cutawayWalls = [];     // { group, stub } — opaque walls that can drop to a stub
  let currentParent = group;
  const { room } = layout;
  const H = room.height;
  const T = room.wallThickness;
  const geoCache = new Map();
  const unitBox = () => geoCache.get('box') || geoCache.set('box', new THREE.BoxGeometry(1, 1, 1)).get('box');

  function box(w, h, d, mat, x, y, z, parent = currentParent, { cast = false, receive = true } = {}) {
    const mesh = new THREE.Mesh(unitBox(), mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  // ── Floors ──────────────────────────────────────────────────────────────
  layout.floorZones.forEach((zone, i) => {
    const w = zone.maxX - zone.minX, d = zone.maxZ - zone.minZ;
    const mat = M[zone.material].clone();
    const tile = zone.material === 'timber' ? 1.6 : zone.material === 'stone' ? 0.9 : 0.6;
    mat.map = M[zone.material].map.clone();
    mat.map.repeat.set(w / tile, d / tile);
    mat.map.needsUpdate = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((zone.minX + zone.maxX) / 2, i * 0.002, (zone.minZ + zone.maxZ) / 2);
    floor.receiveShadow = true;
    floor.name = 'floor:' + zone.id;
    floor.userData.walkable = true;
    group.add(floor);
  });
  // Slab edge under the walls so the cut-away looks solid from above.
  box(room.maxX - room.minX + T * 2, 0.3, room.maxZ - room.minZ + T * 2, M.greyLight, 0, -0.151, 0);

  // ── Walls ───────────────────────────────────────────────────────────────
  for (const wall of layout.walls) buildWall(wall);

  function buildWall(wall) {
    const alongX = wall.from[1] === wall.to[1];
    const fixed = alongX ? wall.from[1] : wall.from[0];
    const a = Math.min(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const b = Math.max(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const height = wall.height ?? H;
    const openings = [...(wall.openings || [])].sort((p, q) => p.from - q.from);
    const thickness = wall.kind === 'glass' ? 0.08 : wall.kind === 'feature' ? 0.25 : T;
    const wallGroup = new THREE.Group();
    wallGroup.name = 'wall:' + wall.id;
    group.add(wallGroup);
    currentParent = wallGroup;

    // place(start, end, y0, y1, material) — piece along the wall axis
    const piece = (s, e, y0, y1, mat, opts) => {
      const len = e - s, mid = (s + e) / 2;
      if (len <= 0.001 || y1 - y0 <= 0.001) return null;
      const m = alongX
        ? box(len, y1 - y0, thickness, mat, mid, (y0 + y1) / 2, fixed, wallGroup, opts)
        : box(thickness, y1 - y0, len, mat, fixed, (y0 + y1) / 2, mid, wallGroup, opts);
      if (wall.kind !== 'glass' && mat !== M.windowGlass) { m.userData.wallGroup = wallGroup; cameraBlockers.push(m); }
      return m;
    };
    const collide = (s, e) => {
      const pad = thickness / 2 + 0.02;
      if (alongX) collision.addBox(s, e, fixed - pad, fixed + pad, 'wall:' + wall.id);
      else collision.addBox(fixed - pad, fixed + pad, s, e, 'wall:' + wall.id);
    };
    const post = (at, y0, y1, mat, size = 0.06) => alongX
      ? box(size, y1 - y0, thickness + 0.04, mat, at, (y0 + y1) / 2, fixed)
      : box(thickness + 0.04, y1 - y0, size, mat, fixed, (y0 + y1) / 2, at);

    // Walkable gaps split the collision into runs.
    let runStart = a;
    for (const o of openings) {
      if (o.type === 'door' || o.type === 'entrance') { collide(runStart, o.from); runStart = o.to; }
    }
    collide(runStart, b);

    if (wall.kind === 'glass') {
      buildGlass(a, b, openings, piece, post, height);
      currentParent = group;
      return;
    }
    // Low stub shown in place of the wall while it is cut away for the camera.
    const stubH = 0.14;
    const stub = alongX
      ? box(b - a, stubH, thickness, wall.kind === 'feature' ? M.wallAccent : M.wall, (a + b) / 2, stubH / 2, fixed, group)
      : box(thickness, stubH, b - a, M.wall, fixed, stubH / 2, (a + b) / 2, group);
    stub.visible = false;
    cutawayWalls.push({ group: wallGroup, stub });
    wallGroup.userData.stub = stub;

    const solidMat = wall.kind === 'feature' ? M.wallAccent : M.wall;
    let cursor = a;
    for (const o of openings) {
      piece(cursor, o.from, 0, height, solidMat);
      if (o.type === 'window') {
        piece(o.from, o.to, 0, SILL, solidMat);
        piece(o.from, o.to, WINDOW_HEAD, height, solidMat);
        piece(o.from, o.to, SILL, WINDOW_HEAD, M.windowGlass, { receive: false });
        // Sill, head and mullions.
        piece(o.from, o.to, SILL - 0.03, SILL + 0.03, M.frame);
        piece(o.from, o.to, WINDOW_HEAD - 0.03, WINDOW_HEAD + 0.03, M.frame);
        const n = Math.max(1, Math.round((o.to - o.from) / 1.5));
        for (let i = 0; i <= n; i++) post(o.from + ((o.to - o.from) * i) / n, SILL, WINDOW_HEAD, M.frame, 0.05);
      } else {
        piece(o.from, o.to, DOOR_HEAD, height, solidMat);
        post(o.from, 0, DOOR_HEAD, M.frame, 0.08);
        post(o.to, 0, DOOR_HEAD, M.frame, 0.08);
        piece(o.from, o.to, DOOR_HEAD - 0.04, DOOR_HEAD + 0.02, M.frame);
        if (o.type === 'entrance') buildEntrance(o, alongX, fixed);
      }
      cursor = o.to;
    }
    piece(cursor, b, 0, height, solidMat);

    // Skirting on the interior side of exterior walls.
    if (wall.kind === 'exterior') {
      const inward = alongX ? (fixed < 0 ? 1 : -1) : (fixed < 0 ? 1 : -1);
      let s = a;
      for (const o of [...openings, { from: b, to: b }]) {
        if (o.type === 'window') continue;
        const len = o.from - s;
        if (len > 0.01) {
          if (alongX) box(len, 0.1, 0.02, M.skirting, (s + o.from) / 2, 0.05, fixed + inward * (T / 2 + 0.01));
          else box(0.02, 0.1, len, M.skirting, fixed + inward * (T / 2 + 0.01), 0.05, (s + o.from) / 2);
        }
        s = o.to;
      }
    }
    if (wall.kind === 'feature') buildFeatureSign(wall, alongX, fixed, a, b, height, thickness);
    currentParent = group;
  }

  function buildGlass(a, b, openings, piece, post, height) {
    let cursor = a;
    const segments = [];
    for (const o of openings) { segments.push([cursor, o.from]); cursor = o.to; }
    segments.push([cursor, b]);
    for (const [s, e] of segments) {
      if (e - s < 0.01) continue;
      piece(s, e, 0.05, height - 0.05, M.glass, { receive: false });
      piece(s, e, 1.0, 1.12, M.frosted, { receive: false }); // safety manifestation band
      piece(s, e, 0, 0.06, M.frameLight);
      piece(s, e, height - 0.06, height, M.frameLight);
      const n = Math.max(1, Math.round((e - s) / 1.4));
      for (let i = 0; i <= n; i++) post(s + ((e - s) * i) / n, 0, height, M.frameLight, 0.045);
    }
    for (const o of openings) {
      piece(o.from, o.to, DOOR_HEAD, height, M.glass, { receive: false });
      piece(o.from, o.to, DOOR_HEAD - 0.04, DOOR_HEAD + 0.03, M.frameLight);
    }
  }

  function buildEntrance(o, alongX, fixed) {
    // Two glass door leaves slid open, with a welcome mat.
    const width = o.to - o.from;
    const leaf = (offset) => alongX
      ? box(width / 2, DOOR_HEAD - 0.05, 0.04, M.glass, o.from + offset, DOOR_HEAD / 2, fixed - 0.12)
      : box(0.04, DOOR_HEAD - 0.05, width / 2, M.glass, fixed - 0.12, DOOR_HEAD / 2, o.from + offset);
    leaf(-width / 4 + 0.05); leaf(width + width / 4 - 0.05);
    if (alongX) box(width, 0.012, 1.4, M.charcoal, (o.from + o.to) / 2, 0.006, fixed - 0.9, group);
  }

  function buildFeatureSign(wall, alongX, fixed, a, b, height, thickness) {
    if (!alongX) return;
    const side = wall.sign === 'north' ? -1 : 1;
    const w = b - a;
    // Subtle songket-inspired geometric pattern on the accent wall.
    const pattern = M.tex(256, (ctx, n) => {
      ctx.fillStyle = '#3e5a57'; ctx.fillRect(0, 0, n, n);
      ctx.strokeStyle = 'rgba(214,180,110,0.35)'; ctx.lineWidth = 3;
      const s = n / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const cx = x * s + s / 2, cy = y * s + s / 2;
        ctx.beginPath(); ctx.moveTo(cx, cy - s / 2.4); ctx.lineTo(cx + s / 2.4, cy); ctx.lineTo(cx, cy + s / 2.4); ctx.lineTo(cx - s / 2.4, cy); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = 'rgba(214,180,110,0.35)'; ctx.fillRect(cx - 3, cy - 3, 6, 6);
      }
    }, [w / 1.2, height / 1.2]);
    const patternMat = new THREE.MeshStandardMaterial({ map: pattern, roughness: 0.9 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, height), patternMat);
    face.position.set((a + b) / 2, height / 2, fixed + side * (thickness / 2 + 0.005));
    if (side < 0) face.rotation.y = Math.PI;
    face.receiveShadow = true;
    currentParent.add(face);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.8),
      new THREE.MeshBasicMaterial({ transparent: true, map: textTexture([
        { text: layout.company.name.toUpperCase(), font: '700 92px "Segoe UI", system-ui, sans-serif', color: '#f3ead6' },
        { text: layout.company.tagline, font: '400 34px "Segoe UI", system-ui, sans-serif', color: '#d6c79f' },
      ], { width: 1024, height: 256 }) }),
    );
    sign.position.set((a + b) / 2, 2.15, fixed + side * (thickness / 2 + 0.02));
    if (side < 0) sign.rotation.y = Math.PI;
    currentParent.add(sign);
  }

  // Batch each wall (and the loose floor-level pieces) into a few draw calls.
  // Cut-away stubs and camera raycasts work on the merged meshes too.
  for (const child of [...group.children]) {
    if (child.name.startsWith('wall:')) {
      mergeStaticMeshes(child, { includeTransparent: true }); // coplanar glass: safe to batch
      child.traverse(o => { if (o.isMesh && !o.material.transparent) { o.userData.wallGroup = child; } });
    }
  }
  cameraBlockers.length = 0;
  for (const { group: g } of cutawayWalls) g.traverse(o => { if (o.isMesh && o.userData.wallGroup) cameraBlockers.push(o); });

  // ── Ceiling & light panels ──────────────────────────────────────────────
  const cw = room.maxX - room.minX, cd = room.maxZ - room.minZ;
  const ceilMat = M.ceiling.clone();
  ceilMat.map = M.ceiling.map.clone();
  ceilMat.map.repeat.set(cw / 0.6, cd / 0.6);
  ceilMat.map.needsUpdate = true;
  const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd), ceilMat);
  ceilMesh.rotation.x = Math.PI / 2; // faces down: invisible from above → natural cut-away
  ceilMesh.position.set((room.minX + room.maxX) / 2, H, (room.minZ + room.maxZ) / 2);
  ceiling.add(ceilMesh);
  const { panelSpacing: sp, panelSize: [pw, pd] } = layout.lighting;
  const panels = [];
  for (let x = room.minX + sp / 2; x < room.maxX; x += sp) {
    for (let z = room.minZ + sp / 2; z < room.maxZ; z += sp) panels.push([x, z]);
  }
  const panelGeo = new THREE.PlaneGeometry(pw, pd);
  panelGeo.rotateX(Math.PI / 2);
  const panelMesh = new THREE.InstancedMesh(panelGeo, M.lightPanel, panels.length);
  const mtx = new THREE.Matrix4();
  panels.forEach(([x, z], i) => panelMesh.setMatrixAt(i, mtx.makeTranslation(x, H - 0.01, z)));
  ceiling.add(panelMesh);
  group.add(ceiling);

  // ── Outside: sky and city skyline (Level 18 view) ───────────────────────
  const outside = buildSkyline(layout, M);
  group.add(outside);

  return { group, ceiling, cameraBlockers, cutawayWalls, dispose: () => { geoCache.forEach(g => g.dispose()); panelGeo.dispose(); } };
}

function buildSkyline(layout, M) {
  const g = new THREE.Group();
  g.name = 'outside';
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(140, 24, 12),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, map: M.tex(256, (ctx, n) => {
      const grad = ctx.createLinearGradient(0, 0, 0, n);
      grad.addColorStop(0, '#7fb0d8'); grad.addColorStop(0.45, '#cfe2ee'); grad.addColorStop(0.55, '#e8eee9'); grad.addColorStop(1, '#a9b5ad');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, n, n);
    }) }),
  );
  sky.material.map.wrapS = sky.material.map.wrapT = THREE.ClampToEdgeWrapping;
  sky.renderOrder = -1;
  g.add(sky);

  const windowsTex = M.tex(64, (ctx, n) => {
    ctx.fillStyle = '#9fb3bd'; ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#c9dbe3';
    for (let y = 4; y < n; y += 8) for (let x = 4; x < n; x += 8) ctx.fillRect(x, y, 5, 4);
  }, [3, 10]);
  const towerMat = new THREE.MeshStandardMaterial({ map: windowsTex, roughness: 0.5, metalness: 0.2 });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0);
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spots = [];
  const { minX, maxX, minZ, maxZ } = layout.room;
  for (let i = 0; i < 60; i++) {
    const side = i % 3; // north, east, west
    const dist = 22 + rand() * 50;
    const along = (rand() - 0.5) * 120;
    const [x, z] = side === 0 ? [along, minZ - dist] : side === 1 ? [maxX + dist, along * 0.7] : [minX - dist, along * 0.7];
    spots.push({ x, z, w: 5 + rand() * 9, d: 5 + rand() * 9, h: 50 + rand() * 75 });
  }
  const towers = new THREE.InstancedMesh(boxGeo, towerMat, spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach((s, i) => {
    m4.compose(new THREE.Vector3(s.x, -60, s.z), new THREE.Quaternion(), new THREE.Vector3(s.w, s.h, s.d));
    towers.setMatrixAt(i, m4);
    towers.setColorAt(i, new THREE.Color().setHSL(0.55 + rand() * 0.05, 0.08, 0.72 + rand() * 0.15));
  });
  g.add(towers);

  // Landmark twin towers + communications tower silhouettes in the distance.
  const landmark = new THREE.MeshStandardMaterial({ color: '#b8c4c9', roughness: 0.35, metalness: 0.6 });
  for (const dx of [-5, 5]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 130, 8), landmark);
    t.position.set(18 + dx, 5, minZ - 85);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.8, 26, 6), landmark);
    spire.position.set(18 + dx, 83, minZ - 85);
    g.add(t, spire);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 1.5), landmark);
  bridge.position.set(18, 0, minZ - 85);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 100, 8), landmark);
  mast.position.set(-40, -10, minZ - 70);
  const pod = new THREE.Mesh(new THREE.SphereGeometry(4, 10, 8), landmark);
  pod.position.set(-40, 38, minZ - 70);
  pod.scale.y = 0.7;
  g.add(bridge, mast, pod);
  g.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  return g;
}
