// Doors and walls that keep rooms readable from the engine's overhead camera.
//
// 1. Sliding doors: the engine leaves door openings empty. These leaves slide open when the
//    player comes near and close behind them (the opening itself stays walkable).
// 2. Half-height cut-away: the engine hides a wall that blocks the camera and shows a 14 cm
//    stub instead, which makes every room look open. Here the stub becomes a waist-high wall
//    section (with gaps at the doors), so a hidden wall still reads as a wall.
// 3. Wall trim: a coloured wipe-clean band and bumper rail, so walls stand out from the floor.
import * as THREE from 'three';
import type { DoorDef } from './layout';

const DOOR_H = 2.2;
const LEAF_T = 0.05;
const OPEN_DIST = 2.1;
export const CUT_HEIGHT = 0.95;

const leafMat = new THREE.MeshStandardMaterial({ color: '#d9e6e8', roughness: 0.5 });
const theatreMat = new THREE.MeshStandardMaterial({ color: '#c9d2d6', roughness: 0.3, metalness: 0.6 });
const trimMat = new THREE.MeshStandardMaterial({ color: '#b9c3c8', roughness: 0.3, metalness: 0.7 });
const visionMat = new THREE.MeshStandardMaterial({ color: '#9ec3cf', roughness: 0.05, transparent: true, opacity: 0.55 });
const capMat = new THREE.MeshStandardMaterial({ color: '#e9eef0', roughness: 0.5 });
/** Wipe-clean lower wall band (hospital dado), also the colour of cut-away wall sections. */
export const dadoMat = new THREE.MeshStandardMaterial({ color: '#7fb9c2', roughness: 0.6 });
const railMat = new THREE.MeshStandardMaterial({ color: '#f4f6f6', roughness: 0.35, metalness: 0.2 });
const SILL = 0.45; // engine window sill height
const DADO = 1.0;

/** One door leaf, in a frame where X runs along the wall and Z is the wall normal. */
function leaf(width: number, theatre: boolean) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  add(new THREE.BoxGeometry(width, DOOR_H, LEAF_T), theatre ? theatreMat : leafMat, 0, DOOR_H / 2);
  add(new THREE.BoxGeometry(width, 0.3, LEAF_T + 0.01), trimMat, 0, 0.15); // kick plate
  if (theatre) {
    const port = new THREE.CylinderGeometry(0.16, 0.16, LEAF_T + 0.012, 24).rotateX(Math.PI / 2);
    add(port, visionMat, 0, 1.55);
  } else {
    add(new THREE.BoxGeometry(0.22, 0.7, LEAF_T + 0.012), visionMat, width / 2 - 0.25, 1.45);
    add(new THREE.BoxGeometry(0.03, 0.35, 0.06), trimMat, -width / 2 + 0.12, 1.05, 0); // handle
  }
  return g;
}

interface DoorRuntime {
  def: DoorDef;
  root: THREE.Group;
  leaves: { mesh: THREE.Group; closed: number; open: number }[];
  center: THREE.Vector2;
  wall: THREE.Object3D | null;
  t: number;
}

export function createDoors(scene: THREE.Object3D, doors: DoorDef[]) {
  const runtime: DoorRuntime[] = doors.map((def) => {
    const root = new THREE.Group();
    root.name = def.id;
    const mid = (def.from + def.to) / 2;
    const width = def.to - def.from;
    // Local frame: X along the wall, Z = wall normal (towards `side`).
    if (def.axis === 'x') root.position.set(0, 0, def.fixed + def.side * (0.1 + LEAF_T / 2 + 0.01));
    else {
      root.position.set(def.fixed + def.side * (0.1 + LEAF_T / 2 + 0.01), 0, 0);
      root.rotation.y = -Math.PI / 2; // local +X -> world +Z
    }
    const leaves: DoorRuntime['leaves'] = [];
    if (def.double) {
      const w = width / 2;
      for (const s of [-1, 1]) {
        const mesh = leaf(w, !!def.theatre);
        const closed = mid + (s * w) / 2;
        leaves.push({ mesh, closed, open: closed + s * w });
        root.add(mesh);
      }
    } else {
      const mesh = leaf(width, !!def.theatre);
      leaves.push({ mesh, closed: mid, open: mid + (def.slide ?? 1) * width });
      root.add(mesh);
    }
    for (const l of leaves) l.mesh.position.x = l.closed;
    scene.add(root);
    const center = def.axis === 'x' ? new THREE.Vector2(mid, def.fixed) : new THREE.Vector2(def.fixed, mid);
    return { def, root, leaves, center, wall: scene.getObjectByName('wall:' + def.wall) ?? null, t: 0 };
  });

  const p2 = new THREE.Vector2();
  return {
    /** Ease each door towards open (player near) or closed. */
    update(player: THREE.Vector3, dt: number) {
      p2.set(player.x, player.z);
      for (const d of runtime) {
        const target = p2.distanceTo(d.center) < OPEN_DIST ? 1 : 0;
        d.t += (target - d.t) * (1 - Math.exp(-dt * 7));
        const e = d.t * d.t * (3 - 2 * d.t);
        for (const l of d.leaves) l.mesh.position.x = l.closed + (l.open - l.closed) * e;
        // Follow the engine's camera cut-away: no floating doors in a hidden wall.
        d.root.visible = d.wall ? d.wall.visible : true;
      }
    },
    dispose() {
      for (const d of runtime) d.root.removeFromParent();
    },
  };
}

interface WallDef {
  id: string;
  kind: string;
  from: number[];
  to: number[];
  height?: number;
  openings?: { type: string; from: number; to: number }[];
}

/**
 * Replace the engine's 14 cm cut-away stubs with waist-high wall sections (gaps at doors), so a wall
 * hidden for the camera still shows where the room ends.
 */
export function halfHeightCutaways(scene: THREE.Object3D, walls: WallDef[], thickness: number) {
  for (const wall of walls) {
    if (wall.kind === 'glass') continue;
    const group = scene.getObjectByName('wall:' + wall.id);
    const oldStub = group?.userData.stub as THREE.Mesh | undefined;
    if (!group || !oldStub?.parent) continue;
    const alongX = wall.from[1] === wall.to[1];
    const fixed = alongX ? wall.from[1] : wall.from[0];
    const a = Math.min(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const b = Math.max(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const t = wall.kind === 'feature' ? 0.25 : thickness;
    const h = Math.min(CUT_HEIGHT, wall.height ?? CUT_HEIGHT);
    const gaps = (wall.openings ?? []).filter((o) => o.type === 'door' || o.type === 'entrance').sort((p, q) => p.from - q.from);
    const stub = new THREE.Group();
    stub.name = 'cut:' + wall.id;
    const run = (s: number, e: number) => {
      if (e - s < 0.01) return;
      const len = e - s;
      const m = (s + e) / 2;
      for (const [mat, y0, y1] of [[dadoMat, 0, h - 0.04], [capMat, h - 0.04, h]] as const) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : t, y1 - y0, alongX ? t : len), mat);
        box.position.set(alongX ? m : fixed, (y0 + y1) / 2, alongX ? fixed : m);
        box.receiveShadow = true;
        stub.add(box);
      }
    };
    let cursor = a;
    for (const g of gaps) {
      run(cursor, g.from);
      cursor = g.to;
    }
    run(cursor, b);
    stub.visible = oldStub.visible;
    oldStub.parent.add(stub);
    oldStub.removeFromParent();
    group.userData.stub = stub; // the engine's cut-away toggles userData.stub.visible
  }
}

/**
 * Hospital wall finish on both faces of every solid wall: a coloured wipe-clean band up to 1 m
 * (lower under windows) with a bumper rail on top. Added to the wall's group, so it hides with the
 * wall when the camera cuts it away.
 */
export function addWallTrim(scene: THREE.Object3D, walls: WallDef[], thickness: number) {
  for (const wall of walls) {
    if (wall.kind === 'glass') continue;
    const group = scene.getObjectByName('wall:' + wall.id);
    if (!group) continue;
    const alongX = wall.from[1] === wall.to[1];
    const fixed = alongX ? wall.from[1] : wall.from[0];
    const a = Math.min(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const b = Math.max(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const t = wall.kind === 'feature' ? 0.25 : thickness;
    const openings = [...(wall.openings ?? [])].sort((p, q) => p.from - q.from);
    // Runs along the wall with the band height for each.
    const runs: [number, number, number][] = [];
    let cursor = a;
    for (const o of openings) {
      runs.push([cursor, o.from, DADO]);
      if (o.type === 'window') runs.push([o.from, o.to, SILL]);
      cursor = o.to;
    }
    runs.push([cursor, b, DADO]);
    for (const side of [-1, 1]) {
      for (const [s, e, h] of runs) {
        const len = e - s;
        if (len < 0.01) continue;
        const m = (s + e) / 2;
        const off = fixed + side * (t / 2 + 0.006);
        const band = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.012, h, alongX ? 0.012 : len), dadoMat);
        band.position.set(alongX ? m : off, h / 2, alongX ? off : m);
        band.receiveShadow = true;
        group.add(band);
        if (h === DADO) {
          const railOff = fixed + side * (t / 2 + 0.025);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.05, 0.1, alongX ? 0.05 : len), railMat);
          rail.position.set(alongX ? m : railOff, DADO + 0.03, alongX ? railOff : m);
          group.add(rail);
        }
      }
    }
  }
}
