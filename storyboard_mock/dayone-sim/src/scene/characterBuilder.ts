import * as THREE from 'three';
import type { NpcAction, NpcEmotion, SceneCharacterId } from '../types/simulation';
import { animateLocomotion, playClip, type CharacterModelInstance } from './characterModels';

/** A real chair: where the sitter's hips go, which way the chair faces, and its measured seat height. */
export interface SeatSpot {
  x: number;
  z: number;
  /** Yaw the chair faces (0 = +Z). */
  yaw: number;
  height: number;
}

// Floor clearance kept between a walking person and the player (both are ~0.3 m circles).
export const PERSONAL_SPACE_M = 0.66;
// Approved sit clips are authored for a standard 0.45 m office seat.
const SIT_CLIP_SEAT_HEIGHT_M = 0.45;
// Procedural rig: the underside of the pelvis/thighs sits this far (x heightScale) above the body origin.
const SEAT_CONTACT_RATIO = 0.79;

export interface CharacterAppearance {
  id: SceneCharacterId | 'player';
  name: string;
  roleLabel: string;
  skinHex: number;
  hairHex: number;
  hairStyle: 'executive' | 'bob' | 'bun' | 'sharp' | 'casual' | 'short';
  jacketHex: number;
  shirtHex: number;
  pantsHex: number;
  shoeHex: number;
  accentHex?: number;
  hasTie?: boolean;
  hasApron?: boolean;
  hasClipboard?: boolean;
  heightScale: number;
}

export const CHARACTER_APPEARANCES: Record<SceneCharacterId, CharacterAppearance> = {
  boss: {
    id: 'boss',
    name: 'Boss Richard',
    roleLabel: 'Boss',
    skinHex: 0xe3b996,
    hairHex: 0x3b3f46,
    hairStyle: 'executive',
    jacketHex: 0x1e2530,
    shirtHex: 0xf4f6f9,
    pantsHex: 0x1a2029,
    shoeHex: 0x181514,
    accentHex: 0x7c2d12,
    hasTie: true,
    heightScale: 1.05,
  },
  manager: {
    id: 'manager',
    name: 'Manager Elena',
    roleLabel: 'Manager',
    skinHex: 0xd9a784,
    hairHex: 0x3b281c,
    hairStyle: 'bob',
    jacketHex: 0x36495e,
    shirtHex: 0xf6efe6,
    pantsHex: 0x2a313b,
    shoeHex: 0x2b211c,
    accentHex: 0xc2955d,
    heightScale: 0.97,
  },
  customer_handicraft: {
    id: 'customer_handicraft',
    name: 'Bakery Auntie Mei Lin',
    roleLabel: 'Sweet Crumb Bakery',
    skinHex: 0xe8c19e,
    hairHex: 0x1e1a18,
    hairStyle: 'bun',
    jacketHex: 0xa66345,
    shirtHex: 0xf4eadf,
    pantsHex: 0x4b423a,
    shoeHex: 0x4a3326,
    accentHex: 0xd4a373,
    hasApron: true,
    heightScale: 0.94,
  },
  customer_cafe: {
    id: 'customer_cafe',
    name: 'Cafe Owner Marcus',
    roleLabel: 'Roast & Rush Cafe',
    skinHex: 0x9e6f4e,
    hairHex: 0x1a1715,
    hairStyle: 'sharp',
    jacketHex: 0x2c3e35,
    shirtHex: 0x1f2428,
    pantsHex: 0x25282c,
    shoeHex: 0x221b17,
    accentHex: 0xd97706,
    heightScale: 1.02,
  },
  mock_sales: {
    id: 'mock_sales',
    name: 'Sales Alex',
    roleLabel: 'Sales Colleague',
    skinHex: 0xcf9b76,
    hairHex: 0x2a1f19,
    hairStyle: 'casual',
    jacketHex: 0x4f6d7a,
    shirtHex: 0xeaf0f4,
    pantsHex: 0x363d47,
    shoeHex: 0x3f2e21,
    accentHex: 0x2563eb,
    hasClipboard: true,
    heightScale: 0.99,
  },
};

// The student intern. Deliberately unlike Sales Alex so Sales mode never shows a second Alex.
export const PLAYER_APPEARANCE: CharacterAppearance = {
  id: 'player',
  name: 'You',
  roleLabel: 'Intern',
  skinHex: 0xc48b66,
  hairHex: 0x14110f,
  hairStyle: 'short',
  jacketHex: 0x1f3a52,
  shirtHex: 0xf2f4f6,
  pantsHex: 0x2f343b,
  shoeHex: 0x1c1a19,
  heightScale: 1.0,
};

export interface CharacterRig {
  id: SceneCharacterId | 'player';
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  jaw: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  // Hand tips. In the rig's local frame +Z is forward, so the -X arm is the anatomical right.
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  contactShadow: THREE.Mesh;
  // Pathfinding & state
  waypoints: THREE.Vector3[];
  facingTarget: THREE.Vector3;
  isSeated: boolean;
  // The chair the character sits on when the walk ends (null: stand).
  seat: SeatSpot | null;
  isSpeaking: boolean;
  action: NpcAction;
  emotion: NpcEmotion;
  walkPhase: number;
  speed: number;
  visibleInScene: boolean;
  hitProxy: THREE.Mesh;
  heightScale: number;
  // Seconds spent waiting because the player stands in the way.
  blockedFor: number;
  // 0..1: people fade in at the reception door and fade out when they leave through it.
  opacity: number;
  fadeTarget: number;
  materials: THREE.Material[];
  model: CharacterModelInstance | null;
}

export function buildCharacterRig(
  id: SceneCharacterId,
  contactShadowTex: THREE.CanvasTexture
): CharacterRig {
  return buildRigFromAppearance(CHARACTER_APPEARANCES[id], contactShadowTex);
}

function buildRigFromAppearance(
  cfg: CharacterAppearance,
  contactShadowTex: THREE.CanvasTexture
): CharacterRig {
  const id = cfg.id;
  const root = new THREE.Group();
  root.name = `character_${id}`;

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skinHex,
    roughness: 0.65,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: cfg.hairHex,
    roughness: 0.78,
    metalness: 0.05,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: cfg.jacketHex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: cfg.shirtHex,
    roughness: 0.6,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: cfg.pantsHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: cfg.shoeHex,
    roughness: 0.35,
    metalness: 0.15,
  });
  const darkFeatureMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.3,
    metalness: 0.1,
  });

  // Ground contact shadow disc
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Body pivot scaled by height
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(cfg.heightScale);
  root.add(bodyPivot);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.19), pantsMat);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  // Torso group pivoted at waist
  const torso = new THREE.Group();
  torso.position.y = 0.94;
  bodyPivot.add(torso);

  // Tapered sculpted torso silhouette
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.145, 0.45, 14),
    jacketMat
  );
  chest.scale.set(1.08, 1.0, 0.62);
  chest.position.y = 0.24;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Rounded shoulder caps for natural human silhouette
  const shoulderCapGeo = new THREE.SphereGeometry(0.068, 12, 10);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(shoulderCapGeo, jacketMat);
    cap.position.set(side * 0.195, 0.415, 0);
    torso.add(cap);
  }

  // Shirt V-front
  const shirtFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.04, 0.34, 10),
    shirtMat
  );
  shirtFront.scale.set(1.0, 1.0, 0.45);
  shirtFront.position.set(0, 0.27, 0.085);
  torso.add(shirtFront);

  // Jacket lapels
  const lapelGeo = new THREE.BoxGeometry(0.048, 0.25, 0.018);
  const leftLapel = new THREE.Mesh(lapelGeo, jacketMat);
  leftLapel.position.set(-0.065, 0.31, 0.102);
  leftLapel.rotation.z = -0.2;
  torso.add(leftLapel);

  const rightLapel = new THREE.Mesh(lapelGeo, jacketMat);
  rightLapel.position.set(0.065, 0.31, 0.102);
  rightLapel.rotation.z = 0.2;
  torso.add(rightLapel);

  if (cfg.hasTie && cfg.accentHex) {
    const tieMat = new THREE.MeshStandardMaterial({
      color: cfg.accentHex,
      roughness: 0.42,
      metalness: 0.1,
    });
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.25, 0.014), tieMat);
    tie.position.set(0, 0.26, 0.114);
    torso.add(tie);
  }

  if (cfg.hasApron && cfg.accentHex) {
    const apronMat = new THREE.MeshStandardMaterial({
      color: cfg.accentHex,
      roughness: 0.85,
      metalness: 0.02,
    });
    const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.02), apronMat);
    apronBib.position.set(0, 0.18, 0.108);
    torso.add(apronBib);
  }

  if (cfg.hasClipboard) {
    // Office lanyard badge
    const badgeMat = new THREE.MeshStandardMaterial({ color: cfg.accentHex || 0x2563eb, roughness: 0.4 });
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.075, 0.012), badgeMat);
    badge.position.set(0.075, 0.22, 0.114);
    torso.add(badge);
  }

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.1, 14), skinMat);
  neck.position.y = 0.5;
  torso.add(neck);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.56;
  torso.add(headPivot);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 18), skinMat);
  cranium.scale.set(0.92, 1.1, 0.96);
  cranium.position.y = 0.115;
  cranium.castShadow = true;
  headPivot.add(cranium);

  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.038, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.102, 0.106);
  headPivot.add(nose);

  // Eyes & eyebrows positioned cleanly below forehead
  const eyeGeo = new THREE.SphereGeometry(0.013, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, darkFeatureMat);
  leftEye.position.set(-0.036, 0.122, 0.095);
  headPivot.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, darkFeatureMat);
  rightEye.position.set(0.036, 0.122, 0.095);
  headPivot.add(rightEye);

  const browGeo = new THREE.BoxGeometry(0.034, 0.007, 0.01);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.036, 0.145, 0.099);
  headPivot.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.036, 0.145, 0.099);
  headPivot.add(rightBrow);

  // Animated mouth / jaw element
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.012, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x874540, roughness: 0.65 })
  );
  jaw.position.set(0, 0.062, 0.098);
  headPivot.add(jaw);

  // Distinct sculpted hair styles sitting properly above brow line
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.119, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairMat
  );
  hairCap.scale.set(0.95, 1.05, 1.0);
  hairCap.position.set(0, 0.142, -0.008);
  headPivot.add(hairCap);

  if (cfg.hairStyle === 'bob') {
    const sideHairGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.17, 10);
    const lHair = new THREE.Mesh(sideHairGeo, hairMat);
    lHair.position.set(-0.092, 0.088, -0.025);
    headPivot.add(lHair);
    const rHair = new THREE.Mesh(sideHairGeo, hairMat);
    rHair.position.set(0.092, 0.088, -0.025);
    headPivot.add(rHair);
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.09, 0.18, 12), hairMat);
    backHair.scale.set(1.0, 1.0, 0.45);
    backHair.position.set(0, 0.092, -0.072);
    headPivot.add(backHair);
  } else if (cfg.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), hairMat);
    bun.position.set(0, 0.178, -0.112);
    headPivot.add(bun);
  } else if (cfg.hairStyle === 'sharp') {
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), hairMat);
    quiff.scale.set(1.15, 0.52, 1.2);
    quiff.position.set(0, 0.23, 0.015);
    headPivot.add(quiff);
  } else if (cfg.hairStyle === 'casual') {
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), hairMat);
    fringe.scale.set(1.25, 0.45, 0.9);
    fringe.position.set(0, 0.218, 0.028);
    headPivot.add(fringe);
  }

  // Arms (left & right articulated shoulder -> elbow -> hand)
  const buildArm = (side: -1 | 1, withClipboard = false) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235, 0.42, 0);
    torso.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.28, 12), jacketMat);
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.25, 12), jacketMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), skinMat);
    hand.scale.set(0.85, 1.1, 0.7);
    hand.position.y = -0.265;
    elbow.add(hand);
    const handAnchor = new THREE.Group();
    handAnchor.position.y = -0.285;
    elbow.add(handAnchor);

    if (withClipboard) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.28, 0.016),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.25 })
      );
      board.position.set(-0.04, -0.24, 0.09);
      board.rotation.x = -0.55;
      elbow.add(board);

      const page = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.23, 0.006),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
      );
      page.position.set(0, 0, 0.011);
      board.add(page);
    }

    return { shoulder, elbow, handAnchor };
  };

  const leftArm = buildArm(-1, false);
  const rightArm = buildArm(1, Boolean(cfg.hasClipboard));

  // Legs (left & right articulated hip -> knee -> shoe)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, 0.83, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.42, 12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.41;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.39, 12), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = true;
    knee.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.065, 0.21), shoeMat);
    shoe.position.set(0, -0.39, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Simplified invisible raycast hit proxy for smooth hover/click
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 1.75, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.88;
  hitProxy.userData = { interactType: 'character', characterId: id, label: `${cfg.name} · ${cfg.roleLabel}` };
  root.add(hitProxy);

  const materials: THREE.Material[] = [];
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && mesh !== hitProxy && !materials.includes(mesh.material as THREE.Material)) {
      materials.push(mesh.material as THREE.Material);
    }
  });
  for (const material of materials) material.userData.baseOpacity = material.opacity;

  return {
    id,
    root,
    bodyPivot,
    torso,
    headPivot,
    jaw,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftHand: rightArm.handAnchor,
    rightHand: leftArm.handAnchor,
    contactShadow,
    waypoints: [],
    facingTarget: new THREE.Vector3(0, 1.2, 2.2),
    isSeated: false,
    seat: null,
    isSpeaking: false,
    action: 'stay',
    emotion: 'neutral',
    walkPhase: 0,
    speed: 0,
    visibleInScene: true,
    hitProxy,
    heightScale: cfg.heightScale,
    blockedFor: 0,
    opacity: 1,
    fadeTarget: 1,
    materials,
    model: null,
  };
}

/** Floor point for the hips: a little behind the seat centre so the thighs lie on the cushion. */
export function seatedPosition(seat: SeatSpot, target = new THREE.Vector3()) {
  return target.set(seat.x - Math.sin(seat.yaw) * 0.12, 0, seat.z - Math.cos(seat.yaw) * 0.12);
}

/** Swap the procedural body for a verified GLB/VRM. The rig keeps its anchors, hit proxy and state. */
export function attachCharacterModel(rig: CharacterRig, model: CharacterModelInstance) {
  rig.bodyPivot.visible = false;
  rig.root.add(model.root);
  rig.model = model;
  model.root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Own materials, so fading this person never fades another clone of the same file.
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      material.userData.baseOpacity = material.opacity;
      rig.materials.push(material);
    }
  });
  playClip(model, 'idle');
}

function applyOpacity(rig: CharacterRig) {
  const faded = rig.opacity < 0.999;
  for (const material of rig.materials) {
    const base = material.userData.baseOpacity ?? 1;
    material.opacity = base * rig.opacity;
    const transparent = faded || base < 1;
    if (material.transparent !== transparent) {
      material.transparent = transparent;
      material.needsUpdate = true;
    }
  }
}

const _deltaVec = new THREE.Vector3();
const _localTarget = new THREE.Vector3();

export function updateCharacterRig(
  rig: CharacterRig,
  dt: number,
  elapsed: number,
  playerHeadPos: THREE.Vector3
): void {
  if (rig.opacity !== rig.fadeTarget) {
    rig.opacity = rig.fadeTarget > rig.opacity
      ? Math.min(rig.fadeTarget, rig.opacity + dt * 2.2)
      : Math.max(rig.fadeTarget, rig.opacity - dt * 2.2);
    applyOpacity(rig);
  }
  if (!rig.visibleInScene) {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;

  const damp = 1 - Math.exp(-8 * dt);
  let isWalking = false;
  const beforeX = rig.root.position.x, beforeZ = rig.root.position.z;

  // Waypoint walking movement
  if (rig.waypoints.length > 0) {
    const nextWp = rig.waypoints[0];
    _deltaVec.subVectors(nextWp, rig.root.position);
    _deltaVec.y = 0;
    const dist = _deltaVec.length();

    // The last step into a chair: back into it facing the way the chair faces, lowering onto the seat.
    const sittingDown = rig.seat !== null && rig.waypoints.length === 1
      && seatedPosition(rig.seat, _localTarget).distanceToSquared(nextWp) < 1e-4;
    if (sittingDown && dist > 0.02) {
      rig.isSeated = true;
      const step = Math.min(dist, 0.75 * dt);
      _deltaVec.normalize();
      rig.root.position.x += _deltaVec.x * step;
      rig.root.position.z += _deltaVec.z * step;
      rig.root.rotation.y = lerpAngle(rig.root.rotation.y, rig.seat!.yaw, damp);
    } else if (sittingDown) {
      rig.root.position.x = nextWp.x;
      rig.root.position.z = nextWp.z;
      rig.waypoints.shift();
    } else if (dist > 0.015) {
      rig.isSeated = false;
      const desiredYaw = Math.atan2(_deltaVec.x, _deltaVec.z);
      const turn = Math.max(0.15, Math.cos(normalizeAngle(desiredYaw - rig.root.rotation.y)));
      const cruise = rig.id === 'customer_cafe' ? 1.5 : 1.05;
      const braking = rig.waypoints.length === 1 ? Math.sqrt(2 * 3 * dist) : cruise;
      const targetSpeed = Math.min(cruise, braking) * turn;
      rig.speed += THREE.MathUtils.clamp(targetSpeed - rig.speed, -4 * dt, 3 * dt);
      const step = Math.min(dist, rig.speed * dt);
      _deltaVec.normalize();
      const nextX = rig.root.position.x + _deltaVec.x * step;
      const nextZ = rig.root.position.z + _deltaVec.z * step;
      // Never walk into (or through) the player: stop and wait; the scene re-routes around them.
      const before = Math.hypot(rig.root.position.x - playerHeadPos.x, rig.root.position.z - playerHeadPos.z);
      const after = Math.hypot(nextX - playerHeadPos.x, nextZ - playerHeadPos.z);
      if (after < PERSONAL_SPACE_M && after < before) {
        rig.blockedFor += dt;
        rig.speed = 0;
      } else {
        rig.blockedFor = 0;
        isWalking = true;
        rig.root.position.x = nextX;
        rig.root.position.z = nextZ;
        rig.walkPhase += dt * (rig.id === 'customer_cafe' ? 9.5 : 7.2);
      }
      rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredYaw, damp);
    } else {
      rig.root.position.x = nextWp.x;
      rig.root.position.z = nextWp.z;
      rig.waypoints.shift();
      rig.blockedFor = 0;
    }
  } else if (rig.isSeated && rig.seat) {
    // Seated: the body follows the chair, swivelling a little toward whoever they talk to.
    _deltaVec.subVectors(rig.facingTarget, rig.root.position);
    const toTarget = _deltaVec.lengthSq() > 0.01 ? Math.atan2(_deltaVec.x, _deltaVec.z) : rig.seat.yaw;
    const swivel = THREE.MathUtils.clamp(normalizeAngle(toTarget - rig.seat.yaw), -0.4, 0.4);
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, rig.seat.yaw + swivel, damp * 0.75);
  } else {
    // Face target smoothly when stationary
    _deltaVec.subVectors(rig.facingTarget, rig.root.position);
    _deltaVec.y = 0;
    if (_deltaVec.lengthSq() > 0.01) {
      const desiredYaw = Math.atan2(_deltaVec.x, _deltaVec.z);
      rig.root.rotation.y = lerpAngle(rig.root.rotation.y, desiredYaw, damp * 0.75);
    }
  }

  // Seated on the measured seat height vs standing.
  const seatedBodyY = rig.seat ? rig.seat.height - SEAT_CONTACT_RATIO * rig.heightScale : -0.36;
  const targetBodyY = rig.isSeated ? seatedBodyY : isWalking ? Math.abs(Math.sin(rig.walkPhase)) * 0.032 : 0;
  rig.bodyPivot.position.y = THREE.MathUtils.lerp(rig.bodyPivot.position.y, targetBodyY, damp);

  if (rig.model) {
    const speed = isWalking && dt > 0 ? Math.hypot(rig.root.position.x - beforeX, rig.root.position.z - beforeZ) / dt : 0;
    if (isWalking) animateLocomotion(rig.model, speed, dt);
    else {
      rig.speed = 0;
      playClip(rig.model, rig.isSeated ? 'sit' : rig.isSpeaking ? 'talk' : 'idle');
      rig.model.mixer.update(dt);
    }
    const seated = rig.isSeated && rig.seat && rig.model.actions.sit;
    rig.model.root.position.y = THREE.MathUtils.lerp(rig.model.root.position.y,
      seated ? rig.seat!.height - SIT_CLIP_SEAT_HEIGHT_M : 0, damp);
    rig.model.root.position.z = THREE.MathUtils.lerp(rig.model.root.position.z,
      seated ? rig.model.seatOffset.z : 0, damp);
  }

  if (isWalking) {
    const swing = Math.sin(rig.walkPhase) * 0.45;
    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, swing, damp);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, -swing, damp);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, Math.max(0, -swing * 0.9), damp);
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, Math.max(0, swing * 0.9), damp);

    rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -swing * 0.65, damp);
    rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
      rig.rightShoulder.rotation.x,
      rig.id === 'mock_sales' ? -0.45 : swing * 0.65,
      damp
    );
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.25, damp);
    rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
      rig.rightElbow.rotation.x,
      rig.id === 'mock_sales' ? -0.85 : -0.25,
      damp
    );
  } else if (rig.isSeated) {
    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, -1.42, damp);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, -1.42, damp);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 1.42, damp);
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 1.42, damp);
  } else {
    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, 0, damp);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0, damp);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0, damp);
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0, damp);
  }

  // Idle breathing
  const breath = Math.sin(elapsed * 2.1 + rig.root.position.x) * 0.012;
  rig.torso.position.y = 0.94 + breath;

  // Arm gestures when stationary
  if (!isWalking) {
    if (rig.action === 'cross_arms' || rig.emotion === 'skeptical' || rig.emotion === 'impatient') {
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -0.58, damp);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, 0.35, damp);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -1.25, damp);

      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.58, damp);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, -0.35, damp);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -1.25, damp);
    } else if (rig.isSpeaking || rig.action === 'gesture_explain') {
      const waveA = Math.sin(elapsed * 4.2) * 0.16;
      const waveB = Math.cos(elapsed * 3.4) * 0.14;
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -0.45 + waveA, damp);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, -0.1, damp);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.85 + waveB, damp);

      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.52 - waveB, damp);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0.1, damp);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.92 + waveA, damp);
    } else if (rig.isSeated) {
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, -0.32, damp);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, 0.04, damp);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.75, damp);

      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, -0.32, damp);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, -0.04, damp);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, -0.75, damp);
    } else {
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(rig.leftShoulder.rotation.x, 0.04, damp);
      rig.leftShoulder.rotation.z = THREE.MathUtils.lerp(rig.leftShoulder.rotation.z, -0.04, damp);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.12, damp);

      const holdClip = rig.id === 'mock_sales';
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(rig.rightShoulder.rotation.x, holdClip ? -0.48 : 0.04, damp);
      rig.rightShoulder.rotation.z = THREE.MathUtils.lerp(rig.rightShoulder.rotation.z, 0.04, damp);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, holdClip ? -0.95 : -0.12, damp);
    }
  }

  // Head tracking toward player + speaking nod
  _localTarget.copy(playerHeadPos).sub(rig.root.position);
  const worldYawToPlayer = Math.atan2(_localTarget.x, _localTarget.z);
  const relYaw = normalizeAngle(worldYawToPlayer - rig.root.rotation.y);
  const clampedHeadYaw = THREE.MathUtils.clamp(relYaw, -0.65, 0.65);

  const nodPitch =
    rig.action === 'nod'
      ? Math.sin(elapsed * 6.5) * 0.14
      : rig.isSpeaking
        ? Math.sin(elapsed * 5.2) * 0.055
        : 0;

  rig.headPivot.rotation.y = THREE.MathUtils.lerp(
    rig.headPivot.rotation.y,
    isWalking ? 0 : clampedHeadYaw,
    damp * 0.8
  );
  rig.headPivot.rotation.x = THREE.MathUtils.lerp(rig.headPivot.rotation.x, nodPitch, damp);

  // Speaking jaw animation
  const jawScaleY = rig.isSpeaking ? 0.8 + Math.abs(Math.sin(elapsed * 16.5)) * 1.65 : 0.65;
  rig.jaw.scale.y = THREE.MathUtils.lerp(rig.jaw.scale.y, jawScaleY, 0.35);
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * t;
}

export interface PlayerAvatarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  // Anatomical right hand tip (holds the loose HDMI connector).
  rightHand: THREE.Group;
  // Resting point for a closed laptop held flat on both forearms.
  carryAnchor: THREE.Group;
  walkPhase: number;
  model: CharacterModelInstance | null;
}

export function buildPlayerAvatarRig(contactShadowTex: THREE.CanvasTexture): PlayerAvatarRig {
  const base = buildRigFromAppearance(PLAYER_APPEARANCE, contactShadowTex);
  base.root.name = 'player_avatar';
  // The player never clicks themselves.
  base.root.remove(base.hitProxy);

  // Forearm top when both arms hold the laptop out in front (see the carry pose below). Measured:
  // forearm tops at 1.134 m, chest front at z 0.115 m; the closed laptop is 0.31 m deep, so its
  // back edge stays 3 cm clear of the shirt and tie while it rests on both forearms.
  const carryAnchor = new THREE.Group();
  carryAnchor.name = 'player_carry_anchor';
  carryAnchor.position.set(0, 0.198, 0.30);
  base.torso.add(carryAnchor);

  return {
    root: base.root,
    bodyPivot: base.bodyPivot,
    torso: base.torso,
    headPivot: base.headPivot,
    leftShoulder: base.leftShoulder,
    leftElbow: base.leftElbow,
    rightShoulder: base.rightShoulder,
    rightElbow: base.rightElbow,
    leftHip: base.leftHip,
    leftKnee: base.leftKnee,
    rightHip: base.rightHip,
    rightKnee: base.rightKnee,
    rightHand: base.rightHand,
    carryAnchor,
    walkPhase: 0,
    model: null,
  };
}

/** Wear a verified GLB/VRM. The cable is held in its right-hand bone and the laptop between its hands. */
export function attachPlayerModel(rig: PlayerAvatarRig, model: CharacterModelInstance) {
  rig.bodyPivot.visible = false;
  rig.root.add(model.root);
  rig.model = model;
  const hand = model.bones.rightHand!;
  const grip = new THREE.Group();
  grip.name = 'player_model_grip';
  hand.add(grip);
  rig.rightHand = grip;
  rig.root.add(rig.carryAnchor);
  playClip(model, 'idle');
}

const _handA = new THREE.Vector3();
const _handB = new THREE.Vector3();

export interface PlayerPose {
  carryingLaptop: boolean;
  holdingCable: boolean;
  speed?: number;
}

export function updatePlayerAvatarRig(
  rig: PlayerAvatarRig,
  pos: THREE.Vector3,
  facingYaw: number,
  isMoving: boolean,
  dt: number,
  elapsed: number,
  pose: PlayerPose = { carryingLaptop: false, holdingCable: false }
): void {
  const damp = 1 - Math.exp(-10 * dt);
  const lerp = THREE.MathUtils.lerp;
  rig.root.position.set(pos.x, 0, pos.z);
  rig.root.rotation.y = lerpAngle(rig.root.rotation.y, facingYaw + Math.PI, damp);

  const swing = isMoving ? Math.sin((rig.walkPhase += dt * 8.6)) * 0.48 : 0;
  rig.bodyPivot.position.y = lerp(rig.bodyPivot.position.y, isMoving ? Math.abs(swing / 0.48) * 0.032 : 0, damp);
  rig.leftHip.rotation.x = lerp(rig.leftHip.rotation.x, swing, damp);
  rig.rightHip.rotation.x = lerp(rig.rightHip.rotation.x, -swing, damp);
  rig.leftKnee.rotation.x = lerp(rig.leftKnee.rotation.x, Math.max(0, -swing * 0.9), damp);
  rig.rightKnee.rotation.x = lerp(rig.rightKnee.rotation.x, Math.max(0, swing * 0.9), damp);

  // Arms: rig "left*" is the -X arm (anatomical right), rig "right*" the +X arm.
  // Carrying: both upper arms slightly forward, forearms level, so the laptop rests on them.
  const armTargets = pose.carryingLaptop
    ? { a: -0.32, b: -0.32, ea: -1.22, eb: -1.22 }
    : pose.holdingCable
      ? { a: -0.55, b: isMoving ? swing * 0.65 : 0.04, ea: -0.75, eb: isMoving ? -0.25 : -0.1 }
      : isMoving
        ? { a: -swing * 0.65, b: swing * 0.65, ea: -0.25, eb: -0.25 }
        : { a: 0.04, b: 0.04, ea: -0.1, eb: -0.1 };
  rig.leftShoulder.rotation.x = lerp(rig.leftShoulder.rotation.x, armTargets.a, damp);
  rig.rightShoulder.rotation.x = lerp(rig.rightShoulder.rotation.x, armTargets.b, damp);
  rig.leftElbow.rotation.x = lerp(rig.leftElbow.rotation.x, armTargets.ea, damp);
  rig.rightElbow.rotation.x = lerp(rig.rightElbow.rotation.x, armTargets.eb, damp);
  // Tuck the arms in a touch while carrying so the forearms sit under the laptop edges.
  const tuck = pose.carryingLaptop ? 0.06 : 0;
  rig.leftShoulder.rotation.z = lerp(rig.leftShoulder.rotation.z, tuck, damp);
  rig.rightShoulder.rotation.z = lerp(rig.rightShoulder.rotation.z, -tuck, damp);

  rig.torso.position.y = 0.94 + Math.sin(elapsed * 2.2) * 0.01;

  if (rig.model) {
    animateLocomotion(rig.model, pose.speed ?? (isMoving ? 1.05 : 0), dt, pose.carryingLaptop);
    // Laptop rests between both hands of the carry clip.
    rig.root.updateMatrixWorld(true);
    rig.model.bones.leftHand!.getWorldPosition(_handA);
    rig.model.bones.rightHand!.getWorldPosition(_handB);
    rig.carryAnchor.position.copy(rig.root.worldToLocal(_handA.add(_handB).multiplyScalar(0.5)));
    // The wrist origin is inside the hand; the underside rests on its upper surface.
    rig.carryAnchor.position.y += 0.012;
  }
}

/**
 * First-person view of your own forearms holding the closed laptop flat. It sits in the lower
 * middle of the view (above the HUD), drawn in its own pass after the office so it never clips
 * into a wall or desk. The world-space laptop on the avatar's forearms stays the physical one.
 */
export function buildFirstPersonCarry(laptop: THREE.Object3D) {
  const root = new THREE.Group();
  root.name = 'first_person_carry';
  const jacket = new THREE.MeshStandardMaterial({ color: PLAYER_APPEARANCE.jacketHex, roughness: 0.72, metalness: 0.05 });
  const skin = new THREE.MeshStandardMaterial({ color: PLAYER_APPEARANCE.skinHex, roughness: 0.65, metalness: 0.02 });
  // Camera space: -Z is forward, +Y up. Laptop 0.74 m ahead and 0.18 m below the eye, tipped toward you,
  // so it fills the lower middle of the view above the chat bar at a natural size.
  const hold = new THREE.Group();
  hold.position.set(0, -0.18, -0.74);
  hold.rotation.x = 0.32;
  root.add(hold);
  // Hinge toward you, as on the avatar's forearms.
  laptop.position.set(0, 0.004, 0);
  laptop.rotation.set(0, Math.PI, 0);
  hold.add(laptop);
  const geometries: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    // Forearms come in from below the view and run forward under the laptop's side edges.
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.42, 12), jacket);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(side * 0.19, -0.035, 0.07);
    hold.add(forearm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skin);
    hand.scale.set(0.95, 0.7, 1.25);
    hand.position.set(side * 0.19, -0.022, -0.15);
    hold.add(hand);
    geometries.push(forearm.geometry, hand.geometry);
  }
  return {
    root,
    dispose() { jacket.dispose(); skin.dispose(); geometries.forEach(geometry => geometry.dispose()); },
  };
}
