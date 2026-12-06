import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  LaptopState,
  NpcAction,
  NpcEmotion,
  RoleType,
  SceneCharacterId,
  SlideItem,
  ViewMode,
} from '../types/simulation';
import { getActiveCharacterList } from '../logic/simulationRules';
import { CARRY_RADIUS, createOfficeCollision, GESTURE_RADIUS, WALK_RADIUS, type Point } from './officeCollision';
import {
  buildCharacterRig,
  buildPlayerAvatarRig,
  updateCharacterRig,
  updatePlayerAvatarRig,
  type CharacterRig,
} from './characterBuilder';
import { buildOfficeEnvironment, OFFICE_WAYPOINTS } from './officeBuilder';
import { avatarIds, loadApprovedAvatar } from './approvedAvatar';
import { voiceEngine } from '../audio/voiceEngine';
import {
  drawPcMonitorScreen,
  drawSlideToCanvas,
  type PcScreenRenderState,
} from './textures';

export interface SceneCharacterDirective {
  location: 'office' | 'desk' | 'visitor_chair' | 'standby' | 'meeting' | 'hidden';
  action: NpcAction;
  emotion: NpcEmotion;
  isSpeaking: boolean;
  motion?: string;
}

export type SceneInteractTarget =
  | 'pc_desk'
  | 'pc_colleague'
  | 'desk_dock'
  | 'meeting_hdmi'
  | 'handbook'
  | 'phone'
  | 'mobile_phone'
  | 'meeting'
  | SceneCharacterId;

interface OfficeViewportProps {
  role: RoleType;
  cameraPreset: CameraPreset;
  viewMode: ViewMode;
  controlsLocked: boolean;
  characterDirectives: Record<SceneCharacterId, SceneCharacterDirective>;
  phoneActive: boolean;
  slides: SlideItem[];
  activeSlideIndex: number;
  deskPcScreen: PcScreenRenderState;
  sidePcScreen: PcScreenRenderState;
  laptopState: LaptopState;
  onSelectObject: (target: SceneInteractTarget) => void;
  onWalkIntoMeeting: () => void;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; look: [number, number, number] }> = {
  desk: { pos: [0, 1.52, 2.55], look: [0, 1.15, -1.8] },
  visitor: { pos: [0.05, 1.46, 2.3], look: [0.15, 1.24, -0.15] },
  pc: { pos: [-0.24, 1.12, 1.66], look: [-0.24, 1.06, 1.13] },
  phone: { pos: [0.42, 1.2, 1.94], look: [0.56, 0.84, 1.43] },
  meeting: { pos: [-6.3, 1.6, -2.55], look: [-6.3, 1.48, -7.2] },
};

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function OfficeViewport({
  role,
  cameraPreset,
  viewMode,
  controlsLocked,
  characterDirectives,
  phoneActive,
  slides,
  activeSlideIndex,
  deskPcScreen,
  sidePcScreen,
  laptopState,
  onSelectObject,
  onWalkIntoMeeting,
}: OfficeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoverTip, setHoverTip] = useState<{ label: string; x: number; y: number } | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  // Refs synced from React props so WebGLRenderer mounts once and never tears down on UI updates
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const controlsLockedRef = useRef<boolean>(controlsLocked);
  const directivesRef = useRef(characterDirectives);
  const phoneActiveRef = useRef(phoneActive);
  const laptopStateRef = useRef<LaptopState>(laptopState);
  const onSelectRef = useRef(onSelectObject);
  const onWalkIntoMeetingRef = useRef(onWalkIntoMeeting);
  const slideCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const slideTexRef = useRef<THREE.CanvasTexture | null>(null);
  const deskMonRef = useRef<{
    canvas: HTMLCanvasElement;
    tex: THREE.CanvasTexture;
    mat: THREE.MeshStandardMaterial;
  } | null>(null);
  const sideMonRef = useRef<{
    canvas: HTMLCanvasElement;
    tex: THREE.CanvasTexture;
    mat: THREE.MeshStandardMaterial;
  } | null>(null);

  presetRef.current = cameraPreset;
  viewModeRef.current = viewMode;
  controlsLockedRef.current = controlsLocked;
  directivesRef.current = characterDirectives;
  phoneActiveRef.current = phoneActive;
  laptopStateRef.current = laptopState;
  onSelectRef.current = onSelectObject;
  onWalkIntoMeetingRef.current = onWalkIntoMeeting;

  // Live update 3D Meeting Room CanvasTexture whenever slides or laptop HDMI connection change
  useEffect(() => {
    if (slideCanvasRef.current && slideTexRef.current) {
      drawSlideToCanvas(
        slideCanvasRef.current,
        slides,
        activeSlideIndex,
        role,
        laptopState === 'meeting_table'
      );
      slideTexRef.current.needsUpdate = true;
    }
  }, [slides, activeSlideIndex, role, laptopState]);

  // Live mirror Desk PC screen state (Off -> Lock Screen -> Active Windows App)
  useEffect(() => {
    const mon = deskMonRef.current;
    if (mon) {
      drawPcMonitorScreen(mon.canvas, deskPcScreen);
      mon.tex.needsUpdate = true;
      mon.mat.emissiveIntensity = deskPcScreen.poweredOn ? 0.34 : 0.04;
    }
  }, [deskPcScreen]);

  // Live mirror Side PC screen state
  useEffect(() => {
    const mon = sideMonRef.current;
    if (mon) {
      drawPcMonitorScreen(mon.canvas, sidePcScreen);
      mon.tex.needsUpdate = true;
      mon.mat.emissiveIntensity = sidePcScreen.poweredOn ? 0.3 : 0.04;
    }
  }, [sidePcScreen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9edf2);
    scene.fog = new THREE.Fog(0xe9edf2, 16, 32);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      60
    );
    const initCam = CAMERA_PRESETS[presetRef.current];
    camera.position.set(...initCam.pos);
    const currentLook = new THREE.Vector3(...initCam.look);
    camera.lookAt(currentLook);

    // Build 3D office architecture & interactive objects
    const office = buildOfficeEnvironment(scene, renderer, role, isSoftwareGl);
    const collision = createOfficeCollision(scene);
    slideCanvasRef.current = office.slideCanvas;
    slideTexRef.current = office.slideTexture;
    drawSlideToCanvas(
      office.slideCanvas,
      slides,
      activeSlideIndex,
      role,
      laptopStateRef.current === 'meeting_table'
    );
    office.slideTexture.needsUpdate = true;

    deskMonRef.current = {
      canvas: office.deskMonitorCanvas,
      tex: office.deskMonitorTexture,
      mat: office.deskMonitorMat,
    };
    sideMonRef.current = {
      canvas: office.sideMonitorCanvas,
      tex: office.sideMonitorTexture,
      mat: office.sideMonitorMat,
    };
    drawPcMonitorScreen(office.deskMonitorCanvas, deskPcScreen);
    office.deskMonitorTexture.needsUpdate = true;
    office.deskMonitorMat.emissiveIntensity = deskPcScreen.poweredOn ? 0.34 : 0.04;
    drawPcMonitorScreen(office.sideMonitorCanvas, sidePcScreen);
    office.sideMonitorTexture.needsUpdate = true;
    office.sideMonitorMat.emissiveIntensity = sidePcScreen.poweredOn ? 0.3 : 0.04;

    // Build Player Avatar for 3rd-person view + sleek carried laptop mesh
    const playerRig = buildPlayerAvatarRig(office.contactShadowTex);
    const carriedLaptopGeo = new THREE.BoxGeometry(0.36, 0.025, 0.25);
    const carriedLaptopMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.72,
    });
    const carriedLaptopMesh = new THREE.Mesh(carriedLaptopGeo, carriedLaptopMat);
    carriedLaptopMesh.position.set(0.24, 1.02, -0.22);
    carriedLaptopMesh.rotation.set(0.18, 0.15, -0.1);
    carriedLaptopMesh.visible = false;
    playerRig.root.add(carriedLaptopMesh);

    const playerPos = new THREE.Vector3(0, 0, 2.55);
    playerPos.y = collision.floorY(playerPos, WALK_RADIUS);
    let playerYaw = 0; // 0 = facing -Z (north toward desk & reception)
    let lookPitch = -0.06;
    let wasInMeetingRoom = false;
    playerRig.root.position.copy(playerPos);
    playerRig.root.visible = viewModeRef.current === 'third';
    scene.add(playerRig.root);

    // Spawn conditional 3D NPCs for this role
    const activeIds = getActiveCharacterList(role);
    const rigs = new Map<SceneCharacterId, CharacterRig>();
    const lastLocations = new Map<SceneCharacterId, string>();
    const goals = new Map<SceneCharacterId, THREE.Vector3>();
    const retryAt = new Map<SceneCharacterId, number>();
    const gestureEnds = new Map<SceneCharacterId, number>();
    let carryingVisually = false;
    let elapsed = 0;

    function footprints(skip?: SceneCharacterId, includePlayer = true) {
      const actors = [];
      if (includePlayer) actors.push({ x: playerPos.x, z: playerPos.z, radius: carryingVisually ? CARRY_RADIUS : WALK_RADIUS });
      for (const [id, rig] of rigs) {
        if (id === skip || !rig.visibleInScene) continue;
        actors.push({
          x: rig.root.position.x, z: rig.root.position.z,
          radius: elapsed < (gestureEnds.get(id) ?? 0) ? GESTURE_RADIUS : WALK_RADIUS,
        });
      }
      return actors;
    }
    const approved = new Map<string, Awaited<ReturnType<typeof loadApprovedAvatar>>>();
    const lastSpeech = new Map<SceneCharacterId, boolean>();
    let disposed = false;

    function attachAvatar(id: string, visualId: string, rig: Pick<CharacterRig, 'root' | 'bodyPivot'>) {
      rig.bodyPivot.visible = false;
      void loadApprovedAvatar(visualId, rig.root).then((avatar) => {
        if (disposed) {
          avatar.dispose();
          return;
        }
        approved.set(id, avatar);
      }).catch((error) => console.error(`Failed to load approved avatar ${visualId}`, error));
    }

    attachAvatar('player', role === 'sales' ? 'sales' : 'product-analyst', playerRig);

    for (const id of activeIds) {
      const rig = buildCharacterRig(id, office.contactShadowTex);
      if (id === 'boss') {
        rig.root.position.copy(OFFICE_WAYPOINTS.bossOfficeStand);
        rig.facingTarget.set(6.2, 1.2, 0);
      } else if (id === 'manager') {
        rig.root.position.copy(OFFICE_WAYPOINTS.managerStart);
        rig.facingTarget.copy(OFFICE_WAYPOINTS.playerDeskHead);
      } else if (id === 'customer_handicraft' || id === 'customer_cafe') {
        rig.root.position.copy(OFFICE_WAYPOINTS.receptionDoor);
        rig.visibleInScene = false;
      } else if (id === 'mock_sales') {
        rig.root.position.copy(OFFICE_WAYPOINTS.mockSalesStandby);
        rig.facingTarget.copy(OFFICE_WAYPOINTS.playerDeskHead);
      }
      const spawn = collision.nearby(rig.root.position, WALK_RADIUS, footprints())[0];
      if (spawn) rig.root.position.set(spawn.x, collision.floorY(spawn, WALK_RADIUS), spawn.z);
      else rig.visibleInScene = false;
      rig.root.visible = rig.visibleInScene;
      scene.add(rig.root);
      rigs.set(id, rig);
      attachAvatar(id, avatarIds[id], rig);
      office.interactables.push(rig.hitProxy);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Mouse look + keyboard WASD / Arrow walking
    let dragging = false;
    let pointerStartedOnCanvas = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMoved = false;
    const keysDown = new Set<string>();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastMs = 0;
    let hoveredMesh: THREE.Mesh | null = null;
    let lastHoverLabel = '';

    const setHoverEmissive = (mesh: THREE.Mesh | null, on: boolean) => {
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && mat.emissive) {
        mat.emissive.setHex(on ? 0x3b4d63 : 0x000000);
        mat.emissiveIntensity = on ? 0.5 : 0;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (controlsLockedRef.current || e.target !== renderer.domElement) return;
      dragging = true;
      pointerStartedOnCanvas = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (controlsLockedRef.current) return;

      if (dragging && (presetRef.current === 'desk' || presetRef.current === 'visitor')) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved = true;
        playerYaw -= dx * 0.0045;
        lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0022, -0.35, 0.35);
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        return;
      }

      if (e.target !== renderer.domElement) {
        if (hoveredMesh) {
          setHoverEmissive(hoveredMesh, false);
          hoveredMesh = null;
        }
        if (lastHoverLabel) {
          lastHoverLabel = '';
          setHoverTip(null);
        }
        return;
      }

      const now = performance.now();
      if (now - lastRaycastMs < 55) return;
      lastRaycastMs = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(office.interactables, false);
      const validHit = hits.find((h) => h.object.parent?.visible !== false);

      if (validHit) {
        const data = validHit.object.userData as {
          label?: string;
          highlightMesh?: THREE.Mesh;
        };
        const nextHighlight = data.highlightMesh || null;
        if (hoveredMesh !== nextHighlight) {
          setHoverEmissive(hoveredMesh, false);
          hoveredMesh = nextHighlight;
          setHoverEmissive(hoveredMesh, true);
        }
        renderer.domElement.style.cursor = 'pointer';
        const tipLabel = data.label || '';
        if (tipLabel !== lastHoverLabel) {
          lastHoverLabel = tipLabel;
          setHoverTip({ label: tipLabel, x: e.clientX, y: e.clientY });
        } else if (tipLabel) {
          setHoverTip({ label: tipLabel, x: e.clientX, y: e.clientY });
        }
      } else {
        if (hoveredMesh) {
          setHoverEmissive(hoveredMesh, false);
          hoveredMesh = null;
        }
        renderer.domElement.style.cursor = 'grab';
        if (lastHoverLabel) {
          lastHoverLabel = '';
          setHoverTip(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const startedHere = pointerStartedOnCanvas;
      const wasDrag = dragMoved;
      dragging = false;
      pointerStartedOnCanvas = false;
      if (!startedHere || wasDrag || controlsLockedRef.current || e.target !== renderer.domElement) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(office.interactables, false);
      const validHit = hits.find((h) => h.object.visible !== false && h.object.parent?.visible !== false);
      if (validHit) {
        const data = validHit.object.userData as {
          interactType?:
            | 'pc_desk'
            | 'pc_colleague'
            | 'desk_dock'
            | 'meeting_hdmi'
            | 'handbook'
            | 'phone'
            | 'mobile_phone'
            | 'meeting'
            | 'character';
          characterId?: SceneCharacterId;
        };
        if (
          data.interactType === 'pc_desk' ||
          data.interactType === 'pc_colleague' ||
          data.interactType === 'desk_dock' ||
          data.interactType === 'meeting_hdmi' ||
          data.interactType === 'handbook' ||
          data.interactType === 'phone' ||
          data.interactType === 'mobile_phone' ||
          data.interactType === 'meeting'
        ) {
          onSelectRef.current(data.interactType);
        } else if (data.interactType === 'character' && data.characterId) {
          onSelectRef.current(data.characterId);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        controlsLockedRef.current ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      keysDown.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };
    const onBlur = () => {
      keysDown.clear();
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const targetCamPos = new THREE.Vector3();
    const targetLookPos = new THREE.Vector3();
    const playerHeadPos = new THREE.Vector3();

    const syncCharacterTargets = () => {
      const dirs = directivesRef.current;
      rigs.forEach((rig, id) => {
        const d = dirs[id];
        if (!d) return;
        rig.action = d.action;
        rig.emotion = d.emotion;
        rig.isSpeaking = d.isSpeaking;

        if (d.location === 'hidden') {
          rig.visibleInScene = false;
          rig.root.visible = false;
          rig.waypoints = [];
          lastLocations.delete(id);
          goals.delete(id);
          return;
        }

        if (lastLocations.get(id) === d.location) return;
        if (!rig.visibleInScene) {
          const arrival = collision.nearby(rig.root.position, WALK_RADIUS, footprints(id))[0];
          if (!arrival) return;
          rig.root.position.set(arrival.x, collision.floorY(arrival, WALK_RADIUS), arrival.z);
          rig.visibleInScene = true;
        }
        lastLocations.set(id, d.location);
        rig.waypoints = [];
        retryAt.delete(id);

        const points = OFFICE_WAYPOINTS;
        const meeting = d.location === 'meeting';
        const visitingDesk = d.location === 'desk' || d.location === 'visitor_chair';
        const destination = id === 'boss'
          ? meeting ? points.meetingBossStand : visitingDesk ? points.bossDeskVisit : points.bossOfficeStand
          : id === 'manager'
            ? meeting ? points.meetingManagerStand : visitingDesk ? points.managerDeskVisit : points.managerStandby
            : visitingDesk ? points.visitorChairStand : id === 'mock_sales' ? points.mockSalesStandby : points.receptionDoor;
        goals.set(id, destination);
        rig.facingTarget.copy(meeting ? points.playerMeetingHead : points.playerDeskHead);
        if (id === 'boss' && d.location === 'office') rig.facingTarget.set(6.2, 1.2, -5.4);
      });
    };

    let frameId = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    let lastRoomZone: 'open' | 'meeting' = presetRef.current === 'meeting' ? 'meeting' : 'open';

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const currentPreset = presetRef.current;
      const currentViewMode = viewModeRef.current;
      syncCharacterTargets();
      carryingVisually = laptopStateRef.current === 'carrying' &&
        (carryingVisually || collision.fits(playerPos, CARRY_RADIUS, footprints(undefined, false)));
      const radius = carryingVisually ? CARRY_RADIUS : WALK_RADIUS;

      // Clean room transition when entering or leaving Meeting Room
      const nextRoomZone = currentPreset === 'meeting' ? 'meeting' : 'open';
      if (nextRoomZone !== lastRoomZone) {
        lastRoomZone = nextRoomZone;
        if (nextRoomZone === 'meeting') {
          const spot = collision.nearby({ x: -6.3, z: -2.65 }, radius, footprints(undefined, false))[0];
          if (spot) playerPos.set(spot.x, collision.floorY(spot, radius), spot.z);
          playerYaw = 0;
          wasInMeetingRoom = true;
          const cutPreset = CAMERA_PRESETS.meeting;
          camera.position.set(...cutPreset.pos);
          currentLook.set(...cutPreset.look);
        } else {
          const spot = collision.nearby({ x: 0, z: 2.55 }, radius, footprints(undefined, false))[0];
          if (spot) playerPos.set(spot.x, collision.floorY(spot, radius), spot.z);
          playerYaw = 0;
          lookPitch = -0.06;
          wasInMeetingRoom = false;
          const cutPreset = CAMERA_PRESETS.desk;
          camera.position.set(...cutPreset.pos);
          currentLook.set(...cutPreset.look);
        }
      }

      // WASD / Arrow walking in free open-office view (desk or visitor)
      let isPlayerMoving = false;
      const canWalk =
        !controlsLockedRef.current &&
        (currentPreset === 'desk' || currentPreset === 'visitor');

      if (canWalk) {
        // Turn with Q / E
        if (keysDown.has('KeyQ')) playerYaw += dt * 1.9;
        if (keysDown.has('KeyE')) playerYaw -= dt * 1.9;

        let forwardInput = 0;
        let strafeInput = 0;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) forwardInput += 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) forwardInput -= 1;
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) strafeInput += 1;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) strafeInput -= 1;

        if (forwardInput !== 0 || strafeInput !== 0) {
          const len = Math.hypot(forwardInput, strafeInput);
          const nf = forwardInput / len;
          const ns = strafeInput / len;

          const speed = 3.1;
          const forwardX = -Math.sin(playerYaw);
          const forwardZ = -Math.cos(playerYaw);
          const rightX = Math.cos(playerYaw);
          const rightZ = -Math.sin(playerYaw);

          const nextX = playerPos.x + (forwardX * nf + rightX * ns) * speed * dt;
          const nextZ = playerPos.z + (forwardZ * nf + rightZ * ns) * speed * dt;

          const resolved = collision.move(playerPos, { x: nextX, z: nextZ }, radius, footprints(undefined, false), true);
          isPlayerMoving = Math.hypot(playerPos.x - resolved.x, playerPos.z - resolved.z) > 0.0001;
          playerPos.set(resolved.x, collision.floorY(resolved, radius), resolved.z);

          if (playerPos.x < -3.45 && playerPos.z < -1.85 && !wasInMeetingRoom) {
            wasInMeetingRoom = true;
            onWalkIntoMeetingRef.current();
          }
        }
      } else {
        keysDown.clear();
      }

      // Show animated 3D Player Avatar in 3rd-person view (hidden in 1st-person or close-up PC/Phone)
      const showAvatar =
        currentViewMode === 'third' &&
        currentPreset !== 'pc' &&
        currentPreset !== 'phone';
      playerRig.root.visible = showAvatar;
      if (showAvatar) {
        updatePlayerAvatarRig(playerRig, playerPos, playerYaw, isPlayerMoving, dt, elapsed);
        const carrying = carryingVisually;
        const avatar = approved.get('player');
        avatar?.update(dt, carrying ? (isPlayerMoving ? 'Walk_Carry_Laptop' : 'Carry_Laptop') : (isPlayerMoving ? 'Walk' : 'Idle_Stand'), elapsed);
        if (carrying) avatar?.holdLaptop(carriedLaptopMesh);
      }

      // Compute Camera Target for 1st-Person vs 3rd-Person & Presets
      if (currentPreset === 'pc' || currentPreset === 'phone') {
        const preset = CAMERA_PRESETS[currentPreset];
        targetCamPos.set(...preset.pos);
        targetLookPos.set(...preset.look);
      } else if (currentPreset === 'meeting') {
        if (currentViewMode === 'third') {
          targetCamPos.set(-6.3, 1.98, -1.78);
          targetLookPos.set(-6.3, 1.42, -7.2);
        } else {
          const preset = CAMERA_PRESETS.meeting;
          targetCamPos.set(...preset.pos);
          targetLookPos.set(...preset.look);
        }
      } else {
        // Open Office walking/standing camera (1st vs 3rd person)
        const forwardX = -Math.sin(playerYaw);
        const forwardZ = -Math.cos(playerYaw);

        if (currentViewMode === 'third') {
          const camDist = 2.25;
          const rawCamX = playerPos.x - forwardX * camDist;
          const rawCamZ = playerPos.z - forwardZ * camDist;
          targetCamPos.set(
            THREE.MathUtils.clamp(rawCamX, -9.35, 9.35),
            2.02,
            THREE.MathUtils.clamp(rawCamZ, -8.35, 8.35)
          );
          targetLookPos.set(
            playerPos.x + forwardX * 2.4,
            1.35 + lookPitch * 1.4,
            playerPos.z + forwardZ * 2.4
          );
        } else {
          targetCamPos.set(playerPos.x, 1.52, playerPos.z);
          targetLookPos.set(
            playerPos.x + forwardX * 3.5,
            1.48 + lookPitch * 2.0,
            playerPos.z + forwardZ * 3.5
          );
        }
      }

      const camDamp = 1 - Math.exp(-7.5 * dt);
      camera.position.lerp(targetCamPos, camDamp);
      if (currentViewMode === 'third' && (currentPreset === 'desk' || currentPreset === 'visitor')) {
        playerHeadPos.copy(playerPos).y += 1.52;
        collision.pullCamera(playerHeadPos, camera.position);
        if (camera.position.distanceToSquared(playerHeadPos) < 0.18) playerRig.root.visible = false;
      }
      currentLook.lerp(targetLookPos, camDamp);
      camera.lookAt(currentLook);

      // Sync 3D Laptop, Desk Dock & Meeting Room HDMI Cable visibility and labels
      const lState = laptopStateRef.current;
      office.deskLaptopGroup.visible = lState === 'desk';
      office.deskDockHitProxy.visible = lState === 'carrying';
      office.meetingLaptopGroup.visible = lState === 'meeting_table';
      office.meetingHdmiLooseGroup.visible = lState !== 'meeting_table';
      carriedLaptopMesh.visible = carryingVisually;

      office.meetingHdmiHitProxy.userData.label =
        lState === 'carrying'
          ? 'Click to Plug Laptop into HDMI Cable'
          : 'HDMI Cable (Carry Laptop from Desk First)';
      const hdmiHex =
        lState === 'meeting_table' ? 0x10b981 : lState === 'carrying' ? 0x38bdf8 : 0xf59e0b;
      office.meetingHdmiLedMat.color.setHex(hdmiHex);
      office.meetingHdmiLedMat.emissive.setHex(hdmiHex);

      // Animate desk telephone handset lift + LED color
      const phoneLiftY = phoneActiveRef.current ? 0.19 : 0.082;
      const phoneLiftRot = phoneActiveRef.current ? 0.42 : 0;
      office.phoneHandset.position.y = THREE.MathUtils.lerp(office.phoneHandset.position.y, phoneLiftY, camDamp);
      office.phoneHandset.rotation.z = THREE.MathUtils.lerp(office.phoneHandset.rotation.z, phoneLiftRot, camDamp);
      office.phoneLedMat.color.setHex(phoneActiveRef.current ? 0xf59e0b : 0x10b981);
      office.phoneLedMat.emissive.setHex(phoneActiveRef.current ? 0xf59e0b : 0x10b981);

      playerHeadPos.copy(playerPos).y += 1.48;
      rigs.forEach((rig) => {
        if (!rig.visibleInScene) return;
        const obstacles = footprints(rig.id);
        const gestureActive = elapsed < (gestureEnds.get(rig.id) ?? 0);
        const goal = goals.get(rig.id);
        if (goal && !gestureActive && !rig.waypoints.length && elapsed >= (retryAt.get(rig.id) ?? 0)) {
          const path = collision.route(rig.root.position, goal, WALK_RADIUS, obstacles);
          rig.waypoints = path.filter((point) => Math.hypot(point.x - rig.root.position.x, point.z - rig.root.position.z) > 0.02)
            .map((point) => new THREE.Vector3(point.x, 0, point.z));
          if (!rig.waypoints.length && path.length) goals.delete(rig.id);
          retryAt.set(rig.id, elapsed + 0.7);
        }

        const move = (from: Point, target: Point) => collision.move(from, target, WALK_RADIUS, obstacles);
        const walking = updateCharacterRig(rig, dt, elapsed, playerHeadPos, gestureActive ? (from) => from : move);
        if (!walking && !gestureActive && rig.waypoints.length && elapsed >= (retryAt.get(rig.id) ?? 0)) {
          rig.waypoints = [];
        }
        rig.root.position.y = collision.floorY(rig.root.position, gestureActive ? GESTURE_RADIUS : WALK_RADIUS);
        const avatar = approved.get(rig.id);
        const gesture = Boolean(avatar && rig.isSpeaking && !lastSpeech.get(rig.id) && !rig.waypoints.length
          && collision.fits(rig.root.position, GESTURE_RADIUS, obstacles));
        if (gesture) gestureEnds.set(rig.id, elapsed + 2.9);
        const clip = walking ? rig.id === 'customer_cafe' ? 'Walk_Fast' : 'Walk' : 'Idle_Stand';
        avatar?.update(dt, clip, elapsed, voiceEngine.mouthFor(rig.id), rig.action, directivesRef.current[rig.id].motion, gesture);
        lastSpeech.set(rig.id, rig.isSpeaking);
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      carriedLaptopGeo.dispose();
      approved.forEach((avatar) => avatar.dispose());
      carriedLaptopMat.dispose();
      office.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [role]);

  if (webglFallback) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-stone-200 text-stone-700">
        <div className="text-center space-y-2 px-6">
          <p className="text-base font-semibold">3D Office View Unavailable</p>
          <p className="text-sm text-stone-500">Use the bottom controls to open PC, Handbook, Phone, or Meeting.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        data-testid="office-canvas-mount"
        className="w-full h-full"
      />
      {hoverTip && !controlsLocked && (
        <div
          className="pointer-events-none fixed z-30 px-2.5 py-1 rounded bg-stone-900/92 text-stone-50 text-xs font-medium tracking-tight shadow-sm whitespace-nowrap"
          style={{ left: hoverTip.x + 14, top: hoverTip.y - 12 }}
        >
          {hoverTip.label}
        </div>
      )}
    </div>
  );
}
