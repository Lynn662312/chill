import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clinicalSfx } from './clinicalSfx';
import {
  ANESTHESIA_POINTS,
  CANVAS_H,
  CANVAS_W,
  CYST_RADIUS,
  GUIDE_SAMPLES,
  SCRUB_AREA,
  SCRUB_COLS,
  SCRUB_DAB_RADIUS,
  SCRUB_ROWS,
  SITE,
  SURGERY_STEPS,
  SUTURE_POINTS,
  TABLE_TOP,
  TOOL_META,
  TOOL_ORDER,
  createInitialSkinState,
  distSite,
  distToGuide,
  drawSurgicalSkin,
  siteToWorld,
  type SitePoint,
  type SurgeryMetrics,
  type SurgicalToolId,
} from './types';

export interface SurgeryViewportProps {
  runId: number;
  stepIndex: number;
  activeTool: SurgicalToolId | null;
  hintsEnabled: boolean;
  bleedRate: number;
  onSelectTool: (tool: SurgicalToolId) => void;
  onUpdateMetrics: (patch: Partial<SurgeryMetrics>) => void;
  onMistake: (text: string, penalty: number, bloodLoss?: number) => void;
  onNotify: (text: string, kind?: 'good' | 'bad' | 'info') => void;
  onHaemostasis: (reductionMlPerSec: number) => void;
  onTractionState?: (state: { active: boolean; progress: number; tension: number } | null) => void;
}

const HIT_TOL = 0.0085;
const MARK_STRAY = 0.0145;
const CUT_STRAY = 0.011;
const CUT_MAX_SPEED = 0.36;
const TARGET_TOL = 0.0145;
const INJECT_HOLD_SECONDS = 0.65;

const OR_ROOM = { minX: -4.1, maxX: 4.1, minZ: -8.6, maxZ: 3.3, height: 3.05 };

interface BloodDrop {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

function loadTiledPbr(loader: THREE.TextureLoader, url: string, rx: number, ry: number, srgb = false) {
  const tex = loader.load(url);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function DoctorSurgeryViewport({
  runId,
  stepIndex,
  activeTool,
  hintsEnabled,
  bleedRate,
  onSelectTool,
  onUpdateMetrics,
  onMistake,
  onNotify,
  onHaemostasis,
  onTractionState,
}: SurgeryViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Latest props in refs so the Three.js render/event loop never tears down on UI updates
  const propsRef = useRef({
    stepIndex,
    activeTool,
    hintsEnabled,
    bleedRate,
    onSelectTool,
    onUpdateMetrics,
    onMistake,
    onNotify,
    onHaemostasis,
    onTractionState,
  });
  propsRef.current = {
    stepIndex,
    activeTool,
    hintsEnabled,
    bleedRate,
    onSelectTool,
    onUpdateMetrics,
    onMistake,
    onNotify,
    onHaemostasis,
    onTractionState,
  };

  // Trigger a canvas skin redraw whenever stepIndex changes
  const stepSyncRef = useRef<((idx: number) => void) | null>(null);
  useEffect(() => {
    stepSyncRef.current?.(stepIndex);
  }, [stepIndex]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const baseUrl = import.meta.env.BASE_URL || '/';
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#202a2e');

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 1280) / Math.max(1, container.clientHeight || 720),
      0.02,
      45
    );
    camera.position.set(0.08, 1.66, 0.68);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, TABLE_TOP + 0.18, -0.08);
    controls.minDistance = 0.34;
    controls.maxDistance = 2.65;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.update();

    // Reflections: start with RoomEnvironment, upgrade seamlessly to Poly Haven hospital_room_2.hdr
    const pmrem = new THREE.PMREMGenerator(renderer);
    let envRT: THREE.WebGLRenderTarget | null = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;

    new RGBELoader().load(
      `${baseUrl}textures/hospital_room_2.hdr`,
      (hdr) => {
        if (disposed) {
          hdr.dispose();
          return;
        }
        pmrem.compileEquirectangularShader();
        const nextRT = pmrem.fromEquirectangular(hdr);
        envRT?.dispose();
        envRT = nextRT;
        scene.environment = nextRT.texture;
        scene.environmentIntensity = 0.44;
        hdr.dispose();
      },
      undefined,
      () => {}
    );

    // Clinical OR lighting: balanced surgical key spot + soft architectural fill
    scene.add(new THREE.AmbientLight('#e8f1f4', 0.2));
    scene.add(new THREE.HemisphereLight('#f2fafc', '#3c494f', 0.42));

    const fillDir = new THREE.DirectionalLight('#f4f9ff', 0.48);
    fillDir.position.set(-2.2, 3.2, 2.2);
    scene.add(fillDir);

    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, TABLE_TOP + 0.2, 0);
    scene.add(spotTarget);

    const surgicalSpot = new THREE.SpotLight('#fffcf2', 3.4, 8, 0.44, 0.72, 1.8);
    surgicalSpot.position.set(0.15, 2.34, 0.22);
    surgicalSpot.target = spotTarget;
    surgicalSpot.castShadow = true;
    surgicalSpot.shadow.mapSize.set(2048, 2048);
    surgicalSpot.shadow.bias = -0.0002;
    scene.add(surgicalSpot);

    const p1 = new THREE.PointLight('#eef7ff', 1.2, 7.5, 1.5);
    p1.position.set(-2.3, 2.8, 0.4);
    const p2 = new THREE.PointLight('#eef7ff', 1.2, 7.5, 1.5);
    p2.position.set(2.3, 2.8, 0.4);
    const p3 = new THREE.PointLight('#eef7ff', 2.4, 8.5, 1.5);
    p3.position.set(0, 2.8, -5.2);
    scene.add(p1, p2, p3);

    // Architectural OR shell textured with Poly Haven PBR marble_01 & white_plaster_02 (ZERO signboards!)
    const texLoader = new THREE.TextureLoader();
    const W = OR_ROOM.maxX - OR_ROOM.minX;
    const D = OR_ROOM.maxZ - OR_ROOM.minZ;
    const CX = (OR_ROOM.minX + OR_ROOM.maxX) / 2;
    const CZ = (OR_ROOM.minZ + OR_ROOM.maxZ) / 2;

    const floorMat = new THREE.MeshStandardMaterial({
      map: loadTiledPbr(texLoader, `${baseUrl}textures/marble_01_diff.jpg`, 5, 7, true),
      normalMap: loadTiledPbr(texLoader, `${baseUrl}textures/marble_01_nor.png`, 5, 7),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: loadTiledPbr(texLoader, `${baseUrl}textures/marble_01_rough.png`, 5, 7),
      roughness: 0.56,
      metalness: 0.05,
      color: new THREE.Color('#dde7e5'),
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: loadTiledPbr(texLoader, `${baseUrl}textures/white_plaster_02_diff.jpg`, 4, 2, true),
      normalMap: loadTiledPbr(texLoader, `${baseUrl}textures/white_plaster_02_nor.png`, 4, 2),
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: loadTiledPbr(texLoader, `${baseUrl}textures/white_plaster_02_rough.png`, 4, 2),
      roughness: 0.85,
      color: new THREE.Color('#eef3f2'),
    });
    const ceilMat = new THREE.MeshStandardMaterial({ color: '#e6ecee', roughness: 0.92, side: THREE.DoubleSide });

    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(CX, 0, CZ);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const wallSpecs: Array<{ pos: [number, number, number]; rot: [number, number, number]; len: number }> = [
      { pos: [CX, OR_ROOM.height / 2, OR_ROOM.minZ], rot: [0, 0, 0], len: W },
      { pos: [CX, OR_ROOM.height / 2, OR_ROOM.maxZ], rot: [0, Math.PI, 0], len: W },
      { pos: [OR_ROOM.minX, OR_ROOM.height / 2, CZ], rot: [0, Math.PI / 2, 0], len: D },
      { pos: [OR_ROOM.maxX, OR_ROOM.height / 2, CZ], rot: [0, -Math.PI / 2, 0], len: D },
    ];
    for (const w of wallSpecs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w.len, OR_ROOM.height), wallMat);
      m.position.set(...w.pos);
      m.rotation.set(...w.rot);
      m.receiveShadow = true;
      scene.add(m);
    }
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(CX, OR_ROOM.height, CZ);
    scene.add(ceilMesh);

    // Clean recessed architectural ceiling light panels
    const panelGeo = new THREE.PlaneGeometry(1.15, 0.56);
    const panelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#f4fbff', emissiveIntensity: 1.35 });
    for (const x of [-2.4, 2.4]) {
      for (const z of [-6.8, -4, -1.2, 1.4]) {
        const panel = new THREE.Mesh(panelGeo, panelMat);
        panel.position.set(x, OR_ROOM.height - 0.008, z);
        panel.rotation.x = Math.PI / 2;
        scene.add(panel);
      }
    }

    // Load all Blender + Poly Haven OR GLBs with full PBR multi-material fidelity
    const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const loadedGroups: THREE.Object3D[] = [];

    const placeGlb = (
      relPath: string,
      opts: {
        position?: [number, number, number];
        rotation?: [number, number, number];
        fitHeight?: number;
        fitWidth?: number;
        preserveTransform?: boolean;
        hi3dNormalize?: boolean;
        castShadow?: boolean;
        parent?: THREE.Object3D;
      } = {}
    ) => {
      gltfLoader.load(
        `${baseUrl}${relPath}`,
        (gltf) => {
          if (disposed) return;
          const root = gltf.scene;
          root.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
            if (opts.hi3dNormalize) {
              const old = mesh.material as THREE.MeshStandardMaterial;
              mesh.material = new THREE.MeshStandardMaterial({ map: old.map, metalness: 0.06, roughness: 0.68 });
            }
            mesh.castShadow = opts.castShadow !== false;
            mesh.receiveShadow = true;
          });
          const wrapper = new THREE.Group();
          if (opts.rotation) root.rotation.set(...opts.rotation);
          if (!opts.preserveTransform) {
            root.updateMatrixWorld(true);
            const sz = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
            let scale = 1;
            if (opts.fitHeight && sz.y > 0) scale = opts.fitHeight / sz.y;
            else if (opts.fitWidth && sz.x > 0) scale = opts.fitWidth / sz.x;
            root.scale.multiplyScalar(scale);
            root.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root);
            const c = box.getCenter(new THREE.Vector3());
            root.position.x -= c.x;
            root.position.y -= box.min.y;
            root.position.z -= c.z;
          }
          wrapper.add(root);
          if (opts.position) wrapper.position.set(...opts.position);
          (opts.parent ?? scene).add(wrapper);
          loadedGroups.push(wrapper);
        },
        undefined,
        (err) => console.warn('[doctor-or] failed to load', relPath, err)
      );
    };

    // Core operating suite, table, sculpted draped patient, surgical light, Mayo stand, and clinical surround
    placeGlb('models/or-suite.glb', { position: [0, 0, -5.4], rotation: [0, Math.PI, 0], fitHeight: 3.0, hi3dNormalize: true });
    placeGlb('models/operating-table.glb', { position: [0, 0, 0], rotation: [0, -Math.PI / 2, 0], fitHeight: 0.93, hi3dNormalize: true });
    placeGlb('models/or/patient-draped.glb', { position: [0, TABLE_TOP, 0], preserveTransform: true });
    placeGlb('models/or/or-surgical-light.glb', { position: [0.15, 2.38, 0.25], preserveTransform: true, castShadow: false });
    placeGlb('models/or/or-instrument-tray.glb', { position: [0.05, 0, -0.62], preserveTransform: true });
    placeGlb('models/hospital/iv-stand.glb', { position: [1.02, 0, 0.45], fitHeight: 1.92 });
    placeGlb('models/hospital/anesthesia-machine.glb', { position: [1.85, 0, -0.95], rotation: [0, -Math.PI / 2, 0], fitHeight: 1.78 });
    placeGlb('models/hospital/suction-unit.glb', { position: [1.75, 0, 0.9], fitHeight: 1.08 });
    placeGlb('models/hospital/waste-bin.glb', { position: [-1.45, 0, 0.95], fitHeight: 0.58 });
    // Right-wall sculpted steel cabinets + X-ray viewer + rear wall clock (ZERO signboards!)
    for (const z of [-0.6, 0.7, 2.0]) {
      placeGlb('models/hospital/steel-cabinet.glb', { position: [OR_ROOM.maxX - 0.3, 0, z], rotation: [0, -Math.PI / 2, 0], fitHeight: 1.94 });
    }
    placeGlb('models/hospital/xray-viewer.glb', { position: [OR_ROOM.maxX - 0.05, 1.35, -2.0], rotation: [0, -Math.PI / 2, 0], fitWidth: 1.24, castShadow: false });
    placeGlb('models/hospital/wall-clock.glb', { position: [CX, 2.28, OR_ROOM.maxZ - 0.05], rotation: [0, Math.PI, 0], fitWidth: 0.34, castShadow: false });

    // Interactive surgical skin canvas patch flush inside patient-draped.glb's fenestration window
    const skinCanvas = document.createElement('canvas');
    skinCanvas.width = CANVAS_W;
    skinCanvas.height = CANVAS_H;
    const skinCtx = skinCanvas.getContext('2d')!;
    const skinTexture = new THREE.CanvasTexture(skinCanvas);
    skinTexture.colorSpace = THREE.SRGBColorSpace;
    skinTexture.anisotropy = 8;

    const skinState = createInitialSkinState();
    const redrawSkin = () => {
      const st = SURGERY_STEPS[propsRef.current.stepIndex]?.id;
      drawSurgicalSkin(skinCtx, skinState, st);
      skinTexture.needsUpdate = true;
    };
    redrawSkin();

    const siteMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SITE.width, SITE.height),
      new THREE.MeshStandardMaterial({ map: skinTexture, roughness: 0.58, metalness: 0.02 })
    );
    siteMesh.name = 'surgical-site';
    siteMesh.position.copy(SITE.center);
    siteMesh.rotation.x = -Math.PI / 2;
    siteMesh.receiveShadow = true;
    scene.add(siteMesh);

    // 3D Exposed Epidermoid Cyst (visible during 'remove' step, dragged upward smoothly with forceps)
    const cystBase = siteToWorld({ x: 0, y: 0 }, 0.004);
    const cystGeo = new THREE.SphereGeometry(CYST_RADIUS, 28, 20);
    const cystMat = new THREE.MeshStandardMaterial({
      color: '#f1dfb0',
      roughness: 0.32,
      metalness: 0.04,
      emissive: '#3d2a05',
      emissiveIntensity: 0.18,
    });
    const cystMesh = new THREE.Mesh(cystGeo, cystMat);
    cystMesh.name = 'exposed-cyst';
    cystMesh.position.copy(cystBase);
    cystMesh.scale.set(1, 0.56, 1);
    cystMesh.castShadow = true;
    cystMesh.visible = false;
    scene.add(cystMesh);

    // Subtle glowing sterile ring around the exposed cyst during extraction
    const cystRing = new THREE.Mesh(
      new THREE.RingGeometry(0.021, 0.025, 32),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    cystRing.rotation.x = -Math.PI / 2;
    cystRing.position.copy(siteToWorld({ x: 0, y: 0 }, 0.003));
    cystRing.visible = false;
    scene.add(cystRing);

    // 7 Clickable Blender Surgical Instruments laid out cleanly on the Mayo stand
    const trayGroup = new THREE.Group();
    trayGroup.position.set(0.05, TABLE_TOP + 0.082, -0.62);
    scene.add(trayGroup);

    const trayHitMeshes: THREE.Mesh[] = [];
    const trayHighlights = new Map<SurgicalToolId, THREE.MeshBasicMaterial>();
    const toolCursorModels = new Map<SurgicalToolId, THREE.Object3D>();
    const cursorRoot = new THREE.Group();
    cursorRoot.visible = false;
    scene.add(cursorRoot);

    const cursorInner = new THREE.Group();
    cursorRoot.add(cursorInner);

    TOOL_ORDER.forEach((toolId, i) => {
      const slot = new THREE.Group();
      const x = -0.285 + i * 0.095;
      slot.position.set(x, 0, 0.06);
      trayGroup.add(slot);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.086, 0.048, 0.21),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, 0.015, -0.07);
      hit.userData.trayToolId = toolId;
      slot.add(hit);
      trayHitMeshes.push(hit);

      const hiMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const hiMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.19), hiMat);
      hiMesh.rotation.x = -Math.PI / 2;
      hiMesh.position.set(0, 0.002, -0.07);
      slot.add(hiMesh);
      trayHighlights.set(toolId, hiMat);

      const modelHolder = new THREE.Group();
      if (toolId === 'gauze') {
        modelHolder.position.set(0, 0.001, -0.07);
      } else {
        modelHolder.rotation.set(-Math.PI / 2, 0, 0);
        modelHolder.position.set(0, 0.009, 0.01);
      }
      slot.add(modelHolder);

      gltfLoader.load(
        `${baseUrl}${TOOL_META[toolId].model}`,
        (gltf) => {
          if (disposed) return;
          const onTray = gltf.scene.clone(true);
          onTray.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
          modelHolder.add(onTray);

          const forCursor = gltf.scene.clone(true);
          forCursor.visible = false;
          forCursor.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) m.castShadow = true;
          });
          cursorInner.add(forCursor);
          toolCursorModels.set(toolId, forCursor);
        },
        undefined,
        (err) => console.warn('[doctor-or] tool failed to load', toolId, err)
      );
    });

    // Blood droplet instanced particle system
    const MAX_DROPS = 260;
    const dropGeo = new THREE.SphereGeometry(0.0036, 8, 6);
    const dropMat = new THREE.MeshStandardMaterial({ color: '#8f0a12', roughness: 0.16, metalness: 0.08 });
    const dropInstanced = new THREE.InstancedMesh(dropGeo, dropMat, MAX_DROPS);
    dropInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dropInstanced.frustumCulled = false;
    scene.add(dropInstanced);

    const drops: BloodDrop[] = [];
    const dummy = new THREE.Object3D();
    const spawnBlood = (origin: THREE.Vector3, count: number) => {
      for (let i = 0; i < count; i++) {
        if (drops.length >= MAX_DROPS) drops.shift();
        const a = Math.random() * Math.PI * 2;
        const sp = 0.08 + Math.random() * 0.22;
        drops.push({
          pos: origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.008, 0.004, (Math.random() - 0.5) * 0.008)),
          vel: new THREE.Vector3(Math.cos(a) * sp, 0.14 + Math.random() * 0.24, Math.sin(a) * sp),
          life: 0,
          maxLife: 0.42 + Math.random() * 0.35,
        });
      }
    };

    const addBloodPool = (p: SitePoint, r = 0.018) => {
      const existing = skinState.bloodPools.find((b) => distSite(b.p, p) < 0.022);
      if (existing) {
        existing.r = Math.min(0.042, existing.r + 0.004);
        existing.alpha = Math.min(0.92, existing.alpha + 0.22);
      } else {
        skinState.bloodPools.push({ p: { ...p }, r, alpha: 0.55 });
      }
      redrawSkin();
    };

    // Per-step tactile interaction state
    const interaction = {
      mode: null as null | 'drag' | 'inject' | 'haemostasis' | 'extract' | 'suture',
      stepId: null as string | null,
      points: null as SitePoint[] | null,
      strayed: false,
      tooFast: false,
      speedRef: null as { p: SitePoint; t: number } | null,
      lastBloodAt: null as SitePoint | null,
      hits: GUIDE_SAMPLES.map(() => false),
      // Hold-to-infiltrate anaesthetic
      injectIdx: -1,
      injectElapsed: 0,
      // Active gauze haemostasis
      haemostasisAccum: 0,
      haemostasisBlots: 0,
      // Smooth upward cyst traction
      extractStartY: 0,
      extractLastY: 0,
      extractLastTime: 0,
      extractProgress: 0,
      extractTension: 0,
      extractDone: false,
      // Drag-across suture
      sutureIdx: -1,
      sutureStart: null as SitePoint | null,
    };

    stepSyncRef.current = (idx: number) => {
      const incIdx = SURGERY_STEPS.findIndex((s) => s.id === 'incision');
      const remIdx = SURGERY_STEPS.findIndex((s) => s.id === 'remove');
      skinState.opened = idx > incIdx;
      skinState.cystExtracted = idx > remIdx;
      interaction.hits = GUIDE_SAMPLES.map(() => false);
      if (idx === remIdx && skinState.bloodPools.length === 0) {
        skinState.bloodPools.push({ p: { x: 0.015, y: 0.008 }, r: 0.022, alpha: 0.52 });
      }
      cystMesh.visible = idx === remIdx && !interaction.extractDone;
      cystRing.visible = idx === remIdx && !interaction.extractDone;
      redrawSkin();
    };

    const toSite = (uv: THREE.Vector2): SitePoint => ({
      x: (uv.x - 0.5) * SITE.width,
      y: (uv.y - 0.5) * SITE.height,
    });

    const nearestTarget = (p: SitePoint, pts: SitePoint[], tol = TARGET_TOL) => {
      let best = -1;
      let bestD = Infinity;
      pts.forEach((q, i) => {
        const d = distSite(p, q);
        if (d < bestD) {
          best = i;
          bestD = d;
        }
      });
      return bestD <= tol ? best : -1;
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let hoveredTrayTool: SurgicalToolId | null = null;
    let lastSitePoint: SitePoint | null = null;
    let lastHitWorld: THREE.Vector3 | null = null;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handleDragSite = (p: SitePoint, world: THREE.Vector3) => {
      const pr = propsRef.current;
      const step = SURGERY_STEPS[pr.stepIndex];
      if (!step || interaction.stepId !== step.id) return;

      if (step.id === 'scrub') {
        const last = skinState.scrubDabs[skinState.scrubDabs.length - 1];
        if (last && distSite(last, p) < 0.004) return;
        skinState.scrubDabs.push(p);
        for (let r = 0; r < SCRUB_ROWS; r++) {
          for (let c = 0; c < SCRUB_COLS; c++) {
            const cell = {
              x: SCRUB_AREA.minX + (c + 0.5) * SCRUB_AREA.cell,
              y: SCRUB_AREA.minY + (r + 0.5) * SCRUB_AREA.cell,
            };
            if (distSite(cell, p) <= SCRUB_DAB_RADIUS) skinState.scrubCells.add(r * SCRUB_COLS + c);
          }
        }
        clinicalSfx.dab();
        redrawSkin();
        pr.onUpdateMetrics({ coverage: skinState.scrubCells.size / (SCRUB_COLS * SCRUB_ROWS) });
        return;
      }

      if (!interaction.points) {
        interaction.points = [];
        (step.id === 'mark' ? skinState.markStrokes : skinState.cutStrokes).push(interaction.points);
      }
      const prev = interaction.points[interaction.points.length - 1];
      if (prev && distSite(prev, p) < 0.0015) return;
      interaction.points.push(p);

      const off = distToGuide(p);
      if (step.id === 'mark' && off > MARK_STRAY && !interaction.strayed) {
        interaction.strayed = true;
        pr.onMistake('Skin marker strayed off the elliptical guide', 2);
      }
      if (step.id === 'incision') {
        const now = performance.now();
        if (!interaction.speedRef) interaction.speedRef = { p, t: now };
        else if (now - interaction.speedRef.t >= 80) {
          const speed = distSite(p, interaction.speedRef.p) / ((now - interaction.speedRef.t) / 1000);
          interaction.speedRef = { p, t: now };
          if (speed > CUT_MAX_SPEED && !interaction.tooFast) {
            interaction.tooFast = true;
            pr.onMistake('Incising too rapidly — tissue tearing', 5, 28);
            spawnBlood(world, 12);
            addBloodPool(p, 0.022);
          }
        }
        if (off > CUT_STRAY && !interaction.strayed) {
          interaction.strayed = true;
          pr.onMistake('Scalpel drifted off the marked line — small vessel nicked', 8, 55);
          spawnBlood(world, 20);
          addBloodPool(p, 0.028);
        }
        if (!interaction.lastBloodAt || distSite(interaction.lastBloodAt, p) > 0.013) {
          interaction.lastBloodAt = p;
          spawnBlood(world, 3);
          addBloodPool(p, 0.014);
        }
      }

      GUIDE_SAMPLES.forEach((q, i) => {
        if (!interaction.hits[i] && distSite(q, p) <= HIT_TOL) interaction.hits[i] = true;
      });
      redrawSkin();
      pr.onUpdateMetrics({ coverage: interaction.hits.filter(Boolean).length / interaction.hits.length });
    };

    const endInteraction = () => {
      const pr = propsRef.current;
      if (interaction.mode === 'inject' && interaction.injectIdx >= 0) {
        if (interaction.injectElapsed < INJECT_HOLD_SECONDS) {
          pr.onNotify('Hold down slightly longer until the anaesthetic wheal completes.', 'info');
        }
        skinState.injectingIndex = null;
        skinState.injectingProgress = 0;
        redrawSkin();
      }
      if (interaction.mode === 'extract') {
        if (!interaction.extractDone) {
          cystMesh.position.copy(cystBase);
          cystMesh.scale.set(1, 0.56, 1);
          pr.onTractionState?.(null);
          pr.onNotify('Keep dragging smoothly upward until the cyst lifts free.', 'info');
        }
      }
      if (interaction.mode === 'suture') {
        skinState.activeSutureDrag = null;
        redrawSkin();
      }
      interaction.mode = null;
      interaction.stepId = null;
      interaction.points = null;
      interaction.strayed = false;
      interaction.tooFast = false;
      interaction.speedRef = null;
      interaction.injectIdx = -1;
      interaction.injectElapsed = 0;
      interaction.sutureIdx = -1;
      interaction.sutureStart = null;
      controls.enabled = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      clinicalSfx.unlock();
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const pr = propsRef.current;

      // 1. Check clickable Mayo tray instruments first
      const trayHits = raycaster.intersectObjects(trayHitMeshes, false);
      if (trayHits.length > 0) {
        const toolId = trayHits[0].object.userData.trayToolId as SurgicalToolId | undefined;
        if (toolId) {
          clinicalSfx.click();
          pr.onSelectTool(toolId);
          return;
        }
      }

      const step = SURGERY_STEPS[pr.stepIndex];
      if (!step) return;

      // 2. Check exposed cyst grab during extraction step
      if (step.id === 'remove' && cystMesh.visible) {
        const cystHit = raycaster.intersectObject(cystMesh, false)[0];
        if (cystHit) {
          if (!pr.activeTool) {
            pr.onNotify('Pick tissue forceps (key 5) from the Mayo tray first.', 'info');
            return;
          }
          if (pr.activeTool === 'gauze') {
            // Allow active gauze haemostasis near cyst
            interaction.mode = 'haemostasis';
            controls.enabled = false;
            return;
          }
          if (pr.activeTool !== 'forceps') {
            pr.onMistake('Use tissue forceps to grasp and extract the cyst sac.', 5, 18);
            spawnBlood(cystHit.point, 10);
            return;
          }
          clinicalSfx.click();
          interaction.mode = 'extract';
          interaction.stepId = 'remove';
          interaction.extractStartY = e.clientY;
          interaction.extractLastY = e.clientY;
          interaction.extractLastTime = performance.now();
          interaction.extractProgress = 0;
          interaction.extractTension = 0.25;
          controls.enabled = false;
          pr.onTractionState?.({ active: true, progress: 0, tension: 0.25 });
          return;
        }
      }

      // 3. Check surgical skin site interaction
      const siteHit = raycaster.intersectObject(siteMesh, false)[0];
      if (!siteHit || !siteHit.uv) return;
      const p = toSite(siteHit.uv);
      lastSitePoint = p;
      lastHitWorld = siteHit.point.clone();

      if (!pr.activeTool) {
        pr.onNotify('Select an instrument from the Mayo tray or press keys 1–7.', 'info');
        return;
      }

      // Active Gauze Haemostasis allowed ANYTIME during bleeding steps (incision / remove / suture)!
      if (
        pr.activeTool === 'gauze' &&
        (step.id === 'incision' || step.id === 'remove' || step.id === 'suture')
      ) {
        interaction.mode = 'haemostasis';
        interaction.stepId = step.id;
        interaction.haemostasisAccum = 0;
        controls.enabled = false;
        clinicalSfx.dab();
        return;
      }

      if (pr.activeTool !== step.tool) {
        pr.onMistake(
          `Wrong instrument: ${TOOL_META[pr.activeTool].name} is not for "${step.title}".`,
          5
        );
        return;
      }

      switch (step.id) {
        case 'scrub':
        case 'mark':
        case 'incision':
          interaction.mode = 'drag';
          interaction.stepId = step.id;
          controls.enabled = false;
          handleDragSite(p, siteHit.point);
          return;

        case 'anesthesia': {
          const i = nearestTarget(p, ANESTHESIA_POINTS);
          if (i < 0) {
            pr.onNotify('Position the needle inside one of the 4 blue perimeter rings.', 'info');
            return;
          }
          if (skinState.injected.has(i)) return;
          interaction.mode = 'inject';
          interaction.stepId = 'anesthesia';
          interaction.injectIdx = i;
          interaction.injectElapsed = 0;
          skinState.injectingIndex = i;
          skinState.injectingProgress = 0.05;
          controls.enabled = false;
          clinicalSfx.click();
          redrawSkin();
          return;
        }

        case 'suture': {
          const i = nearestTarget(p, SUTURE_POINTS, 0.017);
          if (i < 0) {
            pr.onNotify('Place the needle holder on the active glowing blue stitch ring.', 'info');
            return;
          }
          if (i < skinState.stitches) return;
          if (i > skinState.stitches) {
            pr.onMistake('Place interrupted sutures sequentially from left to right.', 3);
            return;
          }
          interaction.mode = 'suture';
          interaction.stepId = 'suture';
          interaction.sutureIdx = i;
          interaction.sutureStart = p;
          skinState.activeSutureDrag = { index: i, from: p, to: p };
          controls.enabled = false;
          clinicalSfx.click();
          redrawSkin();
          return;
        }

        case 'bandage':
          if (distSite(p, { x: 0, y: 0 }) > 0.065) {
            pr.onNotify('Center the sterile gauze squarely over the closed incision.', 'info');
            return;
          }
          skinState.bandaged = true;
          clinicalSfx.success();
          redrawSkin();
          pr.onUpdateMetrics({ bandaged: true });
          return;

        case 'remove':
          pr.onNotify('Grasp the raised cream cyst directly with the forceps and lift upward.', 'info');
          return;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const pr = propsRef.current;

      // Hover state on Mayo tray
      const trayHits = raycaster.intersectObjects(trayHitMeshes, false);
      hoveredTrayTool = (trayHits[0]?.object.userData.trayToolId as SurgicalToolId) ?? null;
      renderer.domElement.style.cursor = hoveredTrayTool
        ? 'pointer'
        : pr.activeTool
          ? 'none'
          : 'grab';

      // Smooth upward cyst extraction drag
      if (interaction.mode === 'extract' && !interaction.extractDone) {
        const now = performance.now();
        const dt = Math.max(0.016, (now - interaction.extractLastTime) / 1000);
        const dyPx = interaction.extractLastY - e.clientY; // positive when dragging UP
        interaction.extractLastY = e.clientY;
        interaction.extractLastTime = now;

        const upwardPx = Math.max(0, interaction.extractStartY - e.clientY);
        const velPxPerSec = dyPx / dt;
        // Yanking wildly (> 780 px/s) causes capsule strain / bleeding!
        if (velPxPerSec > 780 && interaction.extractTension < 0.9) {
          interaction.extractTension = 1;
          pr.onMistake('Pulled too abruptly — slow, steady upward traction keeps the cyst intact.', 5, 25);
          spawnBlood(cystMesh.position, 14);
          addBloodPool({ x: 0, y: 0 }, 0.025);
        } else {
          interaction.extractTension = Math.max(0.2, interaction.extractTension * 0.92 + (Math.abs(velPxPerSec) / 900) * 0.25);
        }

        const progress = Math.min(1, upwardPx / 135);
        interaction.extractProgress = progress;
        cystMesh.position.y = cystBase.y + progress * 0.11;
        cystMesh.scale.set(1 - progress * 0.12, 0.56 + progress * 0.44, 1 - progress * 0.12);
        pr.onTractionState?.({ active: true, progress, tension: Math.min(1, interaction.extractTension) });

        if (progress >= 1) {
          interaction.extractDone = true;
          cystMesh.visible = false;
          cystRing.visible = false;
          skinState.cystExtracted = true;
          clinicalSfx.success();
          spawnBlood(cystBase, 7);
          redrawSkin();
          pr.onTractionState?.(null);
          pr.onUpdateMetrics({ removed: true });
          endInteraction();
        }
        return;
      }

      // Raycast onto surgical site / patient for tool cursor + active strokes
      const siteHit = raycaster.intersectObject(siteMesh, false)[0];
      if (siteHit && siteHit.uv) {
        const p = toSite(siteHit.uv);
        lastSitePoint = p;
        lastHitWorld = siteHit.point.clone();

        if (interaction.mode === 'drag') {
          handleDragSite(p, siteHit.point);
        } else if (interaction.mode === 'suture' && interaction.sutureStart) {
          skinState.activeSutureDrag = { index: interaction.sutureIdx, from: interaction.sutureStart, to: p };
          redrawSkin();
          // Require dragging across the wound margin (>= 1.4 cm stroke across target) to tighten stitch
          if (distSite(interaction.sutureStart, p) >= 0.014) {
            skinState.stitches = Math.max(skinState.stitches, interaction.sutureIdx + 1);
            skinState.activeSutureDrag = null;
            interaction.mode = null;
            controls.enabled = true;
            clinicalSfx.click();
            redrawSkin();
            pr.onUpdateMetrics({ stitched: skinState.stitches });
          }
        }
      } else {
        lastSitePoint = null;
        const hits = raycaster.intersectObjects([floorMesh, ...loadedGroups], true);
        lastHitWorld = hits[0]?.point.clone() ?? null;
      }
    };

    const onPointerUp = () => endInteraction();

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 1280;
      const h = Math.max(1, container.clientHeight || 720);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Expose inspection hook for visual QA / debugging
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__doctorOR = {
        camera,
        controls,
        scene,
      };
    }

    // Main render + real-time tactile hold animation loop
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pr = propsRef.current;

      controls.update();

      // Hold-to-infiltrate lignocaine wheal progression
      if (interaction.mode === 'inject' && interaction.injectIdx >= 0) {
        interaction.injectElapsed += dt;
        const pct = Math.min(1, interaction.injectElapsed / INJECT_HOLD_SECONDS);
        skinState.injectingProgress = pct;
        redrawSkin();
        if (pct >= 1) {
          skinState.injected.add(interaction.injectIdx);
          skinState.injectingIndex = null;
          skinState.injectingProgress = 0;
          interaction.injectIdx = -1;
          interaction.mode = null;
          controls.enabled = true;
          clinicalSfx.success();
          redrawSkin();
          pr.onUpdateMetrics({ injections: skinState.injected.size });
        }
      }

      // Active sterile gauze haemostasis blotting while holding on pooled blood
      if (interaction.mode === 'haemostasis' && lastSitePoint) {
        interaction.haemostasisAccum += dt;
        let blotted = false;
        for (const pool of skinState.bloodPools) {
          if (distSite(pool.p, lastSitePoint) < 0.048 && pool.alpha > 0.04) {
            pool.alpha = Math.max(0, pool.alpha - dt * 1.15);
            blotted = true;
          }
        }
        if (blotted) {
          redrawSkin();
        }
        if (interaction.haemostasisAccum >= 0.45) {
          interaction.haemostasisAccum = 0;
          interaction.haemostasisBlots += 1;
          pr.onHaemostasis(0.85);
          pr.onUpdateMetrics({ haemostasisBlots: interaction.haemostasisBlots });
          pr.onNotify('Gauze pressure applied — bleeding slowed.', 'good');
        }
      }

      // Gentle pulse on exposed cyst & ring when waiting for forceps extraction
      if (cystMesh.visible && interaction.mode !== 'extract') {
        const pulse = 1 + Math.sin(now / 260) * 0.045;
        cystMesh.scale.set(pulse, pulse * 0.56, pulse);
        (cystRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(now / 220);
      }

      // Update Mayo tray highlights
      const suggested = pr.hintsEnabled ? SURGERY_STEPS[pr.stepIndex]?.tool : null;
      for (const id of TOOL_ORDER) {
        const mat = trayHighlights.get(id);
        if (!mat) continue;
        if (id === pr.activeTool) {
          mat.color.set('#10b981');
          mat.opacity = 0.34;
        } else if (id === hoveredTrayTool) {
          mat.color.set('#ffffff');
          mat.opacity = 0.28;
        } else if (id === suggested) {
          mat.color.set('#38bdf8');
          mat.opacity = 0.16 + 0.12 * Math.sin(now / 240);
        } else {
          mat.opacity = 0;
        }
      }

      // Update 3D tool cursor tracking the surgeon's pointer
      if (pr.activeTool && lastHitWorld) {
        cursorRoot.visible = true;
        cursorRoot.position.copy(lastHitWorld);
        cursorRoot.position.y += 0.002;
        if (interaction.mode === 'extract') {
          cursorRoot.position.copy(cystMesh.position);
          cursorRoot.position.y += 0.008;
        }
        if (pr.activeTool === 'gauze') {
          cursorInner.rotation.set(0, 0, 0);
          cursorInner.position.y = interaction.mode === 'haemostasis' ? -0.003 : 0.002;
        } else {
          cursorInner.rotation.set(0.42, 0, -0.34);
          cursorInner.position.y =
            interaction.mode === 'inject' ? -0.006 * Math.sin(Math.min(1, interaction.injectElapsed / INJECT_HOLD_SECONDS) * Math.PI) : 0;
        }
        for (const [id, obj] of toolCursorModels) {
          obj.visible = id === pr.activeTool;
        }
      } else {
        cursorRoot.visible = false;
      }

      // Update instanced blood droplet physics
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          drops.splice(i, 1);
          continue;
        }
        d.vel.y -= 1.8 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < SITE.center.y) {
          d.pos.y = SITE.center.y;
          d.vel.multiplyScalar(0.15);
        }
      }
      for (let i = 0; i < MAX_DROPS; i++) {
        if (i < drops.length) {
          const d = drops[i];
          const fade = Math.max(0.05, 1 - d.life / d.maxLife);
          dummy.position.copy(d.pos);
          dummy.scale.setScalar(fade);
        } else {
          dummy.position.set(0, -100, 0);
          dummy.scale.setScalar(0.0001);
        }
        dummy.updateMatrix();
        dropInstanced.setMatrixAt(i, dummy.matrix);
      }
      dropInstanced.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      envRT?.dispose();
      pmrem.dispose();
      skinTexture.dispose();
      dropGeo.dispose();
      dropMat.dispose();
      cystGeo.dispose();
      cystMat.dispose();
      renderer.dispose();
    };
  }, [runId]);

  return <div ref={containerRef} className="w-full h-full relative select-none" />;
}
