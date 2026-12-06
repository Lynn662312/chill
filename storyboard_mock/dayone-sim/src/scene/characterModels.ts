import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { RoleType, SceneCharacterId } from '../types/simulation';

// Both the developer server and the production build serve these authored assets from public/.
export const CHARACTER_MODEL_FILES = {
  sales: 'characters/sales.glb',
  product_analyst: 'characters/product-analyst.glb',
  boss: 'characters/boss.glb',
  manager: 'characters/manager.glb',
  customer_bakery: 'characters/customer-bakery.glb',
  customer_cafe: 'characters/customer-cafe.glb',
} as const;
export type CharacterModelId = keyof typeof CHARACTER_MODEL_FILES;

export type ModelUsage = 'player' | 'npc';

// The player wears their own role's model. In the Product Analyst shift, Sales Alex wears sales.glb.
// Sales mode has no Sales Alex NPC, so sales.glb never appears twice.
export function characterModelFor(role: RoleType, who: 'player' | SceneCharacterId): CharacterModelId | null {
  if (who === 'player') return role === 'sales' ? 'sales' : 'product_analyst';
  if (who === 'mock_sales') return role === 'analyst' ? 'sales' : null;
  if (who === 'customer_handicraft') return 'customer_bakery';
  return who;
}

// Humanoid bones, matched by normalised name across Mixamo, VRM (J_Bip_*), Unity humanoid and Rigify.
const BONE_NAMES: Record<string, string[]> = {
  hips: ['hips', 'pelvis', 'jbipchips'],
  spine: ['spine', 'jbipcspine'],
  head: ['head', 'jbipchead'],
  leftUpperArm: ['leftarm', 'leftupperarm', 'upperarml', 'jbiplupperarm'],
  leftLowerArm: ['leftforearm', 'leftlowerarm', 'forearml', 'jbipllowerarm'],
  leftHand: ['lefthand', 'handl', 'jbiplhand'],
  rightUpperArm: ['rightarm', 'rightupperarm', 'upperarmr', 'jbiprupperarm'],
  rightLowerArm: ['rightforearm', 'rightlowerarm', 'forearmr', 'jbiprlowerarm'],
  rightHand: ['righthand', 'handr', 'jbiprhand'],
  leftUpperLeg: ['leftupleg', 'leftupperleg', 'thighl', 'jbiplupperleg'],
  leftLowerLeg: ['leftleg', 'leftlowerleg', 'shinl', 'jbipllowerleg'],
  rightUpperLeg: ['rightupleg', 'rightupperleg', 'thighr', 'jbiprupperleg'],
  rightLowerLeg: ['rightleg', 'rightlowerleg', 'shinr', 'jbiprlowerleg'],
};
export const REQUIRED_BONES = Object.keys(BONE_NAMES);

export type ClipName = 'idle' | 'walk' | 'carry' | 'walkCarry' | 'sit' | 'talk';
const AUTHORED_CLIPS: Record<ClipName, string> = {
  idle: 'Idle_Stand', walk: 'Walk', carry: 'Carry_Laptop', walkCarry: 'Walk_Carry_Laptop', sit: 'Idle_Sit', talk: 'Talk_Gesture',
};
const CLIP_PATTERNS: Record<ClipName, RegExp> = {
  idle: /idle|stand/i,
  walk: /walk/i,
  carry: /carry|hold/i,
  walkCarry: /walk.*carry|carry.*walk/i,
  sit: /sit/i,
  talk: /talk|speak/i,
};
// The player must be able to walk and carry the laptop. NPCs must stand and walk; sitting is used when present.
export const REQUIRED_CLIPS: Record<ModelUsage, ClipName[]> = {
  player: ['idle', 'walk', 'carry'],
  npc: ['idle', 'walk'],
};

// Real-world limits in metres for an adult with feet on the origin.
export const MODEL_HEIGHT_RANGE_M: [number, number] = [1.45, 2.05];
const FEET_TOLERANCE_M = 0.05;
const CENTRE_TOLERANCE_M = 0.2;

export interface ModelCheck {
  ok: boolean;
  problems: string[];
  height: number;
  bones: Partial<Record<string, THREE.Bone>>;
  clips: Partial<Record<ClipName, THREE.AnimationClip>>;
}

const normalise = (name: string) => name.toLowerCase().replace(/^mixamorig\d*[:_]?/, '').replace(/[\s_.:-]/g, '');

/** Scale, origin, skeleton and clip-name checks. Pure: runs in Node tests without WebGL. */
export function checkCharacterModel(scene: THREE.Object3D, animations: THREE.AnimationClip[], usage: ModelUsage): ModelCheck {
  const problems: string[] = [];
  scene.updateMatrixWorld(true);

  const box = new THREE.Box3();
  let skinned = 0;
  scene.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const skin = object as THREE.SkinnedMesh;
    if (skin.isSkinnedMesh) {
      if (!mesh.geometry.hasAttribute('skinIndex') || !mesh.geometry.hasAttribute('skinWeight')) {
        problems.push('skinned mesh has no joint indices or weights');
        return;
      }
      skinned++;
      // Exporters may store vertices relative to the armature. Measure the body after skinning.
      skin.computeBoundingBox();
      box.union(skin.boundingBox!.clone().applyMatrix4(skin.matrixWorld));
    } else {
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
    }
  });
  const height = box.isEmpty() ? 0 : box.max.y - box.min.y;
  const [minH, maxH] = MODEL_HEIGHT_RANGE_M;
  if (box.isEmpty()) problems.push('no meshes');
  else {
    if (height < minH || height > maxH) problems.push(`height ${height.toFixed(2)} m is outside ${minH}-${maxH} m (check export units)`);
    if (Math.abs(box.min.y) > FEET_TOLERANCE_M) problems.push(`feet are at y=${box.min.y.toFixed(2)} m, not on the origin`);
    const centre = box.getCenter(new THREE.Vector3());
    if (Math.hypot(centre.x, centre.z) > CENTRE_TOLERANCE_M) {
      problems.push(`body centre is ${Math.hypot(centre.x, centre.z).toFixed(2)} m from the origin`);
    }
  }
  if (!skinned) problems.push('no skinned mesh');

  const bones: ModelCheck['bones'] = {};
  scene.traverse(object => {
    if (!(object as THREE.Bone).isBone) return;
    const key = normalise(object.name);
    for (const [bone, names] of Object.entries(BONE_NAMES)) {
      if (!bones[bone] && names.includes(key)) bones[bone] = object as THREE.Bone;
    }
  });
  const missingBones = REQUIRED_BONES.filter(bone => !bones[bone]);
  if (missingBones.length) problems.push('missing bones: ' + missingBones.join(', '));

  const clips: ModelCheck['clips'] = {};
  for (const [name, pattern] of Object.entries(CLIP_PATTERNS) as [ClipName, RegExp][]) {
    const clip = animations.find(candidate => candidate.name === AUTHORED_CLIPS[name] && candidate.duration > 0)
      ?? animations.find(candidate => pattern.test(candidate.name) && candidate.duration > 0);
    if (clip) clips[name] = clip;
  }
  const missingClips = REQUIRED_CLIPS[usage].filter(name => !clips[name]);
  if (missingClips.length) {
    problems.push(`missing animations: ${missingClips.join(', ')} (found ${animations.map(clip => clip.name).join(', ') || 'none'})`);
  }
  return { ok: problems.length === 0, problems, height, bones, clips };
}

export interface CharacterModelInstance {
  id: CharacterModelId;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<ClipName, THREE.AnimationAction>>;
  current: ClipName | null;
  bones: ModelCheck['bones'];
}

export type CharacterModelResult =
  | { ok: true; instance: CharacterModelInstance }
  | { ok: false; id: CharacterModelId; problems: string[] };

type Parsed = { scene: THREE.Group; animations: THREE.AnimationClip[] };

// One fetch per file per workplace.
export class CharacterModels {
  private files = new Map<CharacterModelId, Promise<Parsed | string>>();
  private disposed = false;

  private fetchModel(id: CharacterModelId) {
    let pending = this.files.get(id);
    if (!pending) {
      pending = (async () => {
        const response = await fetch(new URL(CHARACTER_MODEL_FILES[id], document.baseURI).href);
        if (!response.ok) return `not found (HTTP ${response.status})`;
        const bytes = await response.arrayBuffer();
        // A dev server answers unknown paths with index.html; only a real binary glTF is parsed.
        if (new TextDecoder().decode(bytes.slice(0, 4)) !== 'glTF') return 'not a binary glTF/VRM file';
        const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
        return { scene: gltf.scene, animations: gltf.animations };
      })().catch(error => 'failed to load: ' + (error instanceof Error ? error.message : String(error)));
      this.files.set(id, pending);
    }
    return pending;
  }

  async load(id: CharacterModelId, usage: ModelUsage): Promise<CharacterModelResult> {
    const parsed = await this.fetchModel(id);
    if (typeof parsed === 'string') return { ok: false, id, problems: [parsed] };
    const root = clone(parsed.scene);
    const check = checkCharacterModel(root, parsed.animations, usage);
    if (!check.ok || this.disposed) return { ok: false, id, problems: check.problems };
    root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Skinned bounds are the bind pose: never cull a walking character at the frustum edge.
      mesh.frustumCulled = false;
    });
    root.userData.assetSource = 'character-glb';
    root.userData.assetId = id;
    const mixer = new THREE.AnimationMixer(root);
    const actions: CharacterModelInstance['actions'] = {};
    for (const [name, clip] of Object.entries(check.clips) as [ClipName, THREE.AnimationClip][]) {
      actions[name] = mixer.clipAction(clip);
    }
    return { ok: true, instance: { id, root, mixer, actions, current: null, bones: check.bones } };
  }

  dispose() {
    this.disposed = true;
    this.files.clear();
  }
}

/** Cross-fade to a clip, falling back to idle when the model has no such clip. */
export function playClip(model: CharacterModelInstance, wanted: ClipName) {
  const name: ClipName = model.actions[wanted] ? wanted : 'idle';
  if (model.current === name) return;
  const next = model.actions[name];
  if (!next) return;
  const previous = model.current ? model.actions[model.current] : null;
  next.reset().setEffectiveWeight(1).play();
  if (previous) previous.crossFadeTo(next, 0.25, false);
  model.current = name;
}
