// Type declarations for the shared office environment (for TS / React teammates).
import type * as THREE from 'three';

export type InteractionType =
  | 'reception' | 'workstation' | 'computer' | 'telephone' | 'meeting-table'
  | 'planning-board' | 'presentation-screen' | 'manager' | 'npc' | 'document' | (string & {});

export interface InteractionInfo {
  id: string;
  type: InteractionType;
  label: string;
  prompt: string;
  position: [number, number, number];
  radius: number;
  priority: number;
  enabled: boolean;
  state: 'default' | 'active' | 'done' | 'hidden';
  data: Record<string, unknown>;
}

export interface InteractEvent extends InteractionInfo {
  source: 'keyboard' | 'click' | 'api';
}

export interface InteractionDef {
  id: string;
  type: InteractionType;
  label?: string;
  prompt?: string;
  position: [number, number, number];
  radius?: number;
  priority?: number;
  data?: Record<string, unknown>;
  enabled?: boolean;
  onInteract?: (e: InteractEvent) => void;
}

export interface OfficeEvents {
  ready: { assets: Record<string, AssetStatus>; quality: Quality; interactions: string[] };
  progress: { loaded: number; total: number; ratio: number; url: string };
  interact: InteractEvent;
  focus: InteractionInfo | null;
  enter: InteractionInfo;
  leave: InteractionInfo;
  reset: { spawn: string | number[] };
  camera: { mode: CameraMode };
  quality: { pixelRatio: number };
  error: { message: string; error?: unknown };
}

export type Quality = 'low' | 'medium' | 'high';
export type CameraMode = 'follow' | 'overview';
export interface AssetStatus { source: 'glb' | 'placeholder'; file?: string; reason?: string }

export interface OfficeOptions {
  layout?: Record<string, unknown>;
  assets?: Record<string, Record<string, unknown>>;
  assetBaseUrl?: string;
  quality?: 'auto' | Quality;
  ui?: boolean | { loading?: boolean; prompt?: boolean; controlsGuide?: boolean; toolbar?: boolean };
  markers?: 'nearby' | 'all' | 'none';
  nameTags?: boolean;
  spawn?: string | [number, number];
  interactions?: Record<string, (e: InteractEvent) => void>;
  onInteract?: (e: InteractEvent) => void;
  debug?: boolean;
  /** Extra procedural placeholder types for a module, referenced by an asset entry's `placeholder`. */
  placeholderBuilders?: Record<string, (group: THREE.Group, materials: Record<string, THREE.Material>) => void>;
  player?: { walkSpeed?: number; runMultiplier?: number; radius?: number; color?: string };
}

export interface OfficeEnvironment {
  ready: Promise<OfficeEvents['ready']>;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  on<K extends keyof OfficeEvents>(type: K, fn: (detail: OfficeEvents[K]) => void): () => void;
  off<K extends keyof OfficeEvents>(type: K, fn: (detail: OfficeEvents[K]) => void): void;
  onInteract(id: string, fn: (e: InteractEvent) => void): () => void;
  listInteractions(): InteractionInfo[];
  getInteraction(id: string): InteractionInfo | null;
  addInteraction(def: InteractionDef): InteractionInfo;
  removeInteraction(id: string): void;
  setInteractionEnabled(id: string, enabled: boolean): void;
  setInteractionState(id: string, state: InteractionInfo['state']): void;
  /** Relabel a hotspot for a career module. */
  updateInteraction(id: string, patch: { label?: string; prompt?: string; radius?: number; priority?: number; data?: Record<string, unknown> }): InteractionInfo | null;
  triggerInteraction(id: string): boolean;
  walkTo(target: string | [number, number], opts?: { interact?: boolean }): boolean;
  teleport(target: string | [number, number], rotationYDeg?: number): void;
  resetPlayer(): void;
  getPlayerPosition(): [number, number, number];
  getPlayer(): THREE.Object3D;
  setPlayerModel(object: THREE.Object3D): void;
  setInputEnabled(enabled: boolean): void;
  setCameraMode(mode: CameraMode): void;
  addNpc(def: { id: string; name?: string; role?: string; position: [number, number, number]; rotationY?: number; color?: string; interaction?: Partial<InteractionDef> }): THREE.Object3D;
  removeNpc(id: string): void;
  getNpc(id: string): THREE.Object3D | null;
  /** Change an NPC name tag. */
  setNpcInfo(id: string, info: { name?: string; role?: string }): void;
  /** Walk an NPC through [x, z] waypoints; resolves true on arrival. */
  moveNpc(id: string, path: [number, number][], opts?: { speed?: number; rotationY?: number }): Promise<boolean>;
  /** Put an NPC at [x, z] instantly. */
  placeNpc(id: string, at: [number, number], rotationYDeg?: number): boolean;
  setNpcModel(id: string, object: THREE.Object3D): void;
  getObject(id: string): THREE.Object3D | null;
  /** Place a prop at runtime (loads its GLB if needed). */
  addObject(def: { id: string; asset?: string; position: [number, number, number]; rotationY?: number; scale?: number; collider?: false | { size: [number, number]; offset?: [number, number] }; interactions?: Partial<InteractionDef>[] }): Promise<THREE.Object3D>;
  removeObject(id: string): void;
  /** Register or override an asset registry entry (see src/config/assets.js). */
  registerAsset(id: string, entry: Record<string, unknown>): void;
  setSurface(objectId: string, surfaceName: 'screen' | 'board' | string, source: HTMLCanvasElement | HTMLImageElement | THREE.Texture): boolean;
  getAssetReport(): Record<string, AssetStatus>;
  refreshShadows(): void;
  getStats(): { drawCalls: number; triangles: number; geometries: number; textures: number; pixelRatio: number; quality: Quality };
  setDebug(on: boolean): void;
  pause(): void;
  resume(): void;
  dispose(): void;
}

export function createOfficeEnvironment(container: HTMLElement, options?: OfficeOptions): OfficeEnvironment;
export const INTERACTION_TYPES: InteractionType[];
export const defaultLayout: Record<string, unknown>;
export const defaultAssets: Record<string, Record<string, unknown>>;
