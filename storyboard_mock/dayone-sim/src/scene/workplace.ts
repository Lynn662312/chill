import * as THREE from 'three';
import type { RoleType } from '../types/simulation';
import { layout as salesLayout } from '../../../../background/src/config/layout.js';
import { CollisionWorld } from '../../../../background/src/world/collision.js';
import { buildSalesFloor } from '../../../../background/modules/sales/floor.js';
import { buildProductStudio } from '../../../../background/product-manager/src/studio.js';
import { stations } from '../../../../background/product-manager/src/layout.js';
import { ROOM } from '../../../../background/product-manager/src/navigation.js';

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const offset = (base: THREE.Vector3, x: number, y: number, z: number) =>
  point(base.x + x, base.y + y, base.z + z);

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
  const spawn = point(desk.x + 0.03, 0, desk.z + 2.5);
  const meetingYaw = sales ? Math.PI / 2 : 0;
  const display = sales ? point(-13.72, 1.92, table.z) : point(table.x, 2.02, -6.52);
  const presenter = sales ? point(-6.65, 0, table.z + 0.12) : point(table.x, 0, -1.78);
  const door = sales ? point(-6.1, 0, -3.5) : point(-2.7, 0, -1.5);
  const meetingBounds = sales
    ? { minX: -13.9, maxX: -5.12, minZ: -9.9, maxZ: door.z - 0.15 }
    : { minX: -9.1, maxX: -2.06, minZ: -6.6, maxZ: door.z - 0.1 };
  const bounds = sales ? salesLayout.room : {
    minX: -ROOM.x - 0.25, maxX: ROOM.x + 0.25, minZ: -ROOM.z - 0.25, maxZ: ROOM.z + 0.25,
  };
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
    waypoints: {
      bossOfficeSeat: sales ? point(10.6, 0, -8.35) : point(6.2, 0, -2.45),
      bossDeskVisit: point(desk.x + 1.65, 0, desk.z + 0.65),
      managerDeskVisit: point(desk.x - 1.55, 0, desk.z + 0.55),
      managerStandby: sales ? point(-3.85, 0, -2.5) : point(1.35, 0, -1.65),
      receptionDoor: sales ? point(10.5, 0, 9.05) : point(0, 0, 5.9),
      visitorChairSeat: point(desk.x, 0, desk.z - 1.28),
      mockSalesStandby: point(side.x + 1.15, 0, side.z + 1.15),
      meetingBossSeat: offset(table, -0.65, -table.y, -1.13),
      meetingManagerSeat: offset(table, 0.65, -table.y, -1.13),
      playerDeskHead, playerMeetingHead: offset(presenter, 0, 1.5, 0),
    },
  };
}

export type MissionLayout = ReturnType<typeof missionLayout>;

export function buildWorkplace(scene: THREE.Scene, renderer: THREE.WebGLRenderer, role: RoleType) {
  const layout = missionLayout(role);
  const collision = new CollisionWorld(layout.bounds);
  if (role === 'sales') return { layout, collision, ...buildSalesFloor(scene, renderer, collision) };

  const studio = buildProductStudio(scene, renderer);
  scene.environmentIntensity = 0.2;
  let synced = 0;
  function syncFootprints() {
    // The standalone studio pads each obstacle for its player. CollisionWorld adds the radius during movement.
    for (; synced < studio.colliders.length; synced++) {
      const { x, z, w, d } = studio.colliders[synced];
      collision.addBox(x - w + 0.25, x + w - 0.25, z - d + 0.25, z + d - 0.25);
    }
  }
  syncFootprints();
  const missing: string[] = [];
  const ready = studio.loadFurniture((id, status) => {
    if (status === 'error') missing.push(id);
  }, syncFootprints).then(() => missing);
  return { layout, collision, ready, dispose: studio.dispose };
}
