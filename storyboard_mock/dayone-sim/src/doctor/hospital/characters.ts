// Real people for the hospital: the character team's rigged VRM 1.0 models
// (ai/objects/<id>/model.vrm on feat/ai-characters) and their VRMA animation clips
// (ai/objects/<id>/animations/*.vrma), with no extra runtime libraries:
//   - VRMA clips are retargeted onto each model's skeleton (both rigs have rest rotations).
//   - Staff get scrubs: a slightly inflated copy of the body mesh, kept only where the
//     torso, upper arms and legs are, skinned to the same skeleton so it moves with them.
//   - Theatre staff get a scrub cap and a surgical mask on the head bone.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CharacterId = 'boss' | 'customer-bakery' | 'customer-cafe' | 'manager' | 'product-analyst' | 'sales';
export type ClipName = 'Idle_Stand' | 'Walk' | 'Walk_Fast' | 'Talk_Gesture' | 'Nod_Agree' | 'Wave_Greeting';

interface Template {
  scene: THREE.Group;
  /** VRM humanoid bone name -> node name. */
  boneNames: Record<string, string>;
  /** Rest-pose model-space rotation of every node, by node name. */
  restWorld: Map<string, THREE.Quaternion>;
  hipsHeight: number;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const templates = new Map<string, Promise<Template>>();

async function humanBoneNames(gltf: GLTF, ext: 'VRMC_vrm' | 'VRMC_vrm_animation') {
  const human: Record<string, { node: number }> = gltf.parser.json.extensions?.[ext]?.humanoid?.humanBones ?? {};
  const names: Record<string, string> = {};
  for (const [bone, def] of Object.entries(human)) {
    const node = (await gltf.parser.getDependency('node', def.node)) as THREE.Object3D;
    names[bone] = node.name;
  }
  return names;
}

function restRotations(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const out = new Map<string, THREE.Quaternion>();
  root.traverse((o) => out.set(o.name, inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()))));
  return out;
}

export function loadTemplate(id: CharacterId, baseUrl: string) {
  const url = `${baseUrl}models/characters/${id}.vrm`;
  if (!templates.has(url)) {
    templates.set(
      url,
      loader.loadAsync(url).then(async (gltf) => {
        const boneNames = await humanBoneNames(gltf, 'VRMC_vrm');
        const restWorld = restRotations(gltf.scene);
        const hips = gltf.scene.getObjectByName(boneNames.hips)!;
        return { scene: gltf.scene, boneNames, restWorld, hipsHeight: hips.getWorldPosition(new THREE.Vector3()).y };
      }),
    );
  }
  return templates.get(url)!;
}

/** A posable copy of a character, with its humanoid bones by VRM name. */
export async function instance(id: CharacterId, baseUrl: string) {
  const template = await loadTemplate(id, baseUrl);
  const model = cloneSkinned(template.scene) as THREE.Group;
  model.name = `character:${id}`;
  const bones: Record<string, THREE.Object3D> = {};
  for (const [vrmName, nodeName] of Object.entries(template.boneNames)) {
    const bone = model.getObjectByName(nodeName);
    if (bone) bones[vrmName] = bone;
  }
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // skinned bounds don't follow the pose
    }
  });
  return { model, bones, template };
}

// ── Static posing (patients) ────────────────────────────────────────────────
const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);

/** Rotate a bone about a model-space axis (call while the model root is unrotated). */
export function rotateBone(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone?.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  bone.quaternion.premultiply(parentQ.clone().invert().multiply(q).multiply(parentQ));
  bone.updateWorldMatrix(false, true);
}

/** From the T-pose to a relaxed pose: arms by the sides, elbows slightly bent. */
export function relaxArms(bones: Record<string, THREE.Object3D>) {
  rotateBone(bones.leftUpperArm, Z, -1.3);
  rotateBone(bones.rightUpperArm, Z, 1.3);
  rotateBone(bones.leftLowerArm, X, -0.15);
  rotateBone(bones.rightLowerArm, X, -0.15);
}

// ── Animation: VRMA clips retargeted to a model ─────────────────────────────
interface ClipSource {
  clip: THREE.AnimationClip;
  /** VRMA node name -> VRM humanoid bone name. */
  boneOf: Map<string, string>;
  restWorld: Map<string, THREE.Quaternion>;
  parentOf: Map<string, string>;
  hipsHeight: number;
  hipsRestPos: THREE.Vector3;
}
const clipSources = new Map<string, Promise<ClipSource>>();

function loadClip(name: ClipName, baseUrl: string) {
  const url = `${baseUrl}models/animations/${name}.vrma`;
  if (!clipSources.has(url)) {
    clipSources.set(
      url,
      loader.loadAsync(url).then(async (gltf) => {
        const names = await humanBoneNames(gltf, 'VRMC_vrm_animation');
        const boneOf = new Map(Object.entries(names).map(([bone, node]) => [node, bone]));
        const parentOf = new Map<string, string>();
        gltf.scene.traverse((o) => o.parent && parentOf.set(o.name, o.parent.name));
        const hips = gltf.scene.getObjectByName(names.hips)!;
        return {
          clip: gltf.animations[0],
          boneOf,
          restWorld: restRotations(gltf.scene),
          parentOf,
          hipsHeight: hips.getWorldPosition(new THREE.Vector3()).y,
          hipsRestPos: hips.position.clone(),
        };
      }),
    );
  }
  return clipSources.get(url)!;
}

/**
 * Retarget a VRMA clip to a model. Per bone: the clip's local rotation q becomes a model-space
 * delta n = Pv·q·Wv⁻¹ (Pv, Wv = the clip rig's rest rotations of parent and bone), then the
 * model's local rotation l = Rp⁻¹·n·Rb (Rp, Rb = the model's rest rotations). Hips keep only the
 * clip's bob (scaled to the model's leg length), so walks stay in place for the engine to move.
 */
function retarget(src: ClipSource, template: Template, name: string) {
  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  for (const track of src.clip.tracks) {
    const [nodeName, prop] = track.name.split('.');
    const bone = src.boneOf.get(nodeName);
    const target = bone && template.boneNames[bone];
    if (!bone || !target) continue;
    if (prop === 'quaternion') {
      const Wv = src.restWorld.get(nodeName)!;
      const Pv = src.restWorld.get(src.parentOf.get(nodeName)!) ?? new THREE.Quaternion();
      const WvInv = Wv.clone().invert();
      const modelNode = template.scene.getObjectByName(target)!;
      const Rb = template.restWorld.get(target)!;
      const RpInv = (template.restWorld.get(modelNode.parent!.name) ?? new THREE.Quaternion()).clone().invert();
      const values = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 4) {
        q.fromArray(track.values, i);
        q.premultiply(Pv).multiply(WvInv); // n
        q.premultiply(RpInv).multiply(Rb); // l
        q.toArray(values, i);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${target}.quaternion`, Array.from(track.times), Array.from(values)));
    } else if (prop === 'position' && bone === 'hips') {
      const modelHips = template.scene.getObjectByName(target)!;
      const scale = template.hipsHeight / src.hipsHeight;
      const RpInv = (template.restWorld.get(modelHips.parent!.name) ?? new THREE.Quaternion()).clone().invert();
      const values = new Float32Array(track.values.length);
      const d = new THREE.Vector3();
      for (let i = 0; i < track.values.length; i += 3) {
        d.fromArray(track.values, i).sub(src.hipsRestPos);
        d.set(0, d.y * scale, 0).applyQuaternion(RpInv).add(modelHips.position);
        d.toArray(values, i);
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${target}.position`, Array.from(track.times), Array.from(values)));
    }
  }
  return new THREE.AnimationClip(name, src.clip.duration, tracks);
}

const ALL_CLIPS: ClipName[] = ['Idle_Stand', 'Walk', 'Walk_Fast', 'Talk_Gesture', 'Nod_Agree', 'Wave_Greeting'];

/** An animated person. `update(dt, speed)` blends idle ↔ walk from the current ground speed. */
export class Person {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  private base: ClipName = 'Idle_Stand';
  private gesture: THREE.AnimationAction | null = null;
  constructor(readonly model: THREE.Object3D, clips: Map<ClipName, THREE.AnimationClip>, phase = 0) {
    this.mixer = new THREE.AnimationMixer(model);
    for (const [name, clip] of clips) {
      const action = this.mixer.clipAction(clip);
      if (name === 'Talk_Gesture' || name === 'Nod_Agree' || name === 'Wave_Greeting') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true; // hold the last frame while cross-fading back
      }
      this.actions.set(name, action);
    }
    const idle = this.actions.get('Idle_Stand')!;
    idle.time = phase;
    idle.play();
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.gesture) return;
      const base = this.actions.get(this.base)!;
      base.reset();
      base.enabled = true;
      base.setEffectiveWeight(1);
      base.play();
      base.crossFadeFrom(this.gesture, 0.3, false);
      this.gesture = null;
    });
  }

  private speed = 0;

  /** Switch the looping base clip with a cross-fade (never restarting a fade from zero). */
  private setBase(want: ClipName) {
    if (want === this.base) return;
    const prev = this.actions.get(this.base)!;
    const next = this.actions.get(want)!;
    this.base = want;
    if (this.gesture) return; // the gesture hands over to the new base when it ends
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    if (!next.isRunning()) next.reset().play();
    next.crossFadeFrom(prev, 0.3, false);
  }

  /** `rawSpeed`: ground speed measured this frame (m/s); smoothed here, with hysteresis. */
  update(dt: number, rawSpeed: number) {
    this.speed += (rawSpeed - this.speed) * (1 - Math.exp(-dt * 6));
    const v = this.speed;
    let want = this.base;
    if (this.base === 'Idle_Stand' && v > 0.4) want = v > 2.8 ? 'Walk_Fast' : 'Walk';
    else if (this.base === 'Walk' && v < 0.15) want = 'Idle_Stand';
    else if (this.base === 'Walk' && v > 2.8) want = 'Walk_Fast';
    else if (this.base === 'Walk_Fast' && v < 2.2) want = v < 0.15 ? 'Idle_Stand' : 'Walk';
    this.setBase(want);
    const walk = this.actions.get(this.base)!;
    if (this.base === 'Walk') walk.setEffectiveTimeScale(THREE.MathUtils.clamp(v / 1.3, 0.6, 1.8));
    if (this.base === 'Walk_Fast') walk.setEffectiveTimeScale(THREE.MathUtils.clamp(v / 3.0, 0.7, 1.6));
    this.mixer.update(dt);
  }

  /** Play a one-off gesture (talking, nodding, waving), then return to idle/walk. */
  play(name: 'Talk_Gesture' | 'Nod_Agree' | 'Wave_Greeting') {
    const action = this.actions.get(name)!;
    const from = this.gesture ?? this.actions.get(this.base)!;
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.play();
    if (from !== action) action.crossFadeFrom(from, 0.25, false);
    this.gesture = action;
  }
}

async function clipsFor(template: Template, baseUrl: string) {
  const out = new Map<ClipName, THREE.AnimationClip>();
  const sources = await Promise.all(ALL_CLIPS.map((c) => loadClip(c, baseUrl)));
  ALL_CLIPS.forEach((c, i) => out.set(c, retarget(sources[i], template, c)));
  return out;
}

// ── Clothing ─────────────────────────────────────────────────────────────────
/** Humanoid bones scrubs cover: short sleeves, trousers to the ankle. */
const SCRUB_BONES = new Set([
  'hips', 'spine', 'chest', 'upperChest', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm',
  'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
]);

function addScrubs(model: THREE.Object3D, template: Template, color: string) {
  const boneOfNode = new Map(Object.entries(template.boneNames).map(([b, n]) => [n, b]));
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
  for (const body of meshes) {
    const geo = body.geometry.clone();
    const skinIndex = geo.attributes.skinIndex;
    const skinWeight = geo.attributes.skinWeight;
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    if (!skinIndex || !nrm) continue;
    // Dominant humanoid bone of each vertex.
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
      const bone = boneOfNode.get(body.skeleton.bones[best]?.name ?? '');
      covered[v] = bone && SCRUB_BONES.has(bone) ? 1 : 0;
    }
    const index = geo.index ? Array.from(geo.index.array) : [...Array(pos.count).keys()];
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      if (covered[index[i]] && covered[index[i + 1]] && covered[index[i + 2]]) kept.push(index[i], index[i + 1], index[i + 2]);
    }
    if (!kept.length) continue;
    for (let v = 0; v < pos.count; v++) {
      pos.setXYZ(v, pos.getX(v) + nrm.getX(v) * 0.022, pos.getY(v) + nrm.getY(v) * 0.022, pos.getZ(v) + nrm.getZ(v) * 0.022);
    }
    geo.setIndex(kept);
    for (const key of Object.keys(geo.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(key)) geo.deleteAttribute(key);
    geo.clearGroups();
    const scrubs = new THREE.SkinnedMesh(geo, material);
    scrubs.name = 'scrubs';
    scrubs.castShadow = scrubs.receiveShadow = true;
    scrubs.frustumCulled = false;
    body.parent!.add(scrubs);
    scrubs.bind(body.skeleton, body.bindMatrix);
  }
}

/** Scrub cap and surgical mask, fitted from the eye bones and attached to the head. */
export function addCapAndMask(model: THREE.Object3D, bones: Record<string, THREE.Object3D>, capColor = '#3c8f72') {
  const head = bones.head;
  if (!head) return;
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const local = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const eyes = bones.leftEye && bones.rightEye ? local(bones.leftEye).add(local(bones.rightEye)).multiplyScalar(0.5) : local(head).add(new THREE.Vector3(0, 0.1, 0.08));
  const center = eyes.clone().add(new THREE.Vector3(0, 0.01, -0.075));
  const group = new THREE.Group();
  group.name = 'cap-mask';
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.95 }),
  );
  cap.scale.set(1, 0.95, 1.12);
  cap.position.copy(center).add(new THREE.Vector3(0, 0.03, -0.005));
  const mask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.093, 0.085, 0.085, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    new THREE.MeshStandardMaterial({ color: '#a9d7ea', roughness: 0.95, side: THREE.DoubleSide }),
  );
  mask.scale.set(1, 1, 1.05);
  mask.position.copy(center).add(new THREE.Vector3(0, -0.07, 0.008));
  for (const m of [cap, mask]) {
    m.castShadow = true;
    group.add(m);
  }
  model.add(group);
  head.attach(group); // keep the fitted transform, follow the head from now on
}

export interface DressCode {
  /** Scrub colour; omit for everyday clothes. */
  scrubs?: string;
  /** Cap + mask (theatre staff). */
  capMask?: boolean;
}

/** An animated, dressed character standing on y = 0 and facing +Z (the engine's NPC convention). */
export async function createPerson(id: CharacterId, baseUrl: string, dress: DressCode = {}, phase = 0) {
  const { model, bones, template } = await instance(id, baseUrl);
  if (dress.scrubs) addScrubs(model, template, dress.scrubs);
  if (dress.capMask) addCapAndMask(model, bones, dress.scrubs);
  const person = new Person(model, await clipsFor(template, baseUrl), phase);
  return { person, model, bones };
}
