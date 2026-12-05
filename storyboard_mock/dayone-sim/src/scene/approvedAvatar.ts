import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { NpcAction, SceneCharacterId } from '../types/simulation';
import type { MouthPose, MouthShape } from '../audio/voiceEngine';

export const avatarIds: Record<SceneCharacterId, string> = {
  boss: 'boss',
  manager: 'manager',
  customer_handicraft: 'customer-bakery',
  customer_cafe: 'customer-cafe',
  mock_sales: 'sales',
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export function releaseAvatar(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const property of Object.values(material)) {
        if (property instanceof THREE.Texture) textures.add(property);
      }
    }
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

export async function loadApprovedAvatar(id: string, parent: THREE.Group) {
  const { scene, animations } = await loader.loadAsync(`/characters/${id}.glb`);
  scene.name = id;
  // Keep the lowest sampled animated sole above the floor.
  scene.position.y = 0.019;
  const mixer = new THREE.AnimationMixer(scene);
  const clips = new Map(animations.map((clip) => [clip.name, clip]));
  const mouthShapes: MouthShape[] = ['aa', 'ih', 'ou'];
  const mouths: Array<{ values: number[]; bindings: Array<{ shape: MouthShape; index: number; rest: number }> }> = [];
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const values = object.morphTargetInfluences;
    const names = object.morphTargetDictionary;
    if (!values || !names) return;
    const indices = { aa: names.aa ?? names.jawOpen, ih: names.ih ?? names.ee, ou: names.ou ?? names.oh };
    const bindings = mouthShapes.flatMap((shape) => {
      const index = indices[shape];
      return index === undefined ? [] : [{ shape, index, rest: values[index] }];
    });
    if (bindings.length) mouths.push({ values, bindings });
  });
  const leftHand = scene.getObjectByName('LeftHand');
  const rightHand = scene.getObjectByName('RightHand');
  const jaw = scene.getObjectByName('Jaw');
  const jawRotation = new THREE.Quaternion();
  const inverseJawRotation = new THREE.Quaternion();
  const parentRotation = new THREE.Quaternion();
  const jawAxis = new THREE.Vector3();
  let jawOpening = 0;
  const midpoint = new THREE.Vector3();
  const secondHand = new THREE.Vector3();
  let active: THREE.AnimationAction | undefined;
  let activeName = '';
  let gestureUntil = 0;

  function play(name: string, loop: boolean) {
    if (activeName === name) return;
    const clip = clips.get(name);
    if (!clip) return;
    const next = mixer.clipAction(clip).reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.fadeIn(0.15).play();
    active?.fadeOut(0.15);
    active = next;
    activeName = name;
  }

  parent.add(scene);
  play('Idle_Stand', true);
  return {
    update(dt: number, locomotion: string, elapsed: number, mouth: MouthPose | null = null, action?: NpcAction, motion?: string, startedSpeaking = false) {
      if (startedSpeaking && locomotion === 'Idle_Stand') {
        const gesture = motion && clips.has(motion) ? motion : action === 'nod' ? 'Nod_Agree' : 'Talk_Gesture';
        gestureUntil = elapsed + (clips.get(gesture)?.duration ?? 0);
        play(gesture, false);
      }
      if (locomotion !== 'Idle_Stand' || elapsed >= gestureUntil) play(locomotion, true);
      if (jaw) jaw.quaternion.premultiply(inverseJawRotation.copy(jawRotation).invert());
      mixer.update(dt);
      const blend = 1 - Math.exp(-30 * dt);
      if (jaw?.parent) {
        const target = (mouth?.weight ?? 0) * (mouth?.shape === 'aa' ? 0.20 : 0.095);
        jawOpening = THREE.MathUtils.lerp(jawOpening, target, blend);
        if (jawOpening < 0.001) jawOpening = 0;
        scene.getWorldQuaternion(parentRotation);
        jawAxis.set(1, 0, 0).applyQuaternion(parentRotation);
        jaw.parent.getWorldQuaternion(parentRotation).invert();
        jawRotation.setFromAxisAngle(jawAxis.applyQuaternion(parentRotation), jawOpening);
        jaw.quaternion.premultiply(jawRotation);
      }
      for (const { values, bindings } of mouths) {
        const activeShape = bindings.find(({ shape }) => shape === mouth?.shape)
          ?? (mouth ? bindings.find(({ shape }) => shape === 'aa') : undefined);
        for (const binding of bindings) {
          const { index, rest } = binding;
          const target = binding === activeShape && mouth ? mouth.weight : rest;
          const weight = THREE.MathUtils.lerp(values[index], target, blend);
          values[index] = Math.abs(weight - target) < 0.005 ? target : weight;
        }
      }
    },
    holdLaptop(laptop: THREE.Mesh) {
      if (!leftHand || !rightHand) return;
      leftHand.getWorldPosition(midpoint);
      rightHand.getWorldPosition(secondHand);
      midpoint.add(secondHand).multiplyScalar(0.5);
      parent.worldToLocal(midpoint);
      laptop.position.copy(midpoint).add(new THREE.Vector3(0, 0.012, 0.06));
      laptop.rotation.set(0.04, 0, 0);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      scene.removeFromParent();
      releaseAvatar(scene);
    },
  };
}
