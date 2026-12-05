import * as THREE from 'three';
import type { RoleType, SceneCharacterId } from '../types/simulation';
import { layout as salesLayout } from '../../../../background/src/config/layout.js';
import { CollisionWorld } from '../../../../background/src/world/collision.js';
import { furnishSales } from '../../../../background/modules/sales/floor.js';
import { studioPlacements } from '../../../../background/product-manager/src/studio.js';
import { stations, assetFiles } from '../../../../background/product-manager/src/layout.js';
import { salesRoom, studioRoom, salesDressing, studioDressing, interiorFootprints } from '../../../../background/src/config/dayOneRooms.js';
import { createContactShadowTexture } from './textures';
import { OfficeModels, interiorFile } from './officeModels';
import type { ConversationSpace, WallOccluder } from '../logic/conversationRouting';
import type { SeatSpot } from './characterBuilder';

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const offset = (base: THREE.Vector3, x: number, y: number, z: number) =>
  point(base.x + x, base.y + y, base.z + z);

// Floor radius used for every walking person's route (shoulders and swinging arms fit inside it).
export const PERSON_RADIUS_M = 0.3;
// Distance in front of a chair's centre where a person stands before sitting down.
const SEAT_FRONT_M = 0.35;
// Seat height until the chair GLB has loaded and been measured.
export const DEFAULT_SEAT_HEIGHT_M = 0.45;

export interface ChairSeat extends SeatSpot {
  front: THREE.Vector3;
  entry: THREE.Vector3;
}

function seatAt(centre: THREE.Vector3, yaw: number, entry: THREE.Vector3): ChairSeat {
  return {
    x: centre.x, z: centre.z, yaw, height: DEFAULT_SEAT_HEIGHT_M,
    front: point(centre.x + Math.sin(yaw) * SEAT_FRONT_M, 0, centre.z + Math.cos(yaw) * SEAT_FRONT_M),
    entry,
  };
}

function salesFixture(id: string, surfaceHeight: number) {
  const { position } = salesLayout.objects.find(item => item.id === id)!;
  return point(position[0], surfaceHeight, position[2]);
}

function studioStation(id: string, height: number) {
  const { x, z } = stations.find(station => station.id === id)!;
  return point(x, height, z);
}

// Heights are the measured tops of the supplied GLBs at their placed scale.
export function missionLayout(role: RoleType) {
  const sales = role === 'sales';
  const desk = sales ? salesFixture('workstation-1-desk', 0.65) : studioStation('analytics', 0.685);
  const table = sales ? salesFixture('meeting-table', 1.045) : studioStation('manager', 1.08);
  const side = sales ? salesFixture('workstation-3-desk', 0.65) : point(3.6, 0.57, -3.7);
  // Standing behind your own chair: the laptop, both phones and the handbook are within reach.
  // In the studio the desk chair is pulled out behind the desk, so stand just to its right.
  const spawn = point(desk.x + (sales ? 0.03 : 0.55), 0, desk.z + 1.6);
  const meetingYaw = sales ? Math.PI / 2 : 0;
  const display = sales ? point(-13.72, 1.92, table.z) : point(table.x, 2.02, -6.52);
  const presenter = sales ? point(-6.65, 0, table.z + 0.12) : point(table.x, 0, -1.78);
  const door = sales ? point(-6.1, 0, -3.5) : point(-2.7, 0, -1.5);
  const meetingBounds = sales
    ? { minX: -13.9, maxX: -5.12, minZ: -9.9, maxZ: door.z - 0.15 }
    // The laptop can meet the furniture just inside the studio carpet's front edge.
    : { minX: -9.1, maxX: -2.06, minZ: -6.6, maxZ: door.z };
  const bounds = (sales ? salesRoom : studioRoom).room;
  const playerDeskHead = point(spawn.x, 1.48, spawn.z);
  return {
    name: sales ? 'BeliFlow Sales office' : 'BeliFlow Product Manager studio',
    desk, side, table, door, display, spawn, presenter, meetingYaw, meetingBounds, bounds,
    furnitureBase: sales ? 0 : 0.035, sideScale: sales ? 1 : 2.05 / 2.5,
    // Keep the HDMI kit near the presenter on the actual tabletop.
    hdmi: sales ? offset(table, 1.1, 0, 0) : offset(table, 0.3, 0, 0.15),
    meetingThirdCamera: offset(presenter,
      Math.sin(meetingYaw) * 1.22 + Math.cos(meetingYaw) * 1.38, 2.3,
      Math.cos(meetingYaw) * 1.22 - Math.sin(meetingYaw) * 1.38),
    presets: {
      desk: { pos: offset(spawn, 0, 1.52, 0), look: offset(desk, 0.5, 0.32, 0) },
      visitor: { pos: offset(spawn, 0, 1.52, 0), look: offset(desk, 0, 0.55, -1.3) },
      pc: { pos: offset(desk, 0.82, 0.54, 0.97), look: offset(desk, 0.8, 0.18, 0.15) },
      phone: { pos: offset(desk, -0.8, 0.56, 1.05), look: offset(desk, -0.86, 0.1, 0.28) },
      meeting: { pos: offset(presenter, 0, 1.62, 0), look: offset(table, 0, 0.2, 0) },
    },
    // Real chairs. `front` is where a person stands before sitting back into the chair; `entry` is a
    // clear aisle point (0.3 m from every collider) that links the chair to the walk graph, so nobody
    // crosses a desk or the chair itself on the way in or out. Heights are measured once the GLBs load.
    seats: {
      bossOffice: seatAt(sales ? point(10.6, 0, -8.6) : point(6.2, 0, -2.45), sales ? 0 : Math.PI,
        sales ? point(9.0, 0, -8.25) : point(6.95, 0, -2.8)),
      visitor: seatAt(point(desk.x, 0, desk.z - 1.28), 0, point(desk.x + 0.75, 0, desk.z - 0.93)),
    },
    waypoints: {
      bossOfficeSeat: sales ? point(10.6, 0, -8.6) : point(6.2, 0, -2.45),
      bossDeskVisit: point(desk.x + 1.65, 0, desk.z + 0.65),
      managerDeskVisit: point(desk.x - 1.55, 0, desk.z + 0.55),
      managerStandby: sales ? point(-3.85, 0, -2.5) : point(1.35, 0, -1.65),
      receptionDoor: sales ? point(10.5, 0, 9.05) : point(0, 0, 5.9),
      visitorChairSeat: point(desk.x, 0, desk.z - 1.28),
      mockSalesStandby: point(side.x + 1.15, 0, side.z + 1.15),
      // Product Analyst clients wait in the lounge. Sales customers arrive through reception instead.
      bakeryStandby: sales ? point(-6.9, 0, 10.6) : point(-6.6, 0, 1.15),
      cafeStandby: sales ? point(-5.1, 0, 10.6) : point(-4.85, 0, 1.25),
      // The conference chairs are fused into the table model and tucked under its top, so nobody can
      // get into one without passing through an armrest. The panel stands beside the table instead,
      // clear of the presenter's walk from the door and of the display.
      meetingBossSpot: sales ? point(-9.3, 0, -4.4) : point(-8.0, 0, -4.4),
      meetingManagerSpot: sales ? point(-8.1, 0, -4.4) : point(-8.0, 0, -3.2),
      playerDeskHead, playerMeetingHead: offset(presenter, 0, 1.5, 0),
    },
  };
}

export type MissionLayout = ReturnType<typeof missionLayout>;

// The WebGL recovery view stays at the desk. Use the same desk and visitor seats as the 3D scene.
export function recoveryDeskSpace(role: RoleType, occupants: SceneCharacterId[]): ConversationSpace {
  const { waypoints } = missionLayout(role);
  const walls = role === 'sales' ? salesRoom.walls : studioRoom.walls;
  return {
    userPos: waypoints.playerDeskHead,
    npcs: occupants.map(id => {
      const seat = id === 'manager' ? waypoints.managerDeskVisit
        : id === 'boss' || id === 'mock_sales' ? waypoints.bossDeskVisit : waypoints.visitorChairSeat;
      return { id, active: true, position: { x: seat.x, y: id.startsWith('customer_') ? 1.15 : 1.5, z: seat.z } };
    }),
    wallOccluders: wallOccluders(walls as typeof salesRoom.walls),
  };
}

type Dressing = [string, number, number, number, number, number?];

function addWalls(collision: CollisionWorld, walls: typeof salesRoom.walls) {
  for (const wall of walls) {
    const alongX = wall.from[1] === wall.to[1];
    const axis = alongX ? 0 : 1;
    const fixed = wall.from[1 - axis];
    const half = wall.kind === 'glass' ? .045 : .10;
    let start = Math.min(wall.from[axis], wall.to[axis]);
    const end = Math.max(wall.from[axis], wall.to[axis]);
    const add = (a: number, b: number) => {
      if (b <= a) return;
      if (alongX) collision.addBox(a, b, fixed - half, fixed + half, wall.id);
      else collision.addBox(fixed - half, fixed + half, a, b, wall.id);
    };
    for (const opening of wall.openings ?? []) {
      if (opening.type !== 'door' && opening.type !== 'entrance') continue;
      if ('open' in opening && opening.open === false) continue;
      add(start, opening.from);
      start = opening.to;
    }
    add(start, end);
  }
}

const WALL_HEIGHT_M = 3.2;

// Wall boxes for line-of-sight speech routing (same shape as the backend routing contract).
// Unmarked doorways are open gaps in the authored floor plans. A closed door fills its opening.
export function wallOccluders(walls: typeof salesRoom.walls): WallOccluder[] {
  const out: WallOccluder[] = [];
  for (const wall of walls) {
    const alongX = wall.from[1] === wall.to[1];
    const axis = alongX ? 0 : 1;
    const fixed = wall.from[1 - axis];
    const half = wall.kind === 'glass' ? .045 : .10;
    const kind: WallOccluder['kind'] = wall.kind === 'glass' ? 'partition' : 'wall';
    const box = (a: number, b: number, id: string, doorOpen?: boolean) => {
      if (b <= a) return;
      const [minX, maxX, minZ, maxZ] = alongX ? [a, b, fixed - half, fixed + half] : [fixed - half, fixed + half, a, b];
      out.push({ id, kind: doorOpen === undefined ? kind : 'door', open: doorOpen,
        min: { x: minX, y: 0, z: minZ }, max: { x: maxX, y: WALL_HEIGHT_M, z: maxZ } });
    };
    let start = Math.min(wall.from[axis], wall.to[axis]);
    const end = Math.max(wall.from[axis], wall.to[axis]);
    let i = 0;
    for (const opening of wall.openings ?? []) {
      if (opening.type !== 'door' && opening.type !== 'entrance') continue;
      box(start, opening.from, wall.id + '#' + i++);
      box(opening.from, opening.to, wall.id + '#door' + i, !('open' in opening && opening.open === false));
      start = opening.to;
    }
    box(start, end, wall.id + '#' + i);
  }
  return out;
}

function furnishStudio(scene: THREE.Scene, models: OfficeModels, collision: CollisionWorld) {
  for (const asset of assetFiles) {
    for (const [x, z, width, yaw = 0] of studioPlacements[asset.role]) {
      const file = asset.role === 'desk' && x === stations.find(s => s.id === 'analytics')!.x ?
        interiorFile('player-workstation') : 'models/workplace/' + asset.id + '.glb';
      const instance = models.mount(scene, file, model => {
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = width / Math.max(size.x, size.z);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        if (asset.role !== 'building') collision.addFootprint({
          x, z, rotationY: yaw, size: [size.x * scale, size.z * scale], id: asset.id,
        });
      });
      instance.position.set(x, asset.role === 'building' ? -.42 : .035, z);
      instance.rotation.y = yaw;
    }
  }
  for (let i = 0; i < 7; i++) {
    const shrub = models.mount(scene, interiorFile('plant-fine'));
    shrub.position.set(-11 + i * 3.5, -.63, -9.8);
    shrub.scale.set(1.65, .94, 1.45);
    shrub.rotation.y = i * 1.7;
  }
}

export function buildWorkplace(scene: THREE.Scene, renderer: THREE.WebGLRenderer, role: RoleType, models: OfficeModels) {
  const layout = missionLayout(role);
  const sales = role === 'sales';
  const plan = sales ? salesRoom : studioRoom;
  const collision = new CollisionWorld(layout.bounds);
  addWalls(collision, plan.walls as typeof salesRoom.walls);
  scene.background = new THREE.Color(sales ? '#dce6e8' : '#dce7e3');
  scene.fog = new THREE.Fog(scene.background, 26, 74);
  scene.environmentIntensity = .45;
  scene.add(new THREE.HemisphereLight('#fff7e8', '#babbaa', 1.45));
  const sun = new THREE.DirectionalLight('#fff2db', 2.4);
  sun.position.set(-10, 16, -8);
  sun.castShadow = renderer.shadowMap.enabled;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 18, bottom: -18, near: 1, far: 58 });
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias = .035;
  scene.add(sun);
  models.mount(scene, interiorFile(sales ? 'sales-shell' : 'studio-shell'), model => {
    model.getObjectByName('Ceiling')?.traverse(child => { child.castShadow = false; });
  });
  if (sales) {
    furnishSales(scene, models, collision);
    // The boss's chair was tucked against the desk edge. Pull it back so he can stand in front of
    // it and sit down without his body going into the desk (chair, collider and seat move together).
    const bossChair = scene.getObjectByName('manager-chair');
    const bossChairBox = collision.boxes.find(box => box.id === 'manager-chair');
    const pullBack = layout.seats.bossOffice.z - (bossChair?.position.z ?? layout.seats.bossOffice.z);
    if (bossChair && bossChairBox) {
      bossChair.position.z += pullBack;
      bossChairBox.minZ += pullBack;
      bossChairBox.maxZ += pullBack;
    }
  } else {
    furnishStudio(scene, models, collision);
    // Visitors sit across the desk from you, so the studio needs the same visitor chair as Sales.
    const chairAsset = assetFiles.find(asset => asset.role === 'chair')!;
    const { x, z, yaw } = layout.seats.visitor;
    const chair = models.mount(scene, 'models/workplace/' + chairAsset.id + '.glb', model => {
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = 0.65 / Math.max(size.x, size.z);
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      collision.addFootprint({ x, z, rotationY: yaw, size: [size.x * scale, size.z * scale], id: 'visitor-chair' });
    });
    chair.name = 'visitor-chair';
    chair.position.set(x, layout.furnitureBase, z);
    chair.rotation.y = yaw;
  }
  for (const [name, x, y, z, angle, scale = 1] of (sales ? salesDressing : studioDressing) as Dressing[]) {
    const prop = models.mount(scene, interiorFile(name));
    prop.position.set(x, y, z);
    prop.scale.setScalar(scale);
    prop.rotation.y = THREE.MathUtils.degToRad(angle);
    const footprint = interiorFootprints[name];
    if (footprint) collision.addFootprint({ x, z, rotationY: prop.rotation.y,
      size: [footprint[0] * scale, footprint[1] * scale], id: name });
  }
  function addContactShadows() {
    // One soft-shadow draw call also grounds the furniture on software-rendered laptops.
    const obstacles = collision.boxes.filter(b => b.id && !plan.walls.some(w => w.id === b.id));
    const mat = new THREE.MeshBasicMaterial({ map:createContactShadowTexture(), transparent:true,
      depthWrite:false, opacity:.72, toneMapped:false });
    const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,obstacles.length);
    const transform = new THREE.Object3D();
    transform.rotation.x = -Math.PI / 2;
    obstacles.forEach((box,i) => {
      transform.position.set((box.minX+box.maxX)/2,.029,(box.minZ+box.maxZ)/2);
      transform.scale.set((box.maxX-box.minX)*1.5+.3,(box.maxZ-box.minZ)*1.5+.3,1);
      transform.updateMatrix();
      shadows.setMatrixAt(i,transform.matrix);
    });
    shadows.renderOrder=1;
    scene.add(shadows);
  }
  return { layout, collision, addContactShadows, occluders: wallOccluders(plan.walls as typeof salesRoom.walls) };
}
