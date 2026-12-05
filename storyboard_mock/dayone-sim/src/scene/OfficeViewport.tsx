import { OfficeModels } from './officeModels';
import type { BoardCard } from './officeBuilder';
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
import {
  buildCharacterRig,
  buildPlayerAvatarRig,
  updateCharacterRig,
  updatePlayerAvatarRig,
  type CharacterRig,
} from './characterBuilder';
import { buildMissionProps } from './officeBuilder';
import { buildWorkplace } from './workplace';
import { disposeObjectResources } from '../../../../background/src/world/dispose.js';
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
  preview: boolean;
  characterDirectives: Record<SceneCharacterId, SceneCharacterDirective>;
  phoneActive: boolean;
  slides: SlideItem[];
  activeSlideIndex: number;
  deskPcScreen: PcScreenRenderState;
  sidePcScreen: PcScreenRenderState;
  board: BoardCard[];
  laptopState: LaptopState;
  onSelectObject: (target: SceneInteractTarget) => void;
  onWalkIntoMeeting: () => void;
}

function isVisible(object: THREE.Object3D | null): boolean {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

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
  preview,
  characterDirectives,
  phoneActive,
  slides,
  activeSlideIndex,
  deskPcScreen,
  sidePcScreen,
  laptopState,
  board,
  onSelectObject,
  onWalkIntoMeeting,
}: OfficeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoverTip, setHoverTip] = useState<{ label: string; x: number; y: number } | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [assetStatus, setAssetStatus] = useState<'loading' | 'ready' | 'partial'>('loading');

  // Refs synced from React props so WebGLRenderer mounts once and never tears down on UI updates
  const boardRef = useRef<((cards: BoardCard[]) => void) | null>(null);
  useEffect(() => { boardRef.current?.(board); }, [board]);
  const previewRef = useRef(preview);
  previewRef.current = preview;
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

    setAssetStatus('loading');
    setHoverTip(null);
    setWebglFallback(false);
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
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9edf2);
    scene.fog = new THREE.Fog(0xe9edf2, 16, 32);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(environment, 0.04);
    environment.dispose();
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      55,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      120
    );
    const models = new OfficeModels();
    const workplace = buildWorkplace(scene, renderer, role, models);
    const { layout, collision } = workplace;
    const { presets, waypoints } = layout;
    renderer.domElement.setAttribute("aria-label", layout.name);
    const initCam = presets[presetRef.current];
    camera.position.copy(initCam.pos);
    const currentLook = initCam.look.clone();
    camera.lookAt(currentLook);
    const office = buildMissionProps(scene, renderer, layout, models);
    boardRef.current = office.drawBoard;
    office.drawBoard(board);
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
    const carriedLaptopMesh = office.carriedLaptop;
    carriedLaptopMesh.position.set(0.24, 1.02, -0.22);
    carriedLaptopMesh.rotation.set(0.18, 0.15, -0.1);
    carriedLaptopMesh.visible = false;
    playerRig.root.add(carriedLaptopMesh);

    const playerPos = layout.spawn.clone();
    let playerYaw = 0; // 0 = facing -Z (north toward desk & reception)
    let lookPitch = -0.32;
    let wasInMeetingRoom = false;
    playerRig.root.position.copy(playerPos);
    playerRig.root.visible = viewModeRef.current === 'third';
    scene.add(playerRig.root);

    // Spawn conditional 3D NPCs for this role
    const activeIds = getActiveCharacterList(role);
    const rigs = new Map<SceneCharacterId, CharacterRig>();
    const lastLocations = new Map<SceneCharacterId, string>();

    for (const id of activeIds) {
      const rig = buildCharacterRig(id, office.contactShadowTex);
      if (id === 'boss') {
        rig.root.position.copy(waypoints.bossOfficeSeat);
        rig.isSeated = true;
      } else if (id === 'manager') {
        rig.root.position.copy(waypoints.managerStandby);
      } else if (id === 'mock_sales') {
        rig.root.position.copy(waypoints.mockSalesStandby);
      } else {
        rig.root.position.copy(waypoints.receptionDoor);
        rig.visibleInScene = false;
      }
      rig.facingTarget.copy(waypoints.playerDeskHead);
      scene.add(rig.root);
      rigs.set(id, rig);
      office.interactables.push(rig.hitProxy);
    }

    let disposed = false;
    let furnished = false;
    models.ready().then(missing => {
      if (disposed) return;
      furnished = true;
      workplace.addContactShadows();
      if (missing.length) console.warn('Office models unavailable', missing);
      renderer.shadowMap.needsUpdate = true;
      setAssetStatus(missing.length ? 'partial' : 'ready');
    });

    // Mouse look + keyboard WASD / Arrow walking
    let dragging = false;
    let pressX = 0, pressY = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMoved = false;
    const keysDown = new Set<string>();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastMs = 0;
    let lastHoverLabel = '';
    const edgeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(edgeGeometry),
      new THREE.LineBasicMaterial({color:0xd7b879,transparent:true,opacity:.74,depthWrite:false}));
    edgeGeometry.dispose();
    outline.visible = false;
    scene.add(outline);
    const hoverBounds = new THREE.Box3();
    function highlight(object: THREE.Object3D | null) {
      outline.visible = !!object && !['character','meeting'].includes(object.userData.interactType);
      if (!outline.visible || !object) return;
      hoverBounds.setFromObject(object);
      hoverBounds.getCenter(outline.position);
      hoverBounds.getSize(outline.scale);
      outline.scale.clampScalar(.012, 3.5);
    }

    const onPointerDown = (e: PointerEvent) => {
      if (controlsLockedRef.current) return;
      dragging = true;
      dragMoved = false;
      pressX = dragStartX = e.clientX;
      pressY = dragStartY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (controlsLockedRef.current) { outline.visible = false; return; }

      if (dragging && (presetRef.current === 'desk' || presetRef.current === 'visitor')) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(e.clientX - pressX, e.clientY - pressY) > 4) dragMoved = true;
        playerYaw -= dx * 0.0045;
        lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.004, -1.05, 0.75);
        dragStartX = e.clientX;
        dragStartY = e.clientY;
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
      const validHit = hits.find(h => isVisible(h.object));

      if (validHit) {
        const data = validHit.object.userData as { label?: string };
        highlight(validHit.object);
        renderer.domElement.style.cursor = 'pointer';
        const tipLabel = data.label || '';
        if (tipLabel !== lastHoverLabel) {
          lastHoverLabel = tipLabel;
          setHoverTip({ label: tipLabel, x: e.clientX, y: e.clientY });
        } else if (tipLabel) {
          setHoverTip({ label: tipLabel, x: e.clientX, y: e.clientY });
        }
      } else {
        highlight(null);
        renderer.domElement.style.cursor = 'grab';
        if (lastHoverLabel) {
          lastHoverLabel = '';
          setHoverTip(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      outline.visible = false;
      const wasDrag = dragMoved;
      dragging = false;
      if (wasDrag || controlsLockedRef.current) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(office.interactables, false);
      const validHit = hits.find(h => isVisible(h.object));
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
      dragging = false;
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
      if (!furnished) return;
      const dirs = directivesRef.current;
      rigs.forEach((rig, id) => {
        const d = dirs[id];
        if (!d) return;
        rig.action = d.action;
        rig.emotion = d.emotion;
        rig.isSpeaking = d.isSpeaking;

        const prevLoc = lastLocations.get(id);
        if (prevLoc !== d.location) {
          lastLocations.set(id, d.location);
          if (d.location === 'hidden') {
            rig.visibleInScene = false;
            rig.waypoints = [];
            return;
          }
          rig.visibleInScene = true;

          let target: THREE.Vector3;
          let seated = false;
          if (d.location === 'meeting') {
            target = id === 'boss' ? waypoints.meetingBossSeat : waypoints.meetingManagerSeat;
            seated = true;
          } else if (id === 'boss') {
            target = d.location === 'office' ? waypoints.bossOfficeSeat : waypoints.bossDeskVisit;
            seated = d.location === 'office';
          } else if (id === 'manager') {
            target = d.location === 'desk' ? waypoints.managerDeskVisit : waypoints.managerStandby;
          } else if (id === 'mock_sales') {
            target = d.location === 'standby' ? waypoints.mockSalesStandby : waypoints.bossDeskVisit;
          } else {
            seated = d.location === 'visitor_chair' || d.location === 'desk';
            target = seated ? waypoints.visitorChairSeat : waypoints.receptionDoor;
          }
          rig.facingTarget.copy(d.location === 'meeting' ? waypoints.playerMeetingHead : waypoints.playerDeskHead);
          const from = rig.root.position;
          if (from.distanceToSquared(target) < 0.01) {
            rig.waypoints = [];
          } else {
            // Walk through the doors and aisles. Seats are deliberately inside chair footprints.
            const start = collision.nearestFree(from.x, from.z, 0.22);
            const end = collision.nearestFree(target.x, target.z, 0.22);
            const route = collision.findPath(start.x, start.z, end.x, end.z, 0.22);
            rig.waypoints = route ? [new THREE.Vector3(start.x, 0, start.z), ...route.map(([x, z]) => new THREE.Vector3(x, 0, z))] : [];
            if (route && seated) rig.waypoints.push(target.clone());
          }
        }
        if (rig.waypoints.length === 0) {
          if (
            (id === 'boss' && (d.location === 'office' || d.location === 'meeting')) ||
            (id === 'manager' && d.location === 'meeting') ||
            ((id === 'customer_handicraft' || id === 'customer_cafe') && d.location === 'visitor_chair')
          ) {
            rig.isSeated = true;
          } else {
            rig.isSeated = false;
          }
        }
      });
    };

    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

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

    let lastLaptopState: LaptopState | null = null;
    let lastRoomZone: 'open' | 'meeting' = presetRef.current === 'meeting' ? 'meeting' : 'open';

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const frameSeconds = (now - lastTime) / 1000;
      const dt = Math.min(.08, frameSeconds);
      const walkSeconds = Math.min(.18, frameSeconds);
      lastTime = now;
      elapsed += dt;

      const currentPreset = presetRef.current;
      const currentViewMode = viewModeRef.current;

      // Clean room transition when entering or leaving Meeting Room
      const nextRoomZone = currentPreset === 'meeting' ? 'meeting' : 'open';
      if (nextRoomZone !== lastRoomZone) {
        lastRoomZone = nextRoomZone;
        if (nextRoomZone === 'meeting') {
          playerPos.copy(layout.presenter);
          playerYaw = layout.meetingYaw;
          wasInMeetingRoom = true;
          const cutPreset = presets.meeting;
          camera.position.copy(cutPreset.pos);
          currentLook.copy(cutPreset.look);
        } else {
          playerPos.copy(layout.spawn);
          playerYaw = 0;
          lookPitch = -0.32;
          wasInMeetingRoom = false;
          const cutPreset = presets.desk;
          camera.position.copy(cutPreset.pos);
          currentLook.copy(cutPreset.look);
        }
      }

      // WASD / Arrow walking in free open-office view (desk or visitor)
      let isPlayerMoving = false;
      const canWalk =
        furnished && !controlsLockedRef.current &&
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
          isPlayerMoving = true;
          const len = Math.hypot(forwardInput, strafeInput);
          const nf = forwardInput / len;
          const ns = strafeInput / len;

          const speed = 3.1;
          const forwardX = -Math.sin(playerYaw);
          const forwardZ = -Math.cos(playerYaw);
          const rightX = Math.cos(playerYaw);
          const rightZ = -Math.sin(playerYaw);

          const nextX = playerPos.x + (forwardX * nf + rightX * ns) * speed * walkSeconds;
          const nextZ = playerPos.z + (forwardZ * nf + rightZ * ns) * speed * dt;

          const resolved = collision.move(playerPos.x, playerPos.z, nextX - playerPos.x, nextZ - playerPos.z, 0.25);
          playerPos.x = resolved.x;
          playerPos.z = resolved.z;

          const room = layout.meetingBounds;
          const inside = resolved.x >= room.minX && resolved.x <= room.maxX && resolved.z >= room.minZ && resolved.z <= room.maxZ;
          if (inside && !wasInMeetingRoom) onWalkIntoMeetingRef.current();
          wasInMeetingRoom = inside;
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
      }

      // Compute Camera Target for 1st-Person vs 3rd-Person & Presets
      if (previewRef.current) {
        targetCamPos.set(3.8, 2.3, 6.65);
        targetLookPos.set(-4.8, 1, -3.4);
      } else if (currentPreset === 'pc' || currentPreset === 'phone') {
        const preset = presets[currentPreset];
        targetCamPos.copy(preset.pos);
        targetLookPos.copy(preset.look);
      } else if (currentPreset === 'meeting') {
        targetCamPos.copy(currentViewMode === 'third' ? layout.meetingThirdCamera : presets.meeting.pos);
        targetLookPos.copy(laptopStateRef.current === 'meeting_table' ? layout.display : presets.meeting.look);
      } else {
        // Open Office walking/standing camera (1st vs 3rd person)
        const forwardX = -Math.sin(playerYaw);
        const forwardZ = -Math.cos(playerYaw);

        if (currentViewMode === 'third') {
          const camDist = 2.25;
          const rawCamX = playerPos.x - forwardX * camDist;
          const rawCamZ = playerPos.z - forwardZ * camDist;
          targetCamPos.set(
            THREE.MathUtils.clamp(rawCamX, layout.bounds.minX + 0.3, layout.bounds.maxX - 0.3),
            2.02,
            THREE.MathUtils.clamp(rawCamZ, layout.bounds.minZ + 0.3, layout.bounds.maxZ - 0.3)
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
      currentLook.lerp(targetLookPos, camDamp);
      camera.lookAt(currentLook);

      // Sync 3D Laptop, Desk Dock & Meeting Room HDMI Cable visibility and labels
      const lState = laptopStateRef.current;
      if (lState !== lastLaptopState) {
        office.setDockedDisplays(lState === 'desk');
        lastLaptopState = lState;
      }
      office.deskLaptopGroup.visible = lState === 'desk';
      office.deskDockHitProxy.visible = lState === 'carrying';
      office.meetingLaptopGroup.visible = lState === 'meeting_table';
      office.meetingHdmiLooseGroup.visible = lState !== 'meeting_table';
      carriedLaptopMesh.visible = lState === 'carrying';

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

      // Sync and animate articulated NPCs looking toward the player's actual position
      syncCharacterTargets();
      playerHeadPos.set(playerPos.x, 1.48, playerPos.z);

      rigs.forEach((rig) => {
        updateCharacterRig(rig, dt, elapsed, playerHeadPos);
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
      boardRef.current = null;
      models.dispose();
      office.dispose();
      disposeObjectResources(scene);
      slideCanvasRef.current = slideTexRef.current = null;
      deskMonRef.current = sideMonRef.current = null;
      envTarget.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [role]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        data-testid="office-canvas-mount"
        aria-busy={!webglFallback && assetStatus === "loading"}
        className="w-full h-full"
      />
      {(webglFallback || assetStatus === "partial") && (
        <div className={webglFallback ? "absolute inset-0 grid place-content-center bg-stone-200 text-center text-stone-700" : "absolute left-3 top-20 rounded-lg bg-white/95 p-3 text-stone-800"}>
          <p role="status" className="font-semibold">{webglFallback ? "3D Office View Unavailable" : "Some office models could not load."}</p>
          {!controlsLocked && cameraPreset !== "meeting" && (
            <nav aria-label="Office tools" className="mt-3 flex flex-wrap justify-center gap-2 px-4">
              {([["pc_desk", "Work laptop"], ["pc_colleague", "Side PC"], ["handbook", "Handbook"],
                ["phone", "Desk phone"], ["mobile_phone", "My phone"], ["meeting", "Meeting room"]] as const).map(([target, label]) => (
                <button key={target} type="button" onClick={() => onSelectObject(target)}
                  className="rounded-lg bg-stone-800 px-3 py-2 text-sm text-white">{label}</button>
              ))}
            </nav>
          )}
        </div>
      )}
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
