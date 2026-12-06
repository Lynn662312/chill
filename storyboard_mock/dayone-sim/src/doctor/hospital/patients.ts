// Real people in the hospital: the character team's rigged VRM models (ai/characters/vrm on the
// feat/ai-characters branch), posed with their humanoid skeleton: lying in bed, or standing with
// arms down. VRM 1.0 models face +Z in a T-pose; bones come from the VRMC_vrm humanoid map.
import * as THREE from 'three';
import { BED_TOP, OR_TABLE_TOP } from './assets';
import { instance, relaxArms, rotateBone, type CharacterId } from './characters';

export type { CharacterId };

const X = new THREE.Vector3(1, 0, 0);

/** Lying on the back, head towards local -Z, back on y = `surface`, top of the head at z = `headZ`. */
async function lyingCharacter(id: CharacterId, baseUrl: string, surface: number, headZ: number) {
  const { model, bones } = await instance(id, baseUrl);
  relaxArms(bones);
  rotateBone(bones.head, X, 0.12); // chin slightly down onto the pillow
  // relaxed feet: toes along the legs rather than up at the ceiling (keeps shoes under the blanket)
  rotateBone(bones.leftFoot, X, 1.1);
  rotateBone(bones.rightFoot, X, 1.1);
  const group = new THREE.Group();
  group.add(model);
  model.rotation.x = -Math.PI / 2; // head to -Z, face up
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  model.position.y += surface - box.min.y - 0.03;
  model.position.z += headZ - box.min.z;
  return group;
}

/** A patient in a hospital bed object (bed frame: head at -Z), under the bed's blanket. */
export async function addBedPatient(bed: THREE.Object3D, id: CharacterId, baseUrl: string) {
  const patient = await lyingCharacter(id, baseUrl, BED_TOP - 0.08, -0.98);
  patient.name = `patient:${id}`;
  bed.add(patient);
  return patient;
}

/** The surgical patient on the operating table (table frame: lies along X, head at +X), under a sterile drape. */
export async function addTablePatient(table: THREE.Object3D, id: CharacterId, baseUrl: string) {
  const patient = await lyingCharacter(id, baseUrl, OR_TABLE_TOP - 0.1, -0.98);
  patient.rotation.y = -Math.PI / 2; // head from -Z to +X
  patient.name = `patient:${id}`;
  const drapeMat = new THREE.MeshStandardMaterial({ color: '#3d86a8', roughness: 0.95 });
  const parts = [
    // drape over the body from the chest to the feet
    { geo: new THREE.BoxGeometry(1.5, 0.3, 0.62), mat: drapeMat, pos: [-0.3, OR_TABLE_TOP + 0.12, 0] },
    // drape hanging over the table sides
    { geo: new THREE.BoxGeometry(1.5, 0.4, 0.66), mat: drapeMat, pos: [-0.28, OR_TABLE_TOP - 0.12, 0] },
    // anaesthesia screen between the head and the sterile field
    { geo: new THREE.BoxGeometry(0.01, 0.6, 0.7), mat: drapeMat, pos: [0.55, OR_TABLE_TOP + 0.35, 0] },
  ];
  for (const { geo, mat, pos } of parts) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...(pos as [number, number, number]));
    m.castShadow = m.receiveShadow = true;
    table.add(m);
  }
  // exposed, iodine-stained surgical site on the abdomen
  const site = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), new THREE.MeshStandardMaterial({ color: '#c98a5e', roughness: 0.6 }));
  site.rotation.x = -Math.PI / 2;
  site.position.set(0.05, OR_TABLE_TOP + 0.272, 0);
  table.add(site);
  table.add(patient);
  return patient;
}
