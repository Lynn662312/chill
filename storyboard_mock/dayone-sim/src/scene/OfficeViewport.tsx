import { OfficeModels } from './officeModels';
import type { BoardCard } from './officeBuilder';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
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
import { pathToPlayer } from '../logic/colleagueVisit';
import { selectConversationTarget, wallBlocks, WALK_CLOSER, type ConversationSpace } from '../logic/conversationRouting';
import {
  HDMI_CABLE_REACH_M,
  INTERACTION_RANGE_M,
  floorDistance,
  formatGuideDistance,
  walkCloserHint,
} from '../logic/interactionRules';
import type { HdmiStage, Objective } from '../logic/objectives';
import {
  CHARACTER_APPEARANCES,
  PERSONAL_SPACE_M,
  attachCharacterModel,
  attachPlayerModel,
  buildCharacterRig,
  buildFirstPersonCarry,
  buildPlayerAvatarRig,
  seatedPosition,
  updateCharacterRig,
  updatePlayerAvatarRig,
  type CharacterRig,
} from './characterBuilder';
import { CHARACTER_MODEL_FILES, CharacterModels, characterModelFor } from './characterModels';
import { buildMissionProps } from './officeBuilder';
import { PERSON_RADIUS_M, buildWorkplace, type ChairSeat } from './workplace';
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
  | 'meeting_table'
  | 'meeting_laptop'
  | 'handbook'
  | 'phone'
  | 'mobile_phone'
  | 'meeting'
  | SceneCharacterId;

// Things the HUD can measure the player against.
export type ReachTarget =
  | 'pc_desk'
  | 'meeting_laptop'
  | 'desk_dock'
  | 'mobile_phone'
  | 'phone'
  | 'handbook'
  | 'meeting_hdmi'
  | 'meeting_table'
  | 'pc_colleague';

export interface OfficeWorldApi {
  /** Floor distance in metres from the player to a device; Infinity before the scene exists. */
  distanceTo(target: ReachTarget): number;
  /** Player, NPC and wall positions for speech routing (backend ConversationSpace contract). */
  conversationSpace(): ConversationSpace;
}

interface OfficeViewportProps {
  role: RoleType;
  cameraPreset: CameraPreset;
  viewMode: ViewMode;
  controlsLocked: boolean;
  preview: boolean;
  paused: boolean;
  characterDirectives: Record<SceneCharacterId, SceneCharacterDirective>;
  phoneActive: boolean;
  slides: SlideItem[];
  activeSlideIndex: number;
  deskPcScreen: PcScreenRenderState;
  sidePcScreen: PcScreenRenderState;
  board: BoardCard[];
  laptopState: LaptopState;
  // Laptop set down on the meeting table but not plugged in yet.
  laptopPlaced: boolean;
  hdmiStage: HdmiStage;
  smartphoneHeld: boolean;
  objective: Objective | null;
  worldRef: MutableRefObject<OfficeWorldApi | null>;
  onSelectObject: (target: SceneInteractTarget) => void;
  onInteractionBlocked: (message: string) => void;
  onWalkIntoMeeting: () => void;
  onWalkOutOfMeeting: () => void;
  onHdmiDropped: () => void;
}

const WALKABLE_PRESETS: CameraPreset[] = ['desk', 'visitor', 'meeting'];
// The closed laptop's front edge is this far ahead of the body centre while it is carried.
const CARRY_REACH_M = 0.46;
// An NPC held up this long by the player looks for another way round.
const REROUTE_AFTER_S = 0.9;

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
  paused,
  characterDirectives,
  phoneActive,
  slides,
  activeSlideIndex,
  deskPcScreen,
  sidePcScreen,
  laptopState,
  laptopPlaced,
  hdmiStage,
  smartphoneHeld,
  objective,
  worldRef,
  board,
  onSelectObject,
  onInteractionBlocked,
  onWalkIntoMeeting,
  onWalkOutOfMeeting,
  onHdmiDropped,
}: OfficeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoverTip, setHoverTip] = useState<{ label: string; far: boolean; blocked: boolean; x: number; y: number } | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [assetStatus, setAssetStatus] = useState<'loading' | 'ready' | 'partial'>('loading');
  const guideArrowRef = useRef<SVGSVGElement | null>(null);
  const guideDistanceRef = useRef<HTMLSpanElement | null>(null);

  // Refs synced from React props so WebGLRenderer mounts once and never tears down on UI updates
  const boardRef = useRef<((cards: BoardCard[]) => void) | null>(null);
  useEffect(() => { boardRef.current?.(board); }, [board]);
  const previewRef = useRef(preview);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  previewRef.current = preview;
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const controlsLockedRef = useRef<boolean>(controlsLocked);
  const directivesRef = useRef(characterDirectives);
  const phoneActiveRef = useRef(phoneActive);
  const laptopStateRef = useRef<LaptopState>(laptopState);
  const laptopPlacedRef = useRef(laptopPlaced);
  const hdmiStageRef = useRef<HdmiStage>(hdmiStage);
  const smartphoneHeldRef = useRef(smartphoneHeld);
  const objectiveRef = useRef<Objective | null>(objective);
  const onSelectRef = useRef(onSelectObject);
  const onBlockedRef = useRef(onInteractionBlocked);
  const onWalkIntoMeetingRef = useRef(onWalkIntoMeeting);
  const onWalkOutOfMeetingRef = useRef(onWalkOutOfMeeting);
  const onHdmiDroppedRef = useRef(onHdmiDropped);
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
  laptopPlacedRef.current = laptopPlaced;
  hdmiStageRef.current = hdmiStage;
  smartphoneHeldRef.current = smartphoneHeld;
  objectiveRef.current = objective;
  onSelectRef.current = onSelectObject;
  onBlockedRef.current = onInteractionBlocked;
  onWalkIntoMeetingRef.current = onWalkIntoMeeting;
  onWalkOutOfMeetingRef.current = onWalkOutOfMeeting;
  onHdmiDroppedRef.current = onHdmiDropped;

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
    const { layout, collision, occluders } = workplace;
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

    // Player avatar (seen in 3rd person). The carried laptop lives in world space and follows
    // the avatar's carry anchor, so it also shows at the bottom of the 1st-person view.
    const playerRig = buildPlayerAvatarRig(office.contactShadowTex);
    const carriedLaptopMesh = office.carriedLaptop;
    carriedLaptopMesh.visible = false;

    const playerPos = layout.spawn.clone();
    // Start facing the middle of your own desk (0 = facing -Z).
    let playerYaw = Math.atan2(-(layout.desk.x - playerPos.x), -(layout.desk.z - playerPos.z));
    let lookPitch = -0.6; // start looking down at your own desk
    let wasInMeetingRoom = false;
    playerRig.root.position.copy(playerPos);
    playerRig.root.visible = viewModeRef.current === 'third';
    scene.add(playerRig.root);

    // Spawn this role's procedural NPCs
    const activeIds = getActiveCharacterList(role);
    const rigs = new Map<SceneCharacterId, CharacterRig>();
    const lastLocations = new Map<SceneCharacterId, string>();
    const visitDestinations = new Map<SceneCharacterId, { x: number; z: number }>();
    // NPCs sent away walk out through reception and only disappear once they get there.
    const exiting = new Set<SceneCharacterId>();
    const customerStandby = (id: SceneCharacterId) =>
      id === 'customer_handicraft' ? waypoints.bakeryStandby : waypoints.cafeStandby;

    const { seats } = layout;
    const standAt = (rig: CharacterRig, at: THREE.Vector3) => {
      const spot = collision.nearestFree(at.x, at.z, PERSON_RADIUS_M);
      rig.root.position.set(spot.x, 0, spot.z);
    };
    for (const id of activeIds) {
      const rig = buildCharacterRig(id, office.contactShadowTex);
      const initial = directivesRef.current[id]?.location;
      if (id === 'boss') {
        seatedPosition(seats.bossOffice, rig.root.position);
        rig.root.rotation.y = seats.bossOffice.yaw;
        rig.seat = seats.bossOffice;
        rig.isSeated = true;
      } else if (id === 'manager') {
        standAt(rig, waypoints.managerStandby);
      } else if (id === 'mock_sales') {
        standAt(rig, waypoints.mockSalesStandby);
      } else if (initial === 'standby') {
        standAt(rig, customerStandby(id));
      } else {
        rig.root.position.copy(waypoints.receptionDoor);
        rig.visibleInScene = false;
        rig.opacity = rig.fadeTarget = 0;
      }
      rig.facingTarget.copy(waypoints.playerDeskHead);
      scene.add(rig.root);
      rigs.set(id, rig);
      office.interactables.push(rig.hitProxy);
    }

    // ---- Reach and routing data ------------------------------------------------------------
    const scratch = new THREE.Vector3();
    const anchorDistance = (object: THREE.Object3D) => {
      object.getWorldPosition(scratch);
      return floorDistance(playerPos, scratch);
    };
    const conversationSpace = (): ConversationSpace => ({
      userPos: { x: playerPos.x, y: 1.5, z: playerPos.z },
      npcs: [...rigs.values()].map(rig => ({
        id: rig.id as SceneCharacterId,
        position: { x: rig.root.position.x, y: rig.isSeated ? 1.15 : 1.5, z: rig.root.position.z },
        active: rig.visibleInScene,
        hidden: directivesRef.current[rig.id as SceneCharacterId].location === 'hidden' || rig.opacity <= 0 || !isVisible(rig.root),
      })),
      wallOccluders: occluders,
    });
    worldRef.current = {
      distanceTo: target => anchorDistance(office.anchors[target]),
      conversationSpace,
    };

    // Glass partitions and walls stop your hand even when the thing behind them is close.
    const eye = { x: 0, y: 1.5, z: 0 };
    const reachBlocked = (x: number, y: number, z: number) => {
      eye.x = playerPos.x; eye.z = playerPos.z;
      const to = { x, y, z };
      return occluders.some(wall => wallBlocks(eye, to, wall));
    };
    // Conversations use hearing distance. Picking up or using equipment requires physical reach.
    function describeTarget(object: THREE.Object3D) {
      const data = object.userData as { interactType?: string; characterId?: SceneCharacterId; label?: string; anchor?: string };
      if (data.interactType === 'character' && data.characterId) {
        const listener = selectConversationTarget(conversationSpace());
        const id = listener ? listener.id as SceneCharacterId : data.characterId;
        return { label: CHARACTER_APPEARANCES[id].name, distance: floorDistance(playerPos, rigs.get(id)!.root.position),
          blocked: false, far: !listener, kind: 'talk' as const };
      }
      const anchor = data.anchor ? office.anchors[data.anchor as ReachTarget] : object;
      const distance = anchorDistance(anchor);
      const blocked = distance <= INTERACTION_RANGE_M && reachBlocked(scratch.x, scratch.y, scratch.z);
      return { label: data.label || 'This', far: distance > INTERACTION_RANGE_M, distance, blocked,
        kind: 'use' as const };
    }
    const throughWallHint = (label: string) =>
      `You can't reach ${label === 'This' ? 'that' : label} through the wall. Walk round through the door.`;

    let disposed = false;
    let furnished = false;

    // Approved character models replace the procedural bodies only when every check passes.
    const characterModels = new CharacterModels();
    const modelStatus: Record<string, string> = {};
    scene.userData.characterModels = modelStatus;
    const wear = (who: 'player' | SceneCharacterId) => {
      const id = characterModelFor(role, who);
      if (!id) return null;
      return characterModels.load(id, who === 'player' ? 'player' : 'npc').then(result => {
        if (disposed) return;
        if (!result.ok) {
          modelStatus[who] = `procedural (${CHARACTER_MODEL_FILES[id]}: ${result.problems.join('; ')})`;
          return;
        }
        if (who === 'player') attachPlayerModel(playerRig, result.instance);
        else attachCharacterModel(rigs.get(who)!, result.instance);
        modelStatus[who] = CHARACTER_MODEL_FILES[id];
      });
    };
    void Promise.all((['player', ...activeIds] as const).map(wear)).then(() => {
      if (!disposed && Object.keys(modelStatus).length) console.info('Character models', modelStatus);
    });

    // First-person view of the laptop on your forearms, drawn in its own pass after the office.
    const fpScene = new THREE.Scene();
    fpScene.environment = scene.environment;
    fpScene.add(new THREE.HemisphereLight('#fff7e8', '#babbaa', 1.3));
    const fpSun = new THREE.DirectionalLight('#fff2db', 1.6);
    fpSun.position.set(-1, 3, 1);
    fpScene.add(fpSun);
    let fpCarry: ReturnType<typeof buildFirstPersonCarry> | null = null;

    // Highest visible furniture surface below fromY at (x, z). Mission props, people and the
    // floor shadows are not furniture.
    const surfaceRay = new THREE.Raycaster();
    surfaceRay.camera = camera;
    const down = new THREE.Vector3(0, -1, 0);
    const notFurniture = new Set<THREE.Object3D>([...office.missionRoots, playerRig.root, carriedLaptopMesh,
      ...[...rigs.values()].map(rig => rig.root)]);
    const surfaceAt = (x: number, z: number, fromY: number, also: THREE.Object3D[] = []) => {
      surfaceRay.set(new THREE.Vector3(x, fromY, z), down);
      surfaceRay.far = fromY + 0.05;
      const targets = [...scene.children.filter(child => !notFurniture.has(child) && !(child as THREE.Sprite).isSprite
        && !(child as THREE.InstancedMesh).isInstancedMesh), ...also];
      const hit = surfaceRay.intersectObjects(targets, true).find(h => isVisible(h.object)
        && ((h.object as THREE.Mesh).material as THREE.Material)?.visible !== false);
      return hit ? hit.point.y : null;
    };

    models.ready().then(missing => {
      if (disposed) return;
      furnished = true;
      // Stand just clear of the furniture footprints that loaded with the GLBs (no visible jump:
      // the player has not been able to move yet).
      const free = collision.nearestFree(playerPos.x, playerPos.z, PERSON_RADIUS_M);
      playerPos.x = free.x;
      playerPos.z = free.z;
      // Seats and props use the measured tops of the loaded chairs, desk and meeting table.
      scene.updateMatrixWorld(true);
      for (const seat of Object.values(seats) as ChairSeat[]) {
        const height = surfaceAt(seat.x, seat.z, 0.95);
        if (height !== null && height > 0.3 && height < 0.8) seat.height = height;
      }
      const settled = office.settleProps(surfaceAt);
      scene.userData.officeNav = { collision, layout, seats, personRadius: PERSON_RADIUS_M, settled, surfaceAt };
      const fpLaptop = carriedLaptopMesh.clone(true);
      fpLaptop.visible = true;
      fpCarry = buildFirstPersonCarry(fpLaptop);
      fpCarry.root.visible = false;
      fpScene.add(fpCarry.root);
      scene.userData.firstPersonCarry = fpCarry.root;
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
    const playerVelocity = new THREE.Vector2();
    let avatarYaw = playerYaw;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastMs = 0;
    let lastHoverKey = '';

    const pickAt = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      // Use the live HDMI stage (not last frame's visibility) so a quick second click reaches the table.
      const hits = raycaster.intersectObjects(office.interactables, false).filter(h => isVisible(h.object)
        && (h.object.userData.interactType !== 'meeting_hdmi' || hdmiStageRef.current === 'loose'));
      // The table top is a broad drop zone; the HDMI connector lying on it wins when both are under the pointer.
      if (hits[0]?.object.userData.interactType === 'meeting_table') {
        const hdmi = hits.find(h => h.object.userData.interactType === 'meeting_hdmi');
        if (hdmi) return hdmi.object;
      }
      return hits[0]?.object ?? null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== renderer.domElement || controlsLockedRef.current) return;
      dragging = true;
      dragMoved = false;
      pressX = dragStartX = e.clientX;
      pressY = dragStartY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (controlsLockedRef.current) return;

      if (dragging && WALKABLE_PRESETS.includes(presetRef.current)) {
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
      if (e.target !== renderer.domElement) {
        if (lastHoverKey) { lastHoverKey = ''; setHoverTip(null); }
        return;
      }

      const hit = pickAt(e.clientX, e.clientY);
      if (hit) {
        const { label, far, blocked } = describeTarget(hit);
        renderer.domElement.style.cursor = far || blocked ? 'default' : 'pointer';
        lastHoverKey = label;
        setHoverTip({ label, far, blocked, x: e.clientX, y: e.clientY });
      } else {
        renderer.domElement.style.cursor = 'grab';
        if (lastHoverKey) {
          lastHoverKey = '';
          setHoverTip(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      const wasDrag = dragMoved;
      dragging = false;
      if (wasDrag || controlsLockedRef.current || e.target !== renderer.domElement) return;

      const hit = pickAt(e.clientX, e.clientY);
      if (!hit) return;
      const data = hit.userData as { interactType?: SceneInteractTarget | 'character'; characterId?: SceneCharacterId };
      const target = data.interactType === 'character' ? data.characterId : data.interactType;
      if (!target) return;
      const interaction = describeTarget(hit);
      if (interaction.far) {
        onBlockedRef.current(interaction.kind === 'talk' ? WALK_CLOSER : walkCloserHint(interaction.label, interaction.distance));
        return;
      }
      if (interaction.blocked) {
        onBlockedRef.current(throughWallHint(interaction.label));
        return;
      }
      onSelectRef.current(target);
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

    // Where each character is heading: a standing spot, or a chair (entered from its front).
    type Goal = { dest: THREE.Vector3; seat: ChairSeat | null; visitPlayer?: boolean };
    const goals = new Map<SceneCharacterId, Goal>();
    const toVec = (p: number[]) => new THREE.Vector3(p[0], 0, p[1]);

    // Collision-safe route for a person: stand up and step out of any chair first, walk the aisles
    // (0.3 m clear of every collider), then step in front of the new chair and sit back into it.
    // With avoidPlayer the player's spot counts as an obstacle, so people walk round you.
    const routeTo = (rig: CharacterRig, goal: Goal, avoidPlayer = false) => {
      const lead: THREE.Vector3[] = [];
      let from = rig.root.position;
      if (rig.isSeated && rig.seat) {
        const chair = rig.seat as ChairSeat;
        if (chair === goal.seat) return true;
        lead.push(chair.front.clone(), chair.entry.clone());
        from = chair.entry;
      }
      const target = goal.seat ? goal.seat.entry : goal.dest;
      const blocker = avoidPlayer ? collision.addBox(playerPos.x - 0.45, playerPos.x + 0.45,
        playerPos.z - 0.45, playerPos.z + 0.45, 'player') : null;
      const start = collision.nearestFree(from.x, from.z, PERSON_RADIUS_M);
      const end = collision.nearestFree(target.x, target.z, PERSON_RADIUS_M);
      let route: number[][] | null;
      if (goal.visitPlayer) {
        route = pathToPlayer(collision, start, playerPos, goal.dest, occluders, PERSON_RADIUS_M);
        if (route.length) goal.dest = toVec(route.at(-1)!);
        else route = null;
      } else {
        route = Math.hypot(start.x - end.x, start.z - end.z) < 0.05 ? []
          : collision.findPath(start.x, start.z, end.x, end.z, PERSON_RADIUS_M);
      }
      if (blocker) collision.remove(blocker);
      if (!route) return false;
      rig.waypoints = [...lead, toVec([start.x, start.z]), ...route.map(toVec)];
      if (goal.seat) rig.waypoints.push(goal.seat.front.clone(), seatedPosition(goal.seat));
      rig.seat = goal.seat;
      return true;
    };
    const remaining = (rig: CharacterRig) => {
      let total = 0;
      let at = rig.root.position;
      for (const next of rig.waypoints) { total += floorDistance(at, next); at = next; }
      return total;
    };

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
        const visit = visitDestinations.get(id);
        const movedDuringVisit = visit && (rig.waypoints.length > 0 || floorDistance(rig.root.position, visit) > 3)
          && floorDistance(visit, playerPos) > 1.5;
        if (prevLoc !== d.location || movedDuringVisit) {
          lastLocations.set(id, d.location);
          visitDestinations.delete(id);
          if (d.location === 'hidden') {
            const goal = { dest: waypoints.receptionDoor, seat: null };
            goals.set(id, goal);
            if (prevLoc !== undefined && rig.visibleInScene && routeTo(rig, goal)) {
              exiting.add(id);
            } else {
              // Initial placement (or nowhere to walk): out of sight from the start.
              rig.visibleInScene = false;
              rig.opacity = rig.fadeTarget = 0;
              rig.waypoints = [];
            }
            return;
          }
          exiting.delete(id);
          if (!rig.visibleInScene) {
            // Arrives through the reception door, fading in as they step through.
            rig.visibleInScene = true;
            rig.opacity = 0;
          }
          rig.fadeTarget = 1;

          let goal: Goal;
          if (d.location === 'meeting') {
            goal = { dest: id === 'boss' ? waypoints.meetingBossSpot : waypoints.meetingManagerSpot, seat: null };
          } else if (id === 'boss') {
            goal = d.location === 'office' ? { dest: waypoints.bossOfficeSeat, seat: seats.bossOffice }
              : { dest: waypoints.bossDeskVisit, seat: null };
          } else if (id === 'manager') {
            goal = { dest: d.location === 'desk' ? waypoints.managerDeskVisit : waypoints.managerStandby, seat: null };
          } else if (id === 'mock_sales') {
            goal = { dest: d.location === 'standby' ? waypoints.mockSalesStandby : waypoints.bossDeskVisit, seat: null };
          } else if (d.location === 'standby') {
            goal = { dest: customerStandby(id), seat: null };
          } else if (d.location === 'visitor_chair' || d.location === 'desk') {
            goal = { dest: waypoints.visitorChairSeat, seat: seats.visitor };
          } else {
            goal = { dest: waypoints.receptionDoor, seat: null };
          }
          if (d.location === 'desk' && (id === 'boss' || id === 'manager' || id === 'mock_sales')) {
            goal.visitPlayer = true;
            visitDestinations.set(id, { x: playerPos.x, z: playerPos.z });
          }
          goals.set(id, goal);
          rig.facingTarget.copy(d.location === 'meeting' ? waypoints.playerMeetingHead : waypoints.playerDeskHead);
          const here = !goal.visitPlayer && !goal.seat && floorDistance(rig.root.position, goal.dest) < 0.1;
          if (here) rig.waypoints = [];
          else if (!routeTo(rig, goal)) rig.waypoints = [];
        }

        // Held up by the player: arrive early when nearly there, otherwise walk round them.
        if (rig.waypoints.length && rig.blockedFor > REROUTE_AFTER_S) {
          const goal = goals.get(id);
          if (goal && !goal.seat && !exiting.has(id) && floorDistance(rig.root.position, goal.dest) < 1.2) {
            rig.waypoints = [];
          } else if (goal) {
            routeTo(rig, goal, true);
          }
          // Wait a little before trying again either way.
          rig.blockedFor = -1.2;
        }
        if (exiting.has(id)) {
          if (remaining(rig) < 1.0) rig.fadeTarget = 0;
          if (rig.waypoints.length === 0) { exiting.delete(id); rig.visibleInScene = false; rig.opacity = rig.fadeTarget = 0; }
          return;
        }
        if (rig.waypoints.length === 0) {
          rig.isSeated = !!rig.seat && floorDistance(rig.root.position, seatedPosition(rig.seat)) < 0.05;
          // Standing NPCs turn to face a nearby player instead of the empty desk.
          if (!rig.isSeated && floorDistance(rig.root.position, playerPos) < 3.5) {
            rig.facingTarget.set(playerPos.x, 1.48, playerPos.z);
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
    let connectedAt = -1;
    let hdmiDropReported = false;
    const handWorld = new THREE.Vector3();
    const hubWorld = new THREE.Vector3();
    const starWorld = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    let guideFrame = 0;

    const objectiveAnchor = (target: Objective['target']): { object: THREE.Object3D; lift: number } | null => {
      if (!target) return null;
      if (target.startsWith('npc:')) {
        const rig = rigs.get(target.slice(4) as SceneCharacterId);
        return rig && rig.visibleInScene ? { object: rig.root, lift: 2.05 } : null;
      }
      const lState = laptopStateRef.current;
      switch (target) {
        case 'handbook': return { object: office.anchors.handbook, lift: 0.15 };
        case 'laptop': return { object: lState === 'meeting_table' || laptopPlacedRef.current ? office.anchors.meeting_laptop : office.anchors.pc_desk, lift: 0.36 };
        case 'desk_phone': return { object: office.anchors.phone, lift: 0.2 };
        case 'smartphone': return { object: office.anchors.mobile_phone, lift: 0.14 };
        case 'side_pc': return { object: office.anchors.pc_colleague, lift: 0.45 };
        case 'hdmi_connector': return { object: office.anchors.meeting_hdmi, lift: 0.28 };
        case 'meeting_table': return { object: office.anchors.meeting_table, lift: 0.3 };
        case 'meeting_laptop': return { object: office.anchors.meeting_laptop, lift: 0.36 };
        default: return null;
      }
    };

    // Within PERSONAL_SPACE_M of someone, only moves that step away are allowed.
    const clearOfPeople = (x: number, z: number, fromX = playerPos.x, fromZ = playerPos.z) => {
      for (const rig of rigs.values()) {
        if (!rig.visibleInScene || rig.opacity < 0.5) continue;
        const after = Math.hypot(x - rig.root.position.x, z - rig.root.position.z);
        const before = Math.hypot(fromX - rig.root.position.x, fromZ - rig.root.position.z);
        if (after < PERSONAL_SPACE_M - 0.06 && after < before) return false;
      }
      return true;
    };
    // Both sides and both edges of the laptop, including the forearms. A centre ray misses corners.
    const laptopClear = (x: number, z: number, yaw = playerRig.root.rotation.y) => {
      for (const forward of [0.14, CARRY_REACH_M]) for (const side of [-0.25, 0, 0.25]) {
        if (!collision.isFree(x + Math.sin(yaw) * forward + Math.cos(yaw) * side,
          z + Math.cos(yaw) * forward - Math.sin(yaw) * side, 0.04)) return false;
      }
      return true;
    };
    const playerCanStand = (x: number, z: number, fromX: number, fromZ: number, carrying: boolean) =>
      clearOfPeople(x, z, fromX, fromZ) && (!carrying || laptopClear(x, z));

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      // Sampling continues while paused; its wall time never advances animations or movement.
      if (pausedRef.current) {
        lastTime = now;
        keysDown.clear();
        playerVelocity.set(0, 0);
        dragging = false;
        frameId = window.setTimeout(tick, 50);
        return;
      }
      const frameSeconds = (now - lastTime) / 1000;
      // One bounded delta for movement AND gait; software WebGL must not move faster than its feet.
      const dt = Math.min(.18, frameSeconds);
      const walkSeconds = dt;
      lastTime = now;
      elapsed += dt;

      const currentPreset = presetRef.current;
      const currentViewMode = viewModeRef.current;

      // WASD / Arrow walking. The meeting room is part of the office: the player walks in and
      // out on their own, and the camera never cuts or moves them.
      let isPlayerMoving = false;
      const beforePlayerX = playerPos.x, beforePlayerZ = playerPos.z;
      const canWalk = furnished && !controlsLockedRef.current && WALKABLE_PRESETS.includes(currentPreset);
      const carrying = laptopStateRef.current === 'carrying' && !laptopPlacedRef.current;

      // Turning on the spot with the laptop next to a wall or desk: step back until it is clear.
      if (canWalk && carrying && !laptopClear(playerPos.x, playerPos.z)) {
        const bodyYaw = playerRig.root.rotation.y;
        const back = collision.move(playerPos.x, playerPos.z, -Math.sin(bodyYaw) * 0.6 * walkSeconds,
          -Math.cos(bodyYaw) * 0.6 * walkSeconds, PERSON_RADIUS_M);
        if (clearOfPeople(back.x, back.z)) { playerPos.x = back.x; playerPos.z = back.z; }
      }

      if (canWalk) {
        if (keysDown.has('KeyQ')) playerYaw += dt * 1.9;
        if (keysDown.has('KeyE')) playerYaw -= dt * 1.9;

        let forwardInput = 0;
        let strafeInput = 0;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) forwardInput += 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) forwardInput -= 1;
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) strafeInput += 1;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) strafeInput -= 1;

        if (forwardInput !== 0 || strafeInput !== 0 || playerVelocity.length() > 0.01) {
          const len = Math.hypot(forwardInput, strafeInput) || 1;
          const nf = forwardInput / len;
          const ns = strafeInput / len;

          const speed = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') ? 1.65 : 1.05;
          const forwardX = -Math.sin(playerYaw);
          const forwardZ = -Math.cos(playerYaw);
          const rightX = Math.cos(playerYaw);
          const rightZ = -Math.sin(playerYaw);

          const ease = 1 - Math.exp(-10 * dt);
          playerVelocity.x = THREE.MathUtils.lerp(playerVelocity.x, (forwardX * nf + rightX * ns) * speed, ease);
          playerVelocity.y = THREE.MathUtils.lerp(playerVelocity.y, (forwardZ * nf + rightZ * ns) * speed, ease);
          const nextX = playerPos.x + playerVelocity.x * walkSeconds;
          const nextZ = playerPos.z + playerVelocity.y * walkSeconds;
          avatarYaw = currentViewMode === 'first' ? playerYaw : Math.atan2(-playerVelocity.x, -playerVelocity.y);

          // People are solid too, and a carried laptop must not poke into furniture or glass. Check in
          // 10 cm steps: a slow frame can cover half a metre, and you still get right up to the edge.
          const dx = nextX - playerPos.x, dz = nextZ - playerPos.z;
          const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
          let x = playerPos.x, z = playerPos.z;
          for (let i = 0; i < steps; i++) {
            const step = collision.move(x, z, dx / steps, dz / steps, PERSON_RADIUS_M);
            if (playerCanStand(step.x, step.z, x, z, carrying)) { x = step.x; z = step.z; }
            else if (playerCanStand(step.x, z, x, z, carrying)) x = step.x;
            else if (playerCanStand(x, step.z, x, z, carrying)) z = step.z;
            else break;
          }
          playerPos.x = x;
          playerPos.z = z;

          const room = layout.meetingBounds;
          const inside = x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ;
          if (inside && !wasInMeetingRoom) onWalkIntoMeetingRef.current();
          if (!inside && wasInMeetingRoom) onWalkOutOfMeetingRef.current();
          wasInMeetingRoom = inside;
        }
      } else {
        keysDown.clear();
        playerVelocity.set(0, 0);
      }
      const playerSpeed = dt > 0 ? Math.hypot(playerPos.x - beforePlayerX, playerPos.z - beforePlayerZ) / dt : 0;
      isPlayerMoving = playerSpeed > 0.025;
      if (!isPlayerMoving) avatarYaw = playerYaw;
      // Test the whole turn, not just its endpoint: a laptop corner can sweep through a desk.
      if (carrying) {
        const bodyYaw = playerRig.root.rotation.y;
        const difference = Math.atan2(Math.sin(avatarYaw + Math.PI - bodyYaw), Math.cos(avatarYaw + Math.PI - bodyYaw));
        const steps = Math.max(1, Math.ceil(Math.abs(difference) / (Math.PI / 18)));
        for (let step = 1; step <= steps; step++) {
          if (!laptopClear(playerPos.x, playerPos.z, bodyYaw + difference * step / steps)) {
            avatarYaw = bodyYaw - Math.PI;
            break;
          }
        }
      }

      // The avatar rig always updates (its anchors carry the laptop and cable in 1st person too).
      const lState = laptopStateRef.current;
      const placed = lState === 'carrying' && laptopPlacedRef.current;
      const inHands = lState === 'carrying' && !placed;
      const stage = hdmiStageRef.current;
      updatePlayerAvatarRig(playerRig, playerPos, avatarYaw, isPlayerMoving, dt, elapsed, {
        carryingLaptop: inHands,
        holdingCable: stage === 'held',
        speed: playerSpeed,
      });
      playerRig.root.visible = currentViewMode === 'third' && currentPreset !== 'pc' && currentPreset !== 'phone';
      playerRig.root.updateMatrixWorld(true);

      // Camera
      if (previewRef.current) {
        targetCamPos.set(3.8, 2.3, 6.65);
        targetLookPos.set(-4.8, 1, -3.4);
      } else if (currentPreset === 'pc' || currentPreset === 'phone') {
        // Close-up on the device the player is standing at (they are already within reach).
        const preset = presets[currentPreset];
        targetCamPos.copy(preset.pos);
        targetLookPos.copy(preset.look);
      } else {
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

      // Laptop placement: desk, carried on the forearms, or on the meeting table.
      if (lState !== lastLaptopState) {
        office.setDockedDisplays(lState === 'desk');
        if (lState === 'meeting_table') connectedAt = elapsed;
        lastLaptopState = lState;
      }
      office.deskLaptopGroup.visible = lState === 'desk';
      office.deskDockHitProxy.visible = inHands;
      office.meetingLaptopGroup.visible = lState === 'meeting_table' || placed;
      office.meetingConnectedCable.visible = lState === 'meeting_table';
      // Set down but unplugged, a click on the laptop plugs the held cable in; once connected it opens Windows.
      office.meetingLaptopHit.userData.interactType = placed ? 'meeting_laptop' : 'pc_desk';
      office.meetingTableHit.visible = inHands;
      carriedLaptopMesh.visible = inHands;
      if (carriedLaptopMesh.visible) {
        playerRig.carryAnchor.getWorldPosition(carriedLaptopMesh.position);
        playerRig.carryAnchor.getWorldQuaternion(carriedLaptopMesh.quaternion);
      }
      office.smartphone.visible = !smartphoneHeldRef.current;

      // HDMI: loose on the table, in the player's hand (cable stays in the hub), or plugged in.
      office.meetingHdmiLooseGroup.visible = stage === 'loose';
      office.meetingHdmiHitProxy.visible = stage === 'loose';
      if (stage === 'held') {
        playerRig.rightHand.getWorldPosition(handWorld);
        office.setHeldCable(handWorld, playerYaw + Math.PI);
        office.hubPortWorld(hubWorld);
        if (floorDistance(hubWorld, playerPos) > HDMI_CABLE_REACH_M) {
          if (!hdmiDropReported) { hdmiDropReported = true; onHdmiDroppedRef.current(); }
        } else {
          hdmiDropReported = false;
        }
      } else {
        office.setHeldCable(null);
        hdmiDropReported = false;
      }
      const hdmiHex = lState === 'meeting_table' ? 0x10b981 : stage === 'held' ? 0x38bdf8 : 0xf59e0b;
      office.meetingHdmiLedMat.color.setHex(hdmiHex);
      office.meetingHdmiLedMat.emissive.setHex(hdmiHex);
      // Port light pulses for two seconds after plugging in, then stays softly lit.
      const sinceConnect = elapsed - connectedAt;
      office.portGlowMat.emissiveIntensity = lState !== 'meeting_table' ? 0
        : sinceConnect < 2 ? 1.2 + Math.sin(sinceConnect * 14) * 0.8 : 0.9;

      // Animate desk telephone handset lift + LED color
      const phoneLiftY = phoneActiveRef.current ? 0.19 : 0.082;
      const phoneLiftRot = phoneActiveRef.current ? 0.42 : 0;
      office.phoneHandset.position.y = THREE.MathUtils.lerp(office.phoneHandset.position.y, phoneLiftY, camDamp);
      office.phoneHandset.rotation.z = THREE.MathUtils.lerp(office.phoneHandset.rotation.z, phoneLiftRot, camDamp);
      office.phoneLedMat.color.setHex(phoneActiveRef.current ? 0xf59e0b : 0x10b981);
      office.phoneLedMat.emissive.setHex(phoneActiveRef.current ? 0xf59e0b : 0x10b981);

      // NPCs look toward the player's actual position
      syncCharacterTargets();
      playerHeadPos.set(playerPos.x, 1.48, playerPos.z);
      rigs.forEach((rig) => {
        updateCharacterRig(rig, dt, elapsed, playerHeadPos);
      });

      // Objective marker and the HUD direction arrow, both from the real world target.
      const anchor = previewRef.current ? null : objectiveAnchor(objectiveRef.current?.target ?? null);
      const star = office.objectiveStar;
      star.visible = !!anchor;
      if (anchor) {
        anchor.object.getWorldPosition(starWorld);
        star.position.set(starWorld.x, starWorld.y + anchor.lift + Math.sin(elapsed * 2.4) * 0.025, starWorld.z);
        const near = floorDistance(starWorld, playerPos);
        (star.material as THREE.SpriteMaterial).opacity = near < 1.1 ? 0.45 : 0.9;
        if (++guideFrame % 4 === 0) {
          camera.getWorldDirection(camForward);
          const toX = starWorld.x - camera.position.x;
          const toZ = starWorld.z - camera.position.z;
          const bearing = Math.atan2(camForward.x * toZ - camForward.z * toX, camForward.x * toX + camForward.z * toZ);
          if (guideArrowRef.current) guideArrowRef.current.style.transform = `rotate(${bearing.toFixed(3)}rad)`;
          if (guideDistanceRef.current) guideDistanceRef.current.textContent = formatGuideDistance(near);
        }
      } else if (guideDistanceRef.current && guideDistanceRef.current.textContent) {
        guideDistanceRef.current.textContent = '';
      }
      // No arrow when the target is not in the office right now (for example someone still walking in).
      if (guideArrowRef.current) guideArrowRef.current.style.visibility = anchor ? 'visible' : 'hidden';

      // First-person: your forearms and the laptop, drawn over the office after a depth clear.
      const fpShown = !!fpCarry && inHands && currentViewMode === 'first' && WALKABLE_PRESETS.includes(currentPreset)
        && !previewRef.current;
      // The physical laptop on the hidden avatar's forearms stays in place but off camera meanwhile.
      const worldLaptopLayer = fpShown ? 1 : 0;
      if (carriedLaptopMesh.layers.mask !== 1 << worldLaptopLayer) {
        carriedLaptopMesh.traverse(object => object.layers.set(worldLaptopLayer));
      }
      if (fpCarry) {
        fpCarry.root.visible = fpShown;
        fpCarry.root.position.copy(camera.position);
        fpCarry.root.quaternion.copy(camera.quaternion);
      }
      if (fpShown) {
        renderer.autoClear = false;
        renderer.clear();
        renderer.render(scene, camera);
        renderer.clearDepth();
        renderer.render(fpScene, camera);
        renderer.autoClear = true;
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      worldRef.current = null;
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
      characterModels.dispose();
      fpCarry?.dispose();
      disposeObjectResources(fpScene);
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

  const showGuide = !preview && !controlsLocked && objective;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        data-testid="office-canvas-mount"
        aria-busy={!webglFallback && assetStatus === "loading"}
        className="w-full h-full"
      />
      {showGuide && (
        <div
          role="status"
          aria-label="Current task"
          data-testid="objective-guide"
          data-objective={objective.id}
          className="pointer-events-none fixed top-4 left-4 z-30 max-w-[300px] rounded-xl bg-stone-950/72 border border-white/10 px-3.5 py-2.5 text-stone-100 shadow-lg"
        >
          <div className="flex items-start gap-2.5">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" fill="currentColor">
              <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
            </svg>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-snug">{objective.title}</p>
              <p className="text-[11.5px] text-stone-300 leading-snug mt-0.5">{objective.detail}</p>
            </div>
          </div>
          {objective.target && (
            <div className="mt-1.5 pl-6.5 flex items-center gap-1.5 text-[11px] text-amber-200/90">
              <svg ref={guideArrowRef} aria-hidden="true" viewBox="0 0 24 24" className="w-3.5 h-3.5 transition-transform duration-150"
                fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
              </svg>
              <span ref={guideDistanceRef} />
            </div>
          )}
        </div>
      )}
      {(webglFallback || assetStatus === "partial") && (
        <div className={webglFallback ? "absolute inset-0 grid place-content-center bg-stone-200 text-center text-stone-700" : "absolute left-3 bottom-24 rounded-lg bg-white/95 px-3 py-2 text-xs text-stone-800"}>
          <p role="status" className="font-semibold">{webglFallback ? "The 3D office can't run on this device." : "Some office models could not load."}</p>
          {webglFallback && !controlsLocked && (
            <nav aria-label="Office tools" className="mt-3 flex flex-wrap justify-center gap-2 px-4">
              {([["pc_desk", "Work laptop"], ["pc_colleague", "Side PC"], ["handbook", "Handbook"],
                ["phone", "Desk phone"], ["mobile_phone", "Your phone"], ["meeting", "Meeting room"]] as const).map(([target, label]) => (
                <button key={target} type="button" onClick={() => onSelectObject(target)}
                  className="rounded-lg bg-stone-800 px-3 py-2 text-sm text-white">{label}</button>
              ))}
            </nav>
          )}
        </div>
      )}
      {hoverTip && !controlsLocked && (
        <div
          className="pointer-events-none fixed z-30 px-2 py-0.5 rounded bg-stone-900/85 text-stone-50 text-[11.5px] font-medium tracking-tight whitespace-nowrap"
          style={{ left: hoverTip.x + 14, top: hoverTip.y - 12 }}
        >
          {hoverTip.label}
          {hoverTip.far && <span className="text-stone-400 font-normal"> · walk closer</span>}
          {!hoverTip.far && hoverTip.blocked && <span className="text-stone-400 font-normal"> · behind the wall</span>}
        </div>
      )}
    </div>
  );
}
