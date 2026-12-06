// Character model checks and NPC body rules, without WebGL.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { REQUIRED_BONES, characterModelFor, checkCharacterModel } from '../src/scene/characterModels.ts';
import { PERSONAL_SPACE_M, buildCharacterRig, seatedPosition, updateCharacterRig } from '../src/scene/characterBuilder.ts';
import { getActiveCharacterList } from '../src/logic/simulationRules.ts';
import { PERSON_RADIUS_M, missionLayout } from '../src/scene/workplace.ts';

// A skinned humanoid with Mixamo bone names, `height` metres tall, feet at `feetY`.
function humanoid({ height = 1.75, feetY = 0, clips = ['Idle', 'Walk', 'Carry'], bones = REQUIRED_BONES } = {}) {
  const scene = new THREE.Group();
  const mixamo = {
    hips: 'Hips', spine: 'Spine', head: 'Head', leftUpperArm: 'LeftArm', leftLowerArm: 'LeftForeArm', leftHand: 'LeftHand',
    rightUpperArm: 'RightArm', rightLowerArm: 'RightForeArm', rightHand: 'RightHand', leftUpperLeg: 'LeftUpLeg',
    leftLowerLeg: 'LeftLeg', rightUpperLeg: 'RightUpLeg', rightLowerLeg: 'RightLeg',
  };
  const skeletonBones = bones.map(key => Object.assign(new THREE.Bone(), { name: 'mixamorig:' + mixamo[key] }));
  for (const bone of skeletonBones.slice(1)) skeletonBones[0].add(bone);
  const geometry = new THREE.BoxGeometry(0.5, height, 0.3);
  geometry.translate(0, feetY + height / 2, 0);
  const slots = geometry.getAttribute('position').count * 4;
  const weights = new Float32Array(slots);
  for (let i = 0; i < slots; i += 4) weights[i] = 1;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(slots), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.add(skeletonBones[0]);
  mesh.bind(new THREE.Skeleton(skeletonBones));
  scene.add(mesh);
  const animations = clips.map(name => new THREE.AnimationClip(name, 1, []));
  return { scene, animations };
}

test('approved models are assigned per role without a second Sales Alex', () => {
  assert.equal(characterModelFor('sales', 'player'), 'sales');
  assert.equal(characterModelFor('analyst', 'player'), 'product_analyst');
  assert.equal(characterModelFor('analyst', 'mock_sales'), 'sales');
  assert.equal(characterModelFor('sales', 'mock_sales'), null);
  for (const role of ['sales', 'analyst']) {
    for (const [npc, model] of Object.entries({
      boss: 'boss', manager: 'manager', customer_handicraft: 'customer_bakery', customer_cafe: 'customer_cafe',
    })) assert.equal(characterModelFor(role, npc), model);
  }
  assert.deepEqual(getActiveCharacterList('sales').sort(), ['boss', 'customer_cafe', 'customer_handicraft', 'manager']);
  assert.ok(getActiveCharacterList('analyst').includes('mock_sales'));
});

test('a correctly exported humanoid passes every check', () => {
  const { scene, animations } = humanoid();
  const check = checkCharacterModel(scene, animations, 'player');
  assert.deepEqual(check.problems, []);
  assert.ok(check.ok && check.clips.carry && check.bones.rightHand);
});

test('scale, origin, skeleton and animation problems each reject the model', () => {
  const centimetres = humanoid({ height: 175 });
  assert.match(checkCharacterModel(centimetres.scene, centimetres.animations, 'npc').problems.join(), /height 175\.00 m/);
  const floating = humanoid({ feetY: 0.4 });
  assert.match(checkCharacterModel(floating.scene, floating.animations, 'npc').problems.join(), /feet are at y=0\.40/);
  const noHands = humanoid({ bones: REQUIRED_BONES.filter(bone => !bone.endsWith('Hand')) });
  assert.match(checkCharacterModel(noHands.scene, noHands.animations, 'npc').problems.join(), /missing bones: leftHand, rightHand/);
  const noCarry = humanoid({ clips: ['Idle', 'Walk'] });
  assert.equal(checkCharacterModel(noCarry.scene, noCarry.animations, 'npc').ok, true, 'NPCs do not carry the laptop');
  assert.match(checkCharacterModel(noCarry.scene, noCarry.animations, 'player').problems.join(), /missing animations: carry/);
  const unrigged = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.3).translate(0, 0.85, 0)));
  assert.match(checkCharacterModel(unrigged, [], 'npc').problems.join(), /no skinned mesh/);
});

test('clip selection excludes seated idle, excited talk and carrying walks from ordinary locomotion', () => {
  const { scene, animations } = humanoid({ clips: ['Idle_Sit', 'Talk_Excited', 'Walk_Carry_Laptop', 'Walk_Fast',
    'Idle_Stand', 'Walk', 'Talk_Gesture', 'Carry_Laptop', 'Walk_Fast_Carry_Laptop'] });
  const result = checkCharacterModel(scene, animations, 'player');
  assert.equal(result.clips.idle.name, 'Idle_Stand');
  assert.equal(result.clips.walk.name, 'Walk');
  assert.equal(result.clips.fastWalk.name, 'Walk_Fast');
  assert.equal(result.clips.talk.name, 'Talk_Gesture');
  assert.equal(result.clips.walkCarry.name, 'Walk_Carry_Laptop');
  assert.equal(result.clips.fastWalkCarry.name, 'Walk_Fast_Carry_Laptop');
  const wrong = checkCharacterModel(scene, animations.filter(c => !['Idle_Stand', 'Walk'].includes(c.name)), 'npc');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.clips.idle, undefined);
  assert.equal(wrong.clips.walk, undefined);
});

const shadow = new THREE.Texture();
const run = (rig, player, seconds, step = 1 / 30) => {
  let closest = Infinity;
  for (let t = 0; t < seconds; t += step) {
    updateCharacterRig(rig, step, t, player);
    closest = Math.min(closest, Math.hypot(rig.root.position.x - player.x, rig.root.position.z - player.z));
  }
  return closest;
};

test('people stop for the player instead of walking through them', () => {
  const rig = buildCharacterRig('manager', shadow);
  rig.root.position.set(0, 0, 0);
  rig.waypoints = [new THREE.Vector3(0, 0, 4)];
  const player = new THREE.Vector3(0, 1.48, 2);
  const closest = run(rig, player, 6);
  assert.ok(closest >= PERSONAL_SPACE_M - 0.05, `came within ${closest.toFixed(2)} m`);
  assert.ok(rig.blockedFor > 0.9, 'waiting long enough for the scene to route round the player');
  assert.ok(rig.waypoints.length, 'still has somewhere to go');
});

test('sitting uses the chair: its yaw, its measured seat height and a slow back-in step', () => {
  const rig = buildCharacterRig('boss', shadow);
  const seat = { x: 2, z: -1, yaw: Math.PI, height: 0.66 };
  const front = new THREE.Vector3(seat.x, 0, seat.z - 0.35);
  rig.root.position.copy(front);
  rig.root.rotation.y = Math.PI;
  rig.seat = seat;
  rig.waypoints = [seatedPosition(seat)];
  // Someone standing behind the boss's chair does not turn his body round in the seat.
  rig.facingTarget.set(seat.x, 1.48, seat.z + 3);
  run(rig, new THREE.Vector3(10, 1.48, 10), 4);
  assert.equal(rig.waypoints.length, 0);
  assert.ok(rig.isSeated);
  const yawOff = Math.abs(Math.atan2(Math.sin(rig.root.rotation.y - seat.yaw), Math.cos(rig.root.rotation.y - seat.yaw)));
  assert.ok(yawOff <= 0.41, `body turned ${yawOff.toFixed(2)} rad away from the chair`);
  // The underside of the pelvis rests on the cushion (within 3 cm), not sunk into the seat.
  rig.root.updateMatrixWorld(true);
  const pelvis = rig.bodyPivot.children.find(child => child.geometry?.type === 'BoxGeometry');
  const bottom = new THREE.Box3().setFromObject(pelvis).min.y;
  assert.ok(Math.abs(bottom - seat.height) < 0.03, `pelvis underside at ${bottom.toFixed(3)} m on a ${seat.height} m seat`);
});

test('every chair has an aisle entry and a front spot outside the chair', () => {
  for (const role of ['sales', 'analyst']) {
    for (const [name, seat] of Object.entries(missionLayout(role).seats)) {
      const toFront = Math.hypot(seat.front.x - seat.x, seat.front.z - seat.z);
      assert.ok(Math.abs(toFront - 0.35) < 1e-9, `${role} ${name} front spot`);
      const facing = Math.atan2(seat.front.x - seat.x, seat.front.z - seat.z);
      assert.ok(Math.abs(Math.sin(facing - seat.yaw)) < 1e-9, `${role} ${name} front is ahead of the chair`);
      assert.ok(Math.hypot(seat.entry.x - seat.front.x, seat.entry.z - seat.front.z) > PERSON_RADIUS_M * 2,
        `${role} ${name} entry is clear of the chair`);
    }
  }
});
