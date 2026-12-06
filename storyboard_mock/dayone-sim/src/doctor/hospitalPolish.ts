import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import type { DoorDef } from './hospitalLayout';

const DOOR_H = 2.2;
const LEAF_T = 0.05;
const OPEN_DIST = 2.15;
const CUT_HEIGHT = 0.92;
const SILL = 0.45;
const DADO = 0.98;

const leafMat = new THREE.MeshStandardMaterial({ color: '#e6ecee', roughness: 0.42, metalness: 0.08 });
const theatreMat = new THREE.MeshStandardMaterial({ color: '#ced6da', roughness: 0.26, metalness: 0.68 });
const trimMat = new THREE.MeshStandardMaterial({ color: '#b4bec4', roughness: 0.28, metalness: 0.72 });
const visionMat = new THREE.MeshStandardMaterial({
  color: '#b4d6e0',
  roughness: 0.06,
  metalness: 0.12,
  transparent: true,
  opacity: 0.52,
});
const capMat = new THREE.MeshStandardMaterial({ color: '#f3f5f6', roughness: 0.45 });
const dadoMat = new THREE.MeshStandardMaterial({ color: '#d2e2e4', roughness: 0.55 });
const railMat = new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.3, metalness: 0.35 });

interface WallDef {
  id: string;
  kind: string;
  from: number[];
  to: number[];
  height?: number;
  openings?: { type: string; from: number; to: number }[];
}

function loadTiledTex(
  loader: THREE.TextureLoader,
  url: string,
  rx: number,
  ry: number,
  srgb = false
): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Upgrades the hospital shell with real Poly Haven PBR maps (marble stone, warm oak planks,
 * matte plaster walls, vertical oak feature wall slats matching our main demo) and loads the
 * Poly Haven clinical HDRI (hospital_room_2.hdr) for crisp stainless-steel reflections.
 */
export function applyHospitalPbrAndLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer | undefined,
  baseUrl: string
) {
  const texLoader = new THREE.TextureLoader();

  // Calm daylight medical sky backdrop
  scene.background = new THREE.Color('#dbe6ee');

  // Poly Haven marble_01 for lobby/corridor/OR architectural stone tiles
  const stoneDiff = loadTiledTex(texLoader, `${baseUrl}textures/marble_01_diff.jpg`, 14, 10, true);
  const stoneNor = loadTiledTex(texLoader, `${baseUrl}textures/marble_01_nor.png`, 14, 10, false);
  const stoneRough = loadTiledTex(texLoader, `${baseUrl}textures/marble_01_rough.png`, 14, 10, false);
  const stoneFloorMat = new THREE.MeshStandardMaterial({
    map: stoneDiff,
    normalMap: stoneNor,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: stoneRough,
    roughness: 0.62,
    metalness: 0.04,
    color: new THREE.Color('#eef2f2'),
  });

  const orFloorMat = stoneFloorMat.clone();
  orFloorMat.color = new THREE.Color('#d7e6e2');
  orFloorMat.roughness = 0.5;

  // Poly Haven laminate_floor_03 for warm Ward 3A oak flooring
  const woodDiff = loadTiledTex(texLoader, `${baseUrl}textures/laminate_floor_03_diff.jpg`, 6, 4, true);
  const woodNor = loadTiledTex(texLoader, `${baseUrl}textures/laminate_floor_03_nor.png`, 6, 4, false);
  const woodRough = loadTiledTex(texLoader, `${baseUrl}textures/laminate_floor_03_rough.png`, 6, 4, false);
  const wardFloorMat = new THREE.MeshStandardMaterial({
    map: woodDiff,
    normalMap: woodNor,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: woodRough,
    roughness: 0.72,
    metalness: 0.02,
    color: new THREE.Color('#f4e8d6'),
  });

  // Poly Haven white_plaster_02 for architectural hospital walls
  const plasterDiff = loadTiledTex(texLoader, `${baseUrl}textures/white_plaster_02_diff.jpg`, 4, 2, true);
  const plasterNor = loadTiledTex(texLoader, `${baseUrl}textures/white_plaster_02_nor.png`, 4, 2, false);
  const plasterRough = loadTiledTex(texLoader, `${baseUrl}textures/white_plaster_02_rough.png`, 4, 2, false);

  const slatWoodMat = new THREE.MeshStandardMaterial({
    map: woodDiff,
    normalMap: woodNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: woodRough,
    roughness: 0.58,
    color: new THREE.Color('#d6b692'),
  });

  const visited = new Set<THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name === 'floor:floor') {
      mesh.material = stoneFloorMat;
      return;
    }
    if (mesh.name === 'floor:ward-floor') {
      mesh.material = wardFloorMat;
      return;
    }
    if (mesh.name === 'floor:or-floor') {
      mesh.material = orFloorMat;
      return;
    }
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m?.color || visited.has(m)) return;
    const hex = m.color.getHexString();
    if (hex === 'eceae4') {
      m.color.set('#f8fafb');
      m.normalMap = plasterNor;
      m.normalScale = new THREE.Vector2(0.22, 0.22);
      m.roughnessMap = plasterRough;
      m.roughness = 0.88;
      m.needsUpdate = true;
      visited.add(m);
    } else if (hex === '3e5a57') {
      // Feature wall behind reception -> clean architectural sage-slate plaster
      m.color.set('#3b6d72');
      m.normalMap = plasterNor;
      m.normalScale = new THREE.Vector2(0.2, 0.2);
      m.roughness = 0.72;
      m.needsUpdate = true;
      visited.add(m);
    } else if (hex === '7c7f80') {
      m.color.set('#809397');
      visited.add(m);
    }
  });

  // Remove ANY engine-generated wall signboard plane and dress the feature wall with clean warm oak timber slats!
  const featureWall = scene.getObjectByName('wall:station-feature');
  if (featureWall) {
    featureWall.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.map instanceof THREE.CanvasTexture || m.geometry?.type === 'PlaneGeometry') {
        m.visible = false;
      }
    });
    const slats = new THREE.Group();
    slats.name = 'reception-oak-slats';
    const slatGeo = new THREE.BoxGeometry(0.065, 2.48, 0.035);
    for (let x = -2.42; x <= 2.42; x += 0.145) {
      for (const side of [-1, 1]) {
        const s = new THREE.Mesh(slatGeo, slatWoodMat);
        s.position.set(x, 1.28, 3.0 + side * 0.142);
        s.castShadow = true;
        s.receiveShadow = true;
        slats.add(s);
      }
    }
    featureWall.add(slats);
  }

  // Load Poly Haven medical HDRI onto scene.environment for crisp stainless steel & glass reflections
  let envRT: THREE.WebGLRenderTarget | null = null;
  if (renderer) {
    new RGBELoader().load(
      `${baseUrl}textures/hospital_room_2.hdr`,
      (hdr) => {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        envRT = pmrem.fromEquirectangular(hdr);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.72;
        hdr.dispose();
        pmrem.dispose();
      },
      undefined,
      () => {
        // Keep engine's default RoomEnvironment if HDR fails
      }
    );
  }

  return () => {
    envRT?.dispose();
    stoneDiff.dispose();
    stoneNor.dispose();
    stoneRough.dispose();
    woodDiff.dispose();
    woodNor.dispose();
    woodRough.dispose();
    plasterDiff.dispose();
    plasterNor.dispose();
    plasterRough.dispose();
  };
}

/** Hide the neon green floor ring attached by PlayerController so avatars stand naturally on the floor. */
export function hidePlayerFootRing(playerRoot: THREE.Object3D) {
  for (const child of playerRoot.children) {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry?.type === 'RingGeometry') {
      mesh.visible = false;
    }
  }
}

function buildDoorLeaf(width: number, theatre: boolean) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    g.add(mesh);
  };
  add(new THREE.BoxGeometry(width, DOOR_H, LEAF_T), theatre ? theatreMat : leafMat, 0, DOOR_H / 2);
  add(new THREE.BoxGeometry(width, 0.28, LEAF_T + 0.012), trimMat, 0, 0.14);
  if (theatre) {
    const port = new THREE.CylinderGeometry(0.16, 0.16, LEAF_T + 0.014, 24).rotateX(Math.PI / 2);
    add(port, visionMat, 0, 1.55);
  } else {
    add(new THREE.BoxGeometry(0.22, 0.72, LEAF_T + 0.012), visionMat, width / 2 - 0.25, 1.45);
    add(new THREE.BoxGeometry(0.028, 0.34, 0.06), trimMat, -width / 2 + 0.12, 1.05, 0);
  }
  return g;
}

export function createHospitalDoors(scene: THREE.Object3D, doors: DoorDef[]) {
  const runtime = doors.map((def) => {
    const root = new THREE.Group();
    root.name = def.id;
    const mid = (def.from + def.to) / 2;
    const width = def.to - def.from;
    if (def.axis === 'x') root.position.set(0, 0, def.fixed + def.side * (0.1 + LEAF_T / 2 + 0.01));
    else {
      root.position.set(def.fixed + def.side * (0.1 + LEAF_T / 2 + 0.01), 0, 0);
      root.rotation.y = -Math.PI / 2;
    }
    const leaves: Array<{ mesh: THREE.Group; closed: number; open: number }> = [];
    if (def.double) {
      const w = width / 2;
      for (const s of [-1, 1]) {
        const mesh = buildDoorLeaf(w, !!def.theatre);
        const closed = mid + (s * w) / 2;
        leaves.push({ mesh, closed, open: closed + s * w });
        root.add(mesh);
      }
    } else {
      const mesh = buildDoorLeaf(width, !!def.theatre);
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
    update(playerPos: THREE.Vector3, dt: number) {
      p2.set(playerPos.x, playerPos.z);
      for (const d of runtime) {
        const target = p2.distanceTo(d.center) < OPEN_DIST ? 1 : 0;
        d.t += (target - d.t) * (1 - Math.exp(-dt * 7));
        const e = d.t * d.t * (3 - 2 * d.t);
        for (const l of d.leaves) l.mesh.position.x = l.closed + (l.open - l.closed) * e;
        d.root.visible = d.wall ? d.wall.visible : true;
      }
    },
    dispose() {
      for (const d of runtime) d.root.removeFromParent();
    },
  };
}

export function applyHalfHeightCutaways(scene: THREE.Object3D, walls: WallDef[], thickness: number) {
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
    const gaps = (wall.openings ?? [])
      .filter((o) => o.type === 'door' || o.type === 'entrance')
      .sort((p, q) => p.from - q.from);
    const stub = new THREE.Group();
    stub.name = 'cut:' + wall.id;
    const run = (s: number, e: number) => {
      if (e - s < 0.01) return;
      const len = e - s;
      const m = (s + e) / 2;
      for (const [mat, y0, y1] of [
        [dadoMat, 0, h - 0.04],
        [capMat, h - 0.04, h],
      ] as const) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? len : t, y1 - y0, alongX ? t : len),
          mat
        );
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
    group.userData.stub = stub;
  }
}

export function addHospitalWallTrim(scene: THREE.Object3D, walls: WallDef[], thickness: number) {
  for (const wall of walls) {
    if (wall.kind === 'glass' || wall.kind === 'feature') continue;
    const group = scene.getObjectByName('wall:' + wall.id);
    if (!group) continue;
    const alongX = wall.from[1] === wall.to[1];
    const fixed = alongX ? wall.from[1] : wall.from[0];
    const a = Math.min(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const b = Math.max(alongX ? wall.from[0] : wall.from[1], alongX ? wall.to[0] : wall.to[1]);
    const openings = [...(wall.openings ?? [])].sort((p, q) => p.from - q.from);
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
        const off = fixed + side * (thickness / 2 + 0.006);
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? len : 0.012, h, alongX ? 0.012 : len),
          dadoMat
        );
        band.position.set(alongX ? m : off, h / 2, alongX ? off : m);
        band.receiveShadow = true;
        group.add(band);
        if (h === DADO) {
          const railOff = fixed + side * (thickness / 2 + 0.022);
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(alongX ? len : 0.044, 0.075, alongX ? 0.044 : len),
            railMat
          );
          rail.position.set(alongX ? m : railOff, DADO + 0.02, alongX ? railOff : m);
          group.add(rail);
        }
      }
    }
  }
}
