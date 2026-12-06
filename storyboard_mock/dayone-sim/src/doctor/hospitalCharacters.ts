import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { BED_TOP, OR_TABLE_TOP } from './hospitalAssets';

export type HospitalCharFile =
  | 'boss'
  | 'customer-bakery'
  | 'customer-cafe'
  | 'manager'
  | 'product-analyst'
  | 'sales';

export type HospitalClipName =
  | 'Idle_Stand'
  | 'Walk'
  | 'Walk_Fast'
  | 'Talk_Gesture'
  | 'Nod_Agree'
  | 'Wave_Greeting';

export interface DressCode {
  scrubs?: string;
  capMask?: boolean;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();

let poplinRoughTex: THREE.Texture | null = null;
let poplinNormalTex: THREE.Texture | null = null;

function getScrubTextures(baseUrl: string) {
  if (!poplinRoughTex) {
    poplinRoughTex = texLoader.load(`${baseUrl}textures/stretch_poplin_rough.png`);
    poplinRoughTex.wrapS = poplinRoughTex.wrapT = THREE.RepeatWrapping;
    poplinRoughTex.repeat.set(3, 3);
  }
  if (!poplinNormalTex) {
    poplinNormalTex = texLoader.load(`${baseUrl}textures/stretch_poplin_nor.png`);
    poplinNormalTex.wrapS = poplinNormalTex.wrapT = THREE.RepeatWrapping;
    poplinNormalTex.repeat.set(3, 3);
  }
  return { roughnessMap: poplinRoughTex, normalMap: poplinNormalTex };
}

interface ParsedCharacter {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const parsedCache = new Map<string, Promise<ParsedCharacter>>();

function loadCharacterGlb(id: HospitalCharFile, baseUrl: string): Promise<ParsedCharacter> {
  const url = `${baseUrl}characters/${id}.glb`;
  let pending = parsedCache.get(url);
  if (!pending) {
    pending = loader.loadAsync(url).then((gltf) => ({
      scene: gltf.scene,
      animations: gltf.animations,
    }));
    parsedCache.set(url, pending);
  }
  return pending;
}

const norm = (name: string) =>
  name
    .toLowerCase()
    .replace(/^mixamorig\d*[:_]?/, '')
    .replace(/[\s_.:-]/g, '');

const BONE_MAP: Record<string, string[]> = {
  hips: ['hips', 'pelvis', 'jbipchips'],
  spine: ['spine', 'spine1', 'jbipcspine'],
  chest: ['chest', 'spine2', 'jbipcchest'],
  upperChest: ['upperchest', 'jbipcupperchest'],
  head: ['head', 'jbipchead'],
  leftEye: ['lefteye', 'jbipleye'],
  rightEye: ['righteye', 'jbipreye'],
  leftShoulder: ['leftshoulder', 'shoulderl', 'jbiplshoulder'],
  rightShoulder: ['rightshoulder', 'shoulderr', 'jbiprshoulder'],
  leftUpperArm: ['leftarm', 'leftupperarm', 'upperarml', 'jbiplupperarm'],
  rightUpperArm: ['rightarm', 'rightupperarm', 'upperarmr', 'jbiprupperarm'],
  leftLowerArm: ['leftforearm', 'leftlowerarm', 'forearml', 'jbipllowerarm'],
  rightLowerArm: ['rightforearm', 'rightlowerarm', 'forearmr', 'jbiprlowerarm'],
  leftUpperLeg: ['leftupleg', 'leftupperleg', 'thighl', 'jbiplupperleg'],
  rightUpperLeg: ['rightupleg', 'rightupperleg', 'thighr', 'jbiprupperleg'],
  leftLowerLeg: ['leftleg', 'leftlowerleg', 'shinl', 'jbipllowerleg'],
  rightLowerLeg: ['rightleg', 'rightlowerleg', 'shinr', 'jbiprlowerleg'],
  leftFoot: ['leftfoot', 'footl', 'jbiplfoot'],
  rightFoot: ['rightfoot', 'footr', 'jbiprfoot'],
};

const SCRUB_BONE_KEYS = new Set([
  'hips',
  'spine',
  'chest',
  'upperChest',
  'leftShoulder',
  'rightShoulder',
  'leftUpperArm',
  'rightUpperArm',
  'leftUpperLeg',
  'rightUpperLeg',
  'leftLowerLeg',
  'rightLowerLeg',
]);

function mapBones(root: THREE.Object3D): Record<string, THREE.Object3D> {
  const found: Record<string, THREE.Object3D> = {};
  root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    const k = norm(o.name);
    for (const [key, aliases] of Object.entries(BONE_MAP)) {
      if (!found[key] && aliases.includes(k)) found[key] = o;
    }
  });
  return found;
}

function addWovenScrubs(model: THREE.Object3D, color: string, baseUrl: string) {
  const { roughnessMap, normalMap } = getScrubTextures(baseUrl);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.88,
    metalness: 0.02,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  for (const body of meshes) {
    const geo = body.geometry.clone();
    const skinIndex = geo.attributes.skinIndex;
    const skinWeight = geo.attributes.skinWeight;
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    if (!skinIndex || !skinWeight || !nrm) continue;

    const boneCovered = body.skeleton.bones.map((b) => {
      const k = norm(b.name);
      for (const key of SCRUB_BONE_KEYS) {
        if (BONE_MAP[key]?.includes(k)) return true;
      }
      return false;
    });

    const covered = new Uint8Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      let best = 0;
      let w = -1;
      for (let k = 0; k < 4; k++) {
        const wk = skinWeight.getComponent(v, k);
        if (wk > w) {
          w = wk;
          best = skinIndex.getComponent(v, k);
        }
      }
      covered[v] = boneCovered[best] ? 1 : 0;
    }

    const index = geo.index ? Array.from(geo.index.array) : [...Array(pos.count).keys()];
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      if (covered[index[i]] && covered[index[i + 1]] && covered[index[i + 2]]) {
        kept.push(index[i], index[i + 1], index[i + 2]);
      }
    }
    if (!kept.length) continue;

    for (let v = 0; v < pos.count; v++) {
      pos.setXYZ(
        v,
        pos.getX(v) + nrm.getX(v) * 0.02,
        pos.getY(v) + nrm.getY(v) * 0.02,
        pos.getZ(v) + nrm.getZ(v) * 0.02
      );
    }
    geo.setIndex(kept);
    for (const key of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(key)) geo.deleteAttribute(key);
    }
    geo.clearGroups();
    const scrubs = new THREE.SkinnedMesh(geo, material);
    scrubs.name = 'scrubs';
    scrubs.castShadow = true;
    scrubs.receiveShadow = true;
    scrubs.frustumCulled = false;
    body.parent!.add(scrubs);
    scrubs.bind(body.skeleton, body.bindMatrix);
  }
}

function addCapAndMask(model: THREE.Object3D, bones: Record<string, THREE.Object3D>, capColor = '#3c8f72') {
  const head = bones.head;
  if (!head) return;
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const local = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const eyes =
    bones.leftEye && bones.rightEye
      ? local(bones.leftEye).add(local(bones.rightEye)).multiplyScalar(0.5)
      : local(head).add(new THREE.Vector3(0, 0.1, 0.08));
  const center = eyes.clone().add(new THREE.Vector3(0, 0.01, -0.075));
  const group = new THREE.Group();
  group.name = 'cap-mask';
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.114, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.92 })
  );
  cap.scale.set(1, 0.95, 1.12);
  cap.position.copy(center).add(new THREE.Vector3(0, 0.03, -0.005));
  const mask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.094, 0.086, 0.086, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    new THREE.MeshStandardMaterial({ color: '#b8e1f0', roughness: 0.92, side: THREE.DoubleSide })
  );
  mask.scale.set(1, 1, 1.05);
  mask.position.copy(center).add(new THREE.Vector3(0, -0.07, 0.008));
  cap.castShadow = mask.castShadow = true;
  group.add(cap, mask);
  model.add(group);
  head.attach(group);
}

/**
 * Animated hospital person using the verified embedded-animation character GLBs.
 * Evaluates Idle_Stand immediately on creation so ZERO characters ever appear in T-pose.
 */
export class HospitalPerson {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<HospitalClipName, THREE.AnimationAction>();
  private base: HospitalClipName = 'Idle_Stand';
  private gesture: THREE.AnimationAction | null = null;
  private speed = 0;

  constructor(readonly model: THREE.Object3D, clips: THREE.AnimationClip[], phase = 0) {
    this.mixer = new THREE.AnimationMixer(model);
    const wanted: HospitalClipName[] = [
      'Idle_Stand',
      'Walk',
      'Walk_Fast',
      'Talk_Gesture',
      'Nod_Agree',
      'Wave_Greeting',
    ];
    for (const name of wanted) {
      const clip = clips.find((c) => c.name === name && c.duration > 0);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      if (name === 'Talk_Gesture' || name === 'Nod_Agree' || name === 'Wave_Greeting') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }
    const idle = this.actions.get('Idle_Stand');
    if (idle) {
      idle.reset().setEffectiveWeight(1).play();
      idle.time = phase % Math.max(0.1, idle.getClip().duration);
      // Apply frame 0 immediately so the skeleton leaves bind T-pose before the very first render!
      this.mixer.update(0.016);
      model.updateMatrixWorld(true);
    }
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.gesture) return;
      const baseAction = this.actions.get(this.base);
      if (baseAction) {
        baseAction.reset().setEffectiveWeight(1).play();
        baseAction.crossFadeFrom(this.gesture, 0.3, false);
      }
      this.gesture = null;
    });
  }

  private setBase(want: HospitalClipName) {
    if (want === this.base) return;
    const prev = this.actions.get(this.base);
    const next = this.actions.get(want);
    if (!next) return;
    this.base = want;
    if (this.gesture) return;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    if (!next.isRunning()) next.reset().play();
    if (prev) next.crossFadeFrom(prev, 0.28, false);
  }

  update(dt: number, rawSpeed: number) {
    this.speed += (rawSpeed - this.speed) * (1 - Math.exp(-dt * 6));
    const v = this.speed;
    let want = this.base;
    if (this.base === 'Idle_Stand' && v > 0.32) want = v > 2.6 ? 'Walk_Fast' : 'Walk';
    else if (this.base === 'Walk' && v < 0.12) want = 'Idle_Stand';
    else if (this.base === 'Walk' && v > 2.6) want = 'Walk_Fast';
    else if (this.base === 'Walk_Fast' && v < 2.1) want = v < 0.12 ? 'Idle_Stand' : 'Walk';
    this.setBase(want);
    const current = this.actions.get(this.base);
    if (current && this.base === 'Walk') current.setEffectiveTimeScale(THREE.MathUtils.clamp(v / 1.25, 0.65, 1.8));
    if (current && this.base === 'Walk_Fast') current.setEffectiveTimeScale(THREE.MathUtils.clamp(v / 2.8, 0.75, 1.6));
    this.mixer.update(dt);
  }

  play(name: 'Talk_Gesture' | 'Nod_Agree' | 'Wave_Greeting') {
    const action = this.actions.get(name);
    if (!action) return;
    const from = this.gesture ?? this.actions.get(this.base);
    action.reset().setEffectiveWeight(1).play();
    if (from && from !== action) action.crossFadeFrom(from, 0.25, false);
    this.gesture = action;
  }
}

export async function createHospitalPerson(
  id: HospitalCharFile,
  baseUrl: string,
  dress: DressCode = {},
  phase = 0
) {
  const parsed = await loadCharacterGlb(id, baseUrl);
  const model = cloneSkinned(parsed.scene) as THREE.Group;
  model.name = `hospital-char:${id}`;
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });
  const bones = mapBones(model);
  if (dress.scrubs) addWovenScrubs(model, dress.scrubs, baseUrl);
  if (dress.capMask) addCapAndMask(model, bones, dress.scrubs ?? '#3c8f72');
  const person = new HospitalPerson(model, parsed.animations, phase);
  return { person, model, bones };
}

function rotateBoneAxis(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone?.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  bone.quaternion.premultiply(parentQ.clone().invert().multiply(q).multiply(parentQ));
  bone.updateWorldMatrix(false, true);
}

/**
 * Places a resting ward patient cleanly onto our sculpted hospital-bed.glb mattress
 * with head on the pillow and legs/feet tucked completely beneath the sculpted blanket.
 */
export async function addWardBedPatient(bed: THREE.Object3D, id: HospitalCharFile, baseUrl: string) {
  const parsed = await loadCharacterGlb(id, baseUrl);
  const model = cloneSkinned(parsed.scene) as THREE.Group;
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });
  // Evaluate Idle_Stand once so arms are naturally down at sides instead of T-pose!
  const idle = parsed.animations.find((c) => c.name === 'Idle_Stand');
  if (idle) {
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(idle).play();
    mixer.update(0.2);
  }
  const bones = mapBones(model);
  const X = new THREE.Vector3(1, 0, 0);
  rotateBoneAxis(bones.head, X, 0.14);
  rotateBoneAxis(bones.leftFoot, X, 0.95);
  rotateBoneAxis(bones.rightFoot, X, 0.95);
  // Gently tuck knees & shins slightly downward so shoes NEVER protrude through the blanket
  if (bones.leftLowerLeg) bones.leftLowerLeg.scale.set(0.85, 0.78, 0.85);
  if (bones.rightLowerLeg) bones.rightLowerLeg.scale.set(0.85, 0.78, 0.85);

  const group = new THREE.Group();
  group.name = `ward-patient:${id}`;
  group.add(model);
  model.rotation.x = -Math.PI / 2;
  model.scale.setScalar(0.92);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  // Head resting visibly on sculpted pillow (z ~ -0.94), torso & feet tucked cleanly under sculpted blanket
  model.position.y += BED_TOP - 0.085 - box.min.y;
  model.position.z += -0.94 - box.min.z;
  bed.add(group);
  return group;
}

/**
 * Places our Blender-sculpted draped surgical patient (models/or/patient-draped.glb)
 * directly on the hospital Operating Theatre 1 table — ZERO raw box slabs!
 */
export async function addHospitalTablePatient(table: THREE.Object3D, baseUrl: string) {
  const gltf = await loader.loadAsync(`${baseUrl}models/or/patient-draped.glb`);
  const patient = gltf.scene.clone(true);
  patient.name = 'hospital-or-draped-patient';
  patient.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  patient.position.set(0, OR_TABLE_TOP - 0.03, 0.06);

  // Subtle iodine-prepped skin patch flush inside the fenestration window
  const site = new THREE.Mesh(
    new THREE.PlaneGeometry(0.39, 0.25),
    new THREE.MeshStandardMaterial({ color: '#d79b73', roughness: 0.62 })
  );
  site.rotation.x = -Math.PI / 2;
  site.position.set(0, OR_TABLE_TOP + 0.171, 0.06);
  table.add(patient, site);
  return patient;
}
