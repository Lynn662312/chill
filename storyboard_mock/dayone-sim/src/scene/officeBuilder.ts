import * as THREE from 'three';
import type { RoleType } from '../types/simulation';
import {
  createCarpetTexture,
  createContactShadowTexture,
  createDynamicMonitorCanvas,
  createOakFloorTextures,
  createWallArtTexture,
  createWallSignTexture,
} from './textures';

export interface OfficeInteractables {
  interactables: THREE.Object3D[];
  monitorScreenMesh: THREE.Mesh;
  deskLaptopGroup: THREE.Group;
  meetingLaptopGroup: THREE.Group;
  deskDockHitProxy: THREE.Mesh;
  meetingHdmiLooseGroup: THREE.Group;
  meetingHdmiLedMat: THREE.MeshStandardMaterial;
  meetingHdmiHitProxy: THREE.Mesh;
  deskMonitorCanvas: HTMLCanvasElement;
  deskMonitorTexture: THREE.CanvasTexture;
  deskMonitorMat: THREE.MeshStandardMaterial;
  sideMonitorCanvas: HTMLCanvasElement;
  sideMonitorTexture: THREE.CanvasTexture;
  sideMonitorMat: THREE.MeshStandardMaterial;
  phoneHandset: THREE.Group;
  phoneLedMat: THREE.MeshStandardMaterial;
  slideCanvas: HTMLCanvasElement;
  slideTexture: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

export const OFFICE_WAYPOINTS = {
  bossOfficeSeat: new THREE.Vector3(6.2, 0, -6.3),
  bossOfficeDoor: new THREE.Vector3(3.1, 0, -3.1),
  bossDeskVisit: new THREE.Vector3(1.15, 0, -0.35),
  managerStart: new THREE.Vector3(-2.1, 0, -2.2),
  managerDeskVisit: new THREE.Vector3(-1.15, 0, -0.25),
  managerStandby: new THREE.Vector3(-2.3, 0, -1.6),
  receptionDoor: new THREE.Vector3(0.0, 0, -8.3),
  receptionAisle: new THREE.Vector3(0.15, 0, -4.6),
  visitorChairStand: new THREE.Vector3(0.15, 0, -0.65),
  visitorChairSeat: new THREE.Vector3(0.15, 0, -0.05),
  mockSalesStandby: new THREE.Vector3(2.1, 0, -1.9),
  meetingDoorOuter: new THREE.Vector3(-2.3, 0, -3.1),
  meetingDoorInner: new THREE.Vector3(-3.8, 0, -3.1),
  meetingBossSeat: new THREE.Vector3(-7.6, 0, -5.85),
  meetingManagerSeat: new THREE.Vector3(-5.0, 0, -5.85),
  playerDeskHead: new THREE.Vector3(0, 1.38, 2.35),
  playerMeetingHead: new THREE.Vector3(-6.3, 1.56, -2.55),
} as const;

export function buildOfficeEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  role: RoleType,
  isSoftwareGl: boolean
): OfficeInteractables {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const interactables: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTexs.push(t);
    return t;
  };

  // Shared PBR Materials
  const { map: oakMap, bumpMap: oakBump } = createOakFloorTextures(maxAniso);
  trackTex(oakMap);
  trackTex(oakBump);

  const meetingCarpetTex = trackTex(createCarpetTexture(maxAniso, '#5c6672'));
  const bossCarpetTex = trackTex(createCarpetTexture(maxAniso, '#4c535d'));
  const contactShadowTex = trackTex(createContactShadowTexture());

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: oakMap,
      bumpMap: oakBump,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1eee9, roughness: 0.88, metalness: 0.02 }));
  const accentWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.82, metalness: 0.06 }));
  const ceilingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf6f5f2, roughness: 0.92, metalness: 0.0 }));
  const walnutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.48, metalness: 0.06 }));
  const lightOakMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb68d63, roughness: 0.54, metalness: 0.05 }));
  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.34, metalness: 0.72 }));
  const brushedMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.24, metalness: 0.84 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc59a54, roughness: 0.28, metalness: 0.82 }));
  const chairFabricMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.85, metalness: 0.02 }));
  const leatherMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x241d19, roughness: 0.42, metalness: 0.1 }));
  const ceramicWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.25, metalness: 0.05 }));
  const plantLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b6b46, roughness: 0.68, metalness: 0.03 }));
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdff0f5,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 0.28,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
    })
  );

  // =========================================================================
  // 1. ARCHITECTURAL SHELL (Floor, Rugs, Walls, Ceiling, Daylight Windows)
  // =========================================================================
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(20, 18)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Recessed carpets for Meeting Room & Boss Office (offset +0.02 on Y)
  const meetingCarpet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.3, 0.02, 6.8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: meetingCarpetTex, roughness: 0.92 }))
  );
  meetingCarpet.position.set(-6.3, 0.012, -5.0);
  meetingCarpet.receiveShadow = true;
  scene.add(meetingCarpet);

  const bossCarpet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.1, 0.02, 6.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bossCarpetTex, roughness: 0.92 }))
  );
  bossCarpet.position.set(6.35, 0.012, -5.15);
  bossCarpet.receiveShadow = true;
  scene.add(bossCarpet);

  // Subtle woven rug under main workspace desk
  const workspaceRug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.016, 3.2)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd9d2c7, roughness: 0.95 }))
  );
  workspaceRug.position.set(0, 0.01, 1.3);
  workspaceRug.receiveShadow = true;
  scene.add(workspaceRug);

  // Perimeter walls
  const addWall = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material = wallMat) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = true;
    scene.add(m);
    return m;
  };

  // North wall (with reception entrance opening at x: -1.1..1.1)
  addWall(8.9, 3.6, 0.25, -5.55, 1.8, -8.9);
  addWall(8.9, 3.6, 0.25, 5.55, 1.8, -8.9);
  addWall(2.2, 1.15, 0.25, 0, 3.025, -8.9);
  // Reception glass double doors + solid aluminum jambs
  addWall(0.12, 2.45, 0.28, -1.06, 1.225, -8.9, darkMetalMat);
  addWall(0.12, 2.45, 0.28, 1.06, 1.225, -8.9, darkMetalMat);
  const doorGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 2.4, 0.04)), glassMat);
  doorGlass.position.set(0, 1.22, -8.9);
  scene.add(doorGlass);
  // Exterior soft daylight corridor behind reception doors
  const extBackdrop = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5, 3.8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xdbe8f2 }))
  );
  extBackdrop.position.set(0, 1.8, -9.8);
  scene.add(extBackdrop);

  // South wall behind player
  addWall(20, 3.6, 0.25, 0, 1.8, 8.9);

  // West wall (with large daylight windows)
  addWall(0.25, 0.9, 18, -9.9, 0.45, 0);
  addWall(0.25, 0.5, 18, -9.9, 3.35, 0);
  addWall(0.25, 2.2, 4.2, -9.9, 2.0, -6.9);
  addWall(0.25, 2.2, 4.2, -9.9, 2.0, 6.9);
  // Bright architectural daylight sky plane outside west windows
  const skyBackdropWest = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(14, 3.4)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6f0f8 }))
  );
  skyBackdropWest.rotation.y = Math.PI / 2;
  skyBackdropWest.position.set(-10.5, 2.0, 0);
  scene.add(skyBackdropWest);
  // Window mullions
  for (const wz of [-4.6, -2.0, 0.6, 3.2, 4.8]) {
    addWall(0.08, 2.2, 0.08, -9.85, 2.0, wz, darkMetalMat);
  }

  // East wall (warm architectural slat panel accents)
  addWall(0.25, 3.6, 18, 9.9, 1.8, 0);
  for (let i = 0; i < 16; i++) {
    const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 3.1, 0.12)), lightOakMat);
    slat.position.set(9.74, 1.6, 0.4 + i * 0.24);
    scene.add(slat);
  }

  // Ceiling + recessed soft LED ceiling panels
  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(20, 18)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.6;
  scene.add(ceiling);

  const ledPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8eb,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  const panelCoords: [number, number][] = [
    [0, 1.2],
    [0, -3.8],
    [-6.2, -5.0],
    [6.2, -5.0],
    [-5.5, 2.2],
    [5.5, 2.2],
  ];
  for (const [px, pz] of panelCoords) {
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.04, 0.85)), darkMetalMat);
    frame.position.set(px, 3.57, pz);
    scene.add(frame);
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.65, 0.03, 0.75)), ledPanelMat);
    panel.position.set(px, 3.56, pz);
    scene.add(panel);
  }

  // =========================================================================
  // 2. GLASS PARTITIONS (Boss Corner Office & Meeting Room)
  // =========================================================================
  const addGlassPartition = (
    length: number,
    x: number,
    z: number,
    rotY: number,
    doorOffset?: number
  ) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    scene.add(group);

    // Top transom bar
    const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(length, 0.09, 0.08)), darkMetalMat);
    topBar.position.y = 3.54;
    group.add(topBar);

    const doorHalf = 0.62;
    const segments: [number, number][] =
      doorOffset !== undefined
        ? [
            [-length / 2, doorOffset - doorHalf],
            [doorOffset + doorHalf, length / 2],
          ]
        : [[-length / 2, length / 2]];

    for (const [start, end] of segments) {
      const segLen = end - start;
      if (segLen <= 0.05) continue;
      const mid = (start + end) / 2;

      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.14, 0.08)), darkMetalMat);
      base.position.set(mid, 0.07, 0);
      group.add(base);

      const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen - 0.04, 3.34, 0.025)), glassMat);
      pane.position.set(mid, 1.81, 0);
      group.add(pane);

      // Vertical mullions at ends
      for (const edge of [start, end]) {
        const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 3.55, 0.08)), darkMetalMat);
        post.position.set(edge, 1.775, 0);
        group.add(post);
      }
    }

    if (doorOffset !== undefined) {
      const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorHalf * 2, 0.08, 0.08)), darkMetalMat);
      header.position.set(doorOffset, 2.45, 0);
      group.add(header);
      const transomGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorHalf * 2 - 0.04, 1.02, 0.025)), glassMat);
      transomGlass.position.set(doorOffset, 3.0, 0);
      group.add(transomGlass);
    }
  };

  // Boss Corner Office glass walls: West face (x=3.1, z=-8.8..-1.8) with door at z=-3.1, South face (z=-1.8, x=3.1..9.8)
  addGlassPartition(7.0, 3.1, -5.3, Math.PI / 2, -2.2);
  addGlassPartition(6.7, 6.45, -1.8, 0);

  // Meeting Room glass walls: East face (x=-3.0, z=-8.8..-1.5) with door at z=-3.1, South face (z=-1.5, x=-9.8..-3.0)
  addGlassPartition(7.3, -3.0, -5.15, Math.PI / 2, -2.05);
  addGlassPartition(6.8, -6.4, -1.5, 0);

  // =========================================================================
  // 3. HELPER BUILDERS FOR RICH MULTI-PART FURNITURE & PROPS
  // =========================================================================
  const buildOfficeChair = (x: number, z: number, rotY: number, executive = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);

    const mat = executive ? leatherMat : chairFabricMat;
    // 5-star caster base
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.03, 0.28)), darkMetalMat);
      leg.position.set(Math.sin(ang) * 0.13, 0.04, Math.cos(ang) * 0.13);
      leg.rotation.y = ang;
      g.add(leg);
    }
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.035, 0.4, 10)), darkMetalMat);
    stem.position.y = 0.24;
    g.add(stem);

    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.075, 0.48)), mat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    const backH = executive ? 0.68 : 0.48;
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.47, backH, 0.07)), mat);
    back.position.set(0, 0.46 + backH / 2 + 0.02, -0.21);
    back.rotation.x = -0.09;
    back.castShadow = true;
    g.add(back);

    // Armrests
    for (const side of [-1, 1]) {
      const armPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.22, 0.04)), darkMetalMat);
      armPost.position.set(side * 0.25, 0.56, -0.02);
      g.add(armPost);
      const armPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.03, 0.28)), darkMetalMat);
      armPad.position.set(side * 0.25, 0.67, 0.02);
      g.add(armPad);
    }
  };

  const buildPottedPlant = (x: number, z: number, scale = 1.0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    scene.add(g);

    const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 16)), ceramicWhiteMat);
    pot.position.y = 0.22;
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);

    const soil = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 14)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 }))
    );
    soil.position.y = 0.43;
    g.add(soil);

    const stemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d3a28, roughness: 0.85 }));
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.034, 0.65, 8)), stemMat);
    stem.position.y = 0.72;
    g.add(stem);

    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + (i % 2) * 0.3;
      const tier = i % 3;
      const leaf = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), plantLeafMat);
      leaf.scale.set(1.2, 0.28, 0.65);
      leaf.position.set(Math.cos(ang) * (0.17 + tier * 0.04), 0.76 + tier * 0.18, Math.sin(ang) * (0.17 + tier * 0.04));
      leaf.rotation.y = -ang;
      leaf.rotation.z = 0.32 - tier * 0.12;
      leaf.castShadow = true;
      g.add(leaf);
    }
  };

  // =========================================================================
  // 4. MAIN WORKSPACE (USER'S DESK & INTERACTIVE PROPS)
  // =========================================================================
  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, 0, 1.35);
  scene.add(deskGroup);

  const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 0.06, 0.92)), walnutMat);
  deskTop.position.y = 0.74;
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  // Steel frame legs
  for (const lx of [-0.94, 0.94]) {
    for (const lz of [-0.38, 0.38]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.71, 0.055)), darkMetalMat);
      leg.position.set(lx, 0.355, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    }
  }
  // Under-desk drawer pedestal
  const pedestal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.62, 0.68)), darkMetalMat);
  pedestal.position.set(-0.68, 0.34, 0.02);
  pedestal.castShadow = true;
  deskGroup.add(pedestal);
  for (const dy of [0.16, 0.36, 0.54]) {
    const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.018, 0.02)), brushedMetalMat);
    handle.position.set(-0.68, dy, 0.37);
    deskGroup.add(handle);
  }

  // Wool desk mat
  const deskMat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.008, 0.42)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x363b42, roughness: 0.92 }))
  );
  deskMat.position.set(-0.08, 0.775, 0.14);
  deskGroup.add(deskMat);

  // --- CLICKABLE 3D PORTABLE LAPTOP ON TOP OF DESK ---
  const deskLaptopGroup = new THREE.Group();
  deskLaptopGroup.position.set(-0.18, 0.778, 0.06);
  deskGroup.add(deskLaptopGroup);

  const laptopSilverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 })
  );
  const laptopKeyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.62, metalness: 0.15 })
  );

  // Slim aluminum laptop base
  const laptopBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.016, 0.31)),
    laptopSilverMat
  );
  laptopBase.position.y = 0.008;
  laptopBase.castShadow = true;
  deskLaptopGroup.add(laptopBase);

  // Recessed dark keyboard bed & trackpad
  const laptopKeys = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.004, 0.145)),
    laptopKeyMat
  );
  laptopKeys.position.set(0, 0.017, -0.045);
  deskLaptopGroup.add(laptopKeys);

  const laptopTrackpad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.13, 0.003, 0.085)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.5 }))
  );
  laptopTrackpad.position.set(0, 0.017, 0.088);
  deskLaptopGroup.add(laptopTrackpad);

  // Hinged display lid angled toward player
  const laptopLidGroup = new THREE.Group();
  laptopLidGroup.position.set(0, 0.016, -0.15);
  laptopLidGroup.rotation.x = -0.22;
  deskLaptopGroup.add(laptopLidGroup);

  const monitorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.012)),
    laptopSilverMat
  );
  monitorFrame.position.set(0, 0.15, 0);
  monitorFrame.castShadow = true;
  laptopLidGroup.add(monitorFrame);

  const screenBezelInset = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.445, 0.285, 0.004)),
    darkMetalMat
  );
  screenBezelInset.position.set(0, 0.15, 0.006);
  laptopLidGroup.add(screenBezelInset);

  const { canvas: deskMonitorCanvas, texture: deskMonitorTexture } =
    createDynamicMonitorCanvas(maxAniso);
  trackTex(deskMonitorTexture);
  const deskMonitorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deskMonitorTexture,
      emissive: 0xffffff,
      emissiveMap: deskMonitorTexture,
      emissiveIntensity: 0.04,
      roughness: 0.2,
    })
  );
  const monitorScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.425, 0.255)),
    deskMonitorMat
  );
  monitorScreenMesh.position.set(0, 0.152, 0.009);
  laptopLidGroup.add(monitorScreenMesh);

  // Wireless mouse beside laptop
  const mouse = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.024, 0.1)), darkMetalMat);
  mouse.position.set(0.16, 0.785, 0.14);
  deskGroup.add(mouse);

  // USB-C desk docking hub (stays on desk — click to put carried laptop back on desk!)
  const deskDock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.016, 0.055)), darkMetalMat);
  deskDock.position.set(-0.46, 0.78, -0.08);
  deskGroup.add(deskDock);

  const deskDockHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.16, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  deskDockHitProxy.position.set(-0.18, 0.84, 0.06);
  deskDockHitProxy.userData = {
    interactType: 'desk_dock',
    label: 'Place Laptop Back on Desk',
    highlightMesh: deskDock,
  };
  deskGroup.add(deskDockHitProxy);
  interactables.push(deskDockHitProxy);

  // --- CLICKABLE 3D HOLDABLE SMARTPHONE (ANDROID) ON DESK ---
  const mobilePhoneGroup = new THREE.Group();
  mobilePhoneGroup.position.set(0.28, 0.778, 0.25);
  mobilePhoneGroup.rotation.y = -0.24;
  deskGroup.add(mobilePhoneGroup);

  const mobileBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.082, 0.01, 0.165)),
    darkMetalMat
  );
  mobileBody.castShadow = true;
  mobilePhoneGroup.add(mobileBody);

  const mobileScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.072, 0.15)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        roughness: 0.15,
      })
    )
  );
  mobileScreen.position.y = 0.006;
  mobileScreen.rotation.x = -Math.PI / 2;
  mobilePhoneGroup.add(mobileScreen);

  const mobileHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.22)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  mobileHitProxy.position.y = 0.04;
  mobileHitProxy.userData = {
    interactType: 'mobile_phone',
    label: 'My Android Phone',
    highlightMesh: mobileBody,
  };
  mobilePhoneGroup.add(mobileHitProxy);
  interactables.push(mobileHitProxy);

  // Invisible click proxy for Laptop on Desk
  const pcHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.42)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  pcHitProxy.position.set(0, 0.18, -0.02);
  pcHitProxy.userData = {
    interactType: 'pc_desk',
    label: 'Work Laptop (Open / Carry)',
    highlightMesh: monitorFrame,
  };
  deskLaptopGroup.add(pcHitProxy);
  interactables.push(pcHitProxy);

  // --- CLICKABLE 3D DESK TELEPHONE (Liftable Handset + LED) ---
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(0.56, 0.77, 0.08);
  phoneGroup.rotation.y = -0.35;
  deskGroup.add(phoneGroup);

  const phoneBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.065, 0.22)), darkMetalMat);
  phoneBase.position.y = 0.032;
  phoneBase.rotation.x = 0.14;
  phoneBase.castShadow = true;
  phoneGroup.add(phoneBase);

  const phoneDisplay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.11, 0.05)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }))
  );
  phoneDisplay.position.set(0.04, 0.072, -0.04);
  phoneDisplay.rotation.x = -Math.PI / 2 + 0.14;
  phoneGroup.add(phoneDisplay);

  const phoneLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  const phoneLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 10, 10)), phoneLedMat);
  phoneLed.position.set(0.09, 0.074, -0.075);
  phoneGroup.add(phoneLed);

  // Liftable handset group
  const phoneHandset = new THREE.Group();
  phoneHandset.position.set(-0.075, 0.082, 0.0);
  phoneGroup.add(phoneHandset);

  const handsetBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.036, 0.22)), darkMetalMat);
  handsetBar.castShadow = true;
  phoneHandset.add(handsetBar);
  for (const hz of [-0.088, 0.088]) {
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 12)), darkMetalMat);
    cap.position.set(0, -0.012, hz);
    phoneHandset.add(cap);
  }

  const phoneHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.2, 0.3)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  phoneHitProxy.position.set(0, 0.09, 0);
  phoneHitProxy.userData = {
    interactType: 'phone',
    label: role === 'sales' ? 'Desk Phone' : 'Office Phone',
    highlightMesh: phoneBase,
  };
  phoneGroup.add(phoneHitProxy);
  interactables.push(phoneHitProxy);

  // --- DESK PROPS (Lamp, Notepad, Pen, Coffee Mug, Color Folders, Mini Succulent) ---
  // Articulated Brass & Matte Desk Lamp
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-0.76, 0.77, -0.22);
  deskGroup.add(lampGroup);
  const lampBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.025, 16)), darkMetalMat);
  lampBase.position.y = 0.012;
  lampGroup.add(lampBase);
  const lampArm1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8)), brassMat);
  lampArm1.position.set(0, 0.18, -0.02);
  lampArm1.rotation.x = -0.18;
  lampGroup.add(lampArm1);
  const lampArm2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 8)), brassMat);
  lampArm2.position.set(0.08, 0.38, 0.05);
  lampArm2.rotation.z = -0.65;
  lampGroup.add(lampArm2);
  const lampShade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.13, 16, 1, true)), darkMetalMat);
  lampShade.position.set(0.18, 0.42, 0.08);
  lampShade.rotation.z = 0.32;
  lampGroup.add(lampShade);
  const lampBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.032, 10, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffd78c, emissiveIntensity: 1.8 }))
  );
  lampBulb.position.set(0.17, 0.39, 0.08);
  lampGroup.add(lampBulb);

  // Clickable 3D DayOne Handbook (Hover & Click to read passwords & guide)
  const handbookGroup = new THREE.Group();
  handbookGroup.position.set(-0.56, 0.775, 0.16);
  handbookGroup.rotation.y = 0.18;
  deskGroup.add(handbookGroup);

  const bookCoverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55, metalness: 0.08 })
  );
  const bookCover = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.028, 0.29)), bookCoverMat);
  bookCover.position.y = 0.014;
  bookCover.castShadow = true;
  handbookGroup.add(bookCover);

  const bookPages = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.205, 0.02, 0.275)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.88 }))
  );
  bookPages.position.set(0.008, 0.014, 0);
  handbookGroup.add(bookPages);

  const bookBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.006, 0.045)), brassMat);
  bookBand.position.set(0, 0.03, -0.04);
  handbookGroup.add(bookBand);

  const handbookHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  handbookHitProxy.position.set(0, 0.05, 0);
  handbookHitProxy.userData = {
    interactType: 'handbook',
    label: 'Handbook (Click to Read)',
    highlightMesh: bookCover,
  };
  handbookGroup.add(handbookHitProxy);
  interactables.push(handbookHitProxy);

  const pen = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8)), brassMat);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.42;
  pen.position.set(-0.4, 0.79, 0.18);
  deskGroup.add(pen);

  // Ceramic Coffee Mug
  const mug = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.04, 0.095, 16)), ceramicWhiteMat);
  mug.position.set(0.36, 0.818, 0.22);
  mug.castShadow = true;
  deskGroup.add(mug);
  const coffee = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.01, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.2 }))
  );
  coffee.position.set(0.36, 0.858, 0.22);
  deskGroup.add(coffee);

  // Color-Coded Folders Stack (Hot Leads / Follow-Up / Archive)
  const folderColors = [0xb94a3e, 0xd4963b, 0x3b6978];
  folderColors.forEach((hex, idx) => {
    const folder = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.26, 0.018, 0.32)),
      trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.76 }))
    );
    folder.position.set(0.75, 0.78 + idx * 0.02, -0.24);
    folder.rotation.y = -0.1 + idx * 0.07;
    deskGroup.add(folder);
  });

  // Mini Desk Succulent
  const miniPot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.08, 12)), ceramicWhiteMat);
  miniPot.position.set(-0.78, 0.81, 0.22);
  deskGroup.add(miniPot);
  const miniPlant = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.048, 0)), plantLeafMat);
  miniPlant.position.set(-0.78, 0.865, 0.22);
  deskGroup.add(miniPlant);

  // Visitor Chair across from player's desk
  buildOfficeChair(0.15, -0.05, 0, false);

  // =========================================================================
  // 5. BOSS'S CORNER OFFICE (North-East)
  // =========================================================================
  const bossDesk = new THREE.Group();
  bossDesk.position.set(6.2, 0, -5.2);
  scene.add(bossDesk);

  const bTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.075, 1.05)), walnutMat);
  bTop.position.y = 0.75;
  bTop.castShadow = true;
  bTop.receiveShadow = true;
  bossDesk.add(bTop);

  const bReturn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.07, 1.35)), walnutMat);
  bReturn.position.set(1.15, 0.74, -0.65);
  bossDesk.add(bReturn);

  for (const bx of [-1.08, 1.08]) {
    const legPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.72, 0.92)), darkMetalMat);
    legPanel.position.set(bx, 0.36, 0);
    bossDesk.add(legPanel);
  }
  // Boss's laptop & leather blotter
  const bossLaptop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.015, 0.25)), brushedMetalMat);
  bossLaptop.position.set(-0.2, 0.795, 0.05);
  bossDesk.add(bossLaptop);
  const bossLaptopLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.23, 0.012)), brushedMetalMat);
  bossLaptopLid.position.set(-0.2, 0.905, 0.17);
  bossLaptopLid.rotation.x = -0.2;
  bossDesk.add(bossLaptopLid);

  buildOfficeChair(6.2, -6.3, 0, true);
  buildOfficeChair(5.4, -3.9, Math.PI, false);
  buildOfficeChair(7.0, -3.9, Math.PI, false);

  // Stocked Bookshelf flush against Boss's back wall
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(6.4, 0, -8.45);
  scene.add(shelfGroup);
  const shelfFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 2.35, 0.42)), walnutMat);
  shelfFrame.position.y = 1.175;
  shelfFrame.castShadow = true;
  shelfGroup.add(shelfFrame);

  const bookColors = [0x1e3a5f, 0x8c3b2b, 0x2f5d50, 0x4b5563, 0xa87c4f, 0x3b2f4a];
  for (let row = 0; row < 4; row++) {
    const sy = 0.4 + row * 0.5;
    const recess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.42, 0.42, 0.36)), accentWallMat);
    recess.position.set(0, sy + 0.14, 0.05);
    shelfGroup.add(recess);
    for (let b = 0; b < 11; b++) {
      const bw = 0.06 + ((b * 7 + row) % 4) * 0.015;
      const bh = 0.24 + ((b * 13 + row * 5) % 5) * 0.025;
      const book = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bw, bh, 0.22)),
        trackMat(new THREE.MeshStandardMaterial({ color: bookColors[(b + row * 2) % bookColors.length], roughness: 0.72 }))
      );
      book.position.set(-1.05 + b * 0.2 + (row % 2) * 0.04, sy + bh / 2 - 0.06, 0.1);
      shelfGroup.add(book);
    }
  }

  // =========================================================================
  // 6. MEETING ROOM (North-West) + LIVE 3D PRESENTATION SCREEN
  // =========================================================================
  const confTable = new THREE.Group();
  confTable.position.set(-6.3, 0, -5.1);
  scene.add(confTable);

  const confTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.08, 1.38)), walnutMat);
  confTop.position.y = 0.75;
  confTop.castShadow = true;
  confTop.receiveShadow = true;
  confTable.add(confTop);

  for (const cx of [-1.15, 1.15]) {
    const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.71, 14)), darkMetalMat);
    ped.position.set(cx, 0.355, 0);
    confTable.add(ped);
  }

  // Conference table carafe, cups & notebooks
  const carafe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.24, 14)), brushedMetalMat);
  carafe.position.set(0, 0.91, -0.2);
  confTable.add(carafe);
  for (const ox of [-0.95, 0.95]) {
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.015, 0.3)), ceramicWhiteMat);
    pad.position.set(ox, 0.798, -0.22);
    confTable.add(pad);
  }

  // Available Meeting Room HDMI Table Hub + Loose Clickable HDMI Cable (always visible until laptop plugs in!)
  const hdmiTableBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.022, 0.14)),
    darkMetalMat
  );
  hdmiTableBox.position.set(0.32, 0.798, -0.02);
  confTable.add(hdmiTableBox);

  const meetingHdmiLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    })
  );
  const hdmiTableLed = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.012, 10, 10)),
    meetingHdmiLedMat
  );
  hdmiTableLed.position.set(0.38, 0.812, -0.02);
  confTable.add(hdmiTableLed);

  const meetingHdmiLooseGroup = new THREE.Group();
  meetingHdmiLooseGroup.position.set(0.24, 0.795, 0.24);
  confTable.add(meetingHdmiLooseGroup);

  const looseCord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8)),
    darkMetalMat
  );
  looseCord.rotation.x = Math.PI / 2;
  looseCord.rotation.z = 0.22;
  looseCord.position.set(0.04, 0.006, -0.1);
  meetingHdmiLooseGroup.add(looseCord);

  const hdmiPlugBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.016, 0.065)),
    darkMetalMat
  );
  hdmiPlugBody.position.set(0, 0.01, 0.075);
  meetingHdmiLooseGroup.add(hdmiPlugBody);

  const hdmiPlugTip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.026, 0.01, 0.024)),
    brushedMetalMat
  );
  hdmiPlugTip.position.set(0, 0.01, 0.118);
  meetingHdmiLooseGroup.add(hdmiPlugTip);

  const meetingHdmiHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, 0.28, 0.55)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingHdmiHitProxy.position.set(-0.08, 0.1, 0.08);
  meetingHdmiHitProxy.userData = {
    interactType: 'meeting_hdmi',
    label: 'HDMI Cable (Bring Laptop to Plug In)',
    highlightMesh: hdmiPlugBody,
  };
  meetingHdmiLooseGroup.add(meetingHdmiHitProxy);
  interactables.push(meetingHdmiHitProxy);

  // Meeting Room Plug-in Laptop (visible once player carries laptop here & plugs into HDMI!)
  const meetingLaptopGroup = new THREE.Group();
  meetingLaptopGroup.position.set(0, 0.792, 0.36);
  meetingLaptopGroup.visible = false;
  confTable.add(meetingLaptopGroup);

  const mBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.016, 0.31)), laptopSilverMat);
  mBase.position.y = 0.008;
  meetingLaptopGroup.add(mBase);

  const mKeys = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.004, 0.145)), laptopKeyMat);
  mKeys.position.set(0, 0.017, -0.045);
  meetingLaptopGroup.add(mKeys);

  const mLid = new THREE.Group();
  mLid.position.set(0, 0.016, -0.15);
  mLid.rotation.x = -0.22;
  meetingLaptopGroup.add(mLid);

  const mFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.012)), laptopSilverMat);
  mFrame.position.set(0, 0.15, 0);
  mLid.add(mFrame);

  const mScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.425, 0.255)), deskMonitorMat);
  mScreen.position.set(0, 0.152, 0.009);
  mLid.add(mScreen);

  // Plugged-in HDMI cable linking laptop side port straight into the table HDMI box
  const hdmiCable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.012, 0.42)), darkMetalMat);
  hdmiCable.position.set(0.26, 0.01, -0.17);
  hdmiCable.rotation.y = 0.28;
  meetingLaptopGroup.add(hdmiCable);

  const pluggedConnector = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.016, 0.032)), brushedMetalMat);
  pluggedConnector.position.set(0.245, 0.01, 0.02);
  meetingLaptopGroup.add(pluggedConnector);

  const meetingLaptopHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.42)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingLaptopHitProxy.position.set(0, 0.18, -0.02);
  meetingLaptopHitProxy.userData = {
    interactType: 'pc_desk',
    label: 'Connected Laptop (HDMI Plugged In)',
    highlightMesh: mFrame,
  };
  meetingLaptopGroup.add(meetingLaptopHitProxy);
  interactables.push(meetingLaptopHitProxy);

  // Meeting room chairs (Boss & Manager seated on far side facing presenter & flanking screen)
  buildOfficeChair(-7.6, -5.85, 0, true);
  buildOfficeChair(-5.0, -5.85, 0, false);
  buildOfficeChair(-7.6, -4.25, Math.PI, false);
  buildOfficeChair(-5.0, -4.25, Math.PI, false);

  // Live 3D Presentation Screen mounted on North Wall of Meeting Room
  const slideCanvas = document.createElement('canvas');
  slideCanvas.width = 1024;
  slideCanvas.height = 576;
  const slideTexture = trackTex(new THREE.CanvasTexture(slideCanvas));
  slideTexture.colorSpace = THREE.SRGBColorSpace;
  slideTexture.anisotropy = maxAniso;

  const screenBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.38, 1.94, 0.08)), darkMetalMat);
  screenBezel.position.set(-6.3, 2.02, -8.72);
  screenBezel.castShadow = true;
  scene.add(screenBezel);

  const screenSurface = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.22, 1.81)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: slideTexture,
        emissive: 0xffffff,
        emissiveMap: slideTexture,
        emissiveIntensity: 0.16,
        roughness: 0.35,
      })
    )
  );
  screenSurface.position.set(-6.3, 2.02, -8.67);
  scene.add(screenSurface);

  // Clickable Meeting Room entry proxy (visible from desk view)
  const meetingHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 2.4, 0.5)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingHitProxy.position.set(-3.0, 1.25, -3.1);
  meetingHitProxy.userData = { interactType: 'meeting', label: 'Meeting Room', highlightMesh: screenBezel };
  scene.add(meetingHitProxy);
  interactables.push(meetingHitProxy);

  // Meeting credenza along west wall
  const credenza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 0.78, 2.2)), walnutMat);
  credenza.position.set(-9.4, 0.39, -5.1);
  credenza.castShadow = true;
  scene.add(credenza);

  // =========================================================================
  // 7. RECEPTION, COWORKER ZONE & ARCHITECTURAL DECOR ASSETS
  // =========================================================================
  const receptionDesk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.02, 0.68)), lightOakMat);
  receptionDesk.position.set(-1.35, 0.51, -6.7);
  receptionDesk.castShadow = true;
  receptionDesk.receiveShadow = true;
  scene.add(receptionDesk);

  const receptionCounterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.16, 0.05, 0.32)), ceramicWhiteMat);
  receptionCounterTop.position.set(-1.35, 1.045, -6.54);
  scene.add(receptionCounterTop);

  // Architectural "DAYONE" wall sign above reception zone
  const signTex = trackTex(createWallSignTexture());
  const wallSign = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.52, 0.06)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.35 }))
  );
  wallSign.position.set(-1.35, 2.25, -8.74);
  scene.add(wallSign);

  // Side coworker desk & monitor (for realistic populated office feel)
  const sideDesk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.055, 0.8)), lightOakMat);
  sideDesk.position.set(4.6, 0.74, 1.6);
  sideDesk.castShadow = true;
  scene.add(sideDesk);
  for (const sx of [3.9, 5.3]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.71, 0.7)), darkMetalMat);
    leg.position.set(sx, 0.355, 1.6);
    scene.add(leg);
  }
  // Interactive Side Coworker PC (Shares Windows OS, different files & password!)
  const sideMon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.35, 0.03)), darkMetalMat);
  sideMon.position.set(4.6, 1.05, 1.35);
  sideMon.castShadow = true;
  scene.add(sideMon);

  const sideStand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.2, 0.04)), brushedMetalMat);
  sideStand.position.set(4.6, 0.86, 1.32);
  scene.add(sideStand);

  const { canvas: sideMonitorCanvas, texture: sideMonitorTexture } =
    createDynamicMonitorCanvas(maxAniso);
  trackTex(sideMonitorTexture);
  const sideMonitorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sideMonitorTexture,
      emissive: 0xffffff,
      emissiveMap: sideMonitorTexture,
      emissiveIntensity: 0.04,
      roughness: 0.24,
    })
  );
  const sideScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.54, 0.31)),
    sideMonitorMat
  );
  sideScreen.position.set(4.6, 1.05, 1.37);
  scene.add(sideScreen);

  const sideKb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.02, 0.12)), darkMetalMat);
  sideKb.position.set(4.6, 0.78, 1.65);
  scene.add(sideKb);

  const sidePcHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.74, 0.5, 0.55)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  sidePcHitProxy.position.set(4.6, 1.02, 1.5);
  sidePcHitProxy.userData = {
    interactType: 'pc_colleague',
    label: 'Side PC (Sales Alex)',
    highlightMesh: sideMon,
  };
  scene.add(sidePcHitProxy);
  interactables.push(sidePcHitProxy);

  buildOfficeChair(4.6, 2.35, Math.PI, false);

  // Left-flank filing credenza + coffee station + water cooler
  const leftCredenza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.82, 2.4)), lightOakMat);
  leftCredenza.position.set(-6.4, 0.41, 1.5);
  leftCredenza.castShadow = true;
  scene.add(leftCredenza);

  // Water cooler
  const coolerBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.96, 0.36)), ceramicWhiteMat);
  coolerBody.position.set(2.55, 0.48, -1.3);
  coolerBody.castShadow = true;
  scene.add(coolerBody);
  const waterJug = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.13, 0.14, 0.42, 14)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.55,
        roughness: 0.12,
      })
    )
  );
  waterJug.position.set(2.55, 1.18, -1.3);
  scene.add(waterJug);

  // Framed wall art prints
  const addWallFrame = (variant: 0 | 1 | 2, x: number, y: number, z: number, rotY: number) => {
    const artTex = trackTex(createWallArtTexture(variant));
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.9, 0.045)), darkMetalMat);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    scene.add(frame);

    const print = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.08, 0.8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: artTex, roughness: 0.5 }))
    );
    print.position.z = 0.025;
    frame.add(print);
  };

  addWallFrame(0, 9.72, 1.95, -5.2, -Math.PI / 2);
  addWallFrame(1, 2.0, 2.05, -8.74, 0);
  addWallFrame(2, -9.72, 1.95, -6.9, Math.PI / 2);

  // Potted plants placed thoughtfully at architectural corners
  buildPottedPlant(2.35, -8.15, 1.05);
  buildPottedPlant(-2.45, -8.15, 0.95);
  buildPottedPlant(-2.45, -1.15, 0.9);
  buildPottedPlant(8.8, -2.5, 1.15);
  buildPottedPlant(-8.8, -8.0, 1.05);
  buildPottedPlant(3.4, 2.2, 0.92);

  // =========================================================================
  // 8. BALANCED WARM/COOL STUDIO LIGHTING RIG (<= 1 Shadow Caster)
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x9c8266, 0.82);
  hemi.position.set(0, 10, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
  keyLight.position.set(-6.5, 9.5, 5.5);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 11;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  // Soft interior fill lights (unshadowed, within 4-light budget)
  const deskLampLight = new THREE.PointLight(0xffdfb3, 0.9, 5.5, 2);
  deskLampLight.position.set(-0.55, 1.25, 1.25);
  scene.add(deskLampLight);

  const meetingLight = new THREE.PointLight(0xf6f8ff, 1.0, 9.0, 2);
  meetingLight.position.set(-6.3, 3.1, -5.2);
  scene.add(meetingLight);

  const bossLight = new THREE.PointLight(0xfff3e0, 0.85, 8.5, 2);
  bossLight.position.set(6.2, 3.1, -5.2);
  scene.add(bossLight);

  return {
    interactables,
    monitorScreenMesh,
    deskLaptopGroup,
    meetingLaptopGroup,
    deskDockHitProxy,
    meetingHdmiLooseGroup,
    meetingHdmiLedMat,
    meetingHdmiHitProxy,
    deskMonitorCanvas,
    deskMonitorTexture,
    deskMonitorMat,
    sideMonitorCanvas,
    sideMonitorTexture,
    sideMonitorMat,
    phoneHandset,
    phoneLedMat,
    slideCanvas,
    slideTexture,
    contactShadowTex,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
