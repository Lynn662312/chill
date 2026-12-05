import { Box3, Mesh, Object3D, Ray, Vector3 } from 'three';

export interface Point { x: number; z: number }
export interface ActorFootprint extends Point { radius: number }

// Enclose the sampled walking, carry and gesture clips, including room for blends.
export const WALK_RADIUS = 0.53;
export const CARRY_RADIUS = 0.70;
export const GESTURE_RADIUS = 0.90;
const GRID = 0.22;
const MAX_X = 9.77;
const MAX_Z = 8.78;
const COLUMNS = Math.floor(MAX_X * 2 / GRID);
const ROWS = Math.floor(MAX_Z * 2 / GRID);
const SIZE = COLUMNS * ROWS;

function segmentBox(from: Point, to: Point, box: Box3, padding: number) {
  let enter = 0;
  let leave = 1;
  for (const axis of ['x', 'z'] as const) {
    const min = box.min[axis] - padding;
    const max = box.max[axis] + padding;
    const start = from[axis];
    const delta = to[axis] - start;
    if (!delta) {
      if (start < min || start > max) return false;
      continue;
    }
    const first = (min - start) / delta;
    const last = (max - start) / delta;
    enter = Math.max(enter, Math.min(first, last));
    leave = Math.min(leave, Math.max(first, last));
    if (enter > leave) return false;
  }
  return true;
}

function segmentActor(from: Point, to: Point, actor: ActorFootprint, padding: number) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((actor.x - from.x) * dx + (actor.z - from.z) * dz) / lengthSquared)) : 0;
  return Math.hypot(from.x + dx * t - actor.x, from.z + dz * t - actor.z) <= actor.radius + padding;
}

const gridPoint = (i: number): Point => ({ x: (i % COLUMNS) * GRID - MAX_X, z: Math.floor(i / COLUMNS) * GRID - MAX_Z });

export function createOfficeCollision(scene: Object3D) {
  const solids: Box3[] = [];
  const walkSolids: Box3[] = [];
  const floors: Box3[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    if (Array.isArray(object.material) ? object.material.every((mat) => !mat.visible) : !object.material.visible) return;
    const box = new Box3().setFromObject(object);
    if (object.userData.walkableFloor) {
      floors.push(box);
      return;
    }
    // Flat office. Project every solid in reach of a standing character onto the floor.
    if (box.max.y > 0.035 && box.min.y < 3.6) solids.push(box);
    if (box.max.y > 0.035 && box.min.y < 2.15) walkSolids.push(box);
  });

  function inside(point: Point, radius: number) {
    return Math.abs(point.x) + radius < MAX_X && Math.abs(point.z) + radius < MAX_Z;
  }

  function clear(from: Point, to: Point, radius: number, actors: readonly ActorFootprint[]) {
    return inside(to, radius) && !walkSolids.some((box) => segmentBox(from, to, box, radius))
      && !actors.some((actor) => segmentActor(from, to, actor, radius));
  }

  const fits = (point: Point, radius: number, actors: readonly ActorFootprint[]) => clear(point, point, radius, actors);

  function move(from: Point, target: Point, radius: number, actors: readonly ActorFootprint[], slide = false): Point {
    if (clear(from, target, radius, actors)) return target;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 8; step++) {
      const t = (low + high) / 2;
      const next = { x: from.x + (target.x - from.x) * t, z: from.z + (target.z - from.z) * t };
      if (clear(from, next, radius, actors)) low = t;
      else high = t;
    }
    const stop = { x: from.x + (target.x - from.x) * low, z: from.z + (target.z - from.z) * low };
    if (!slide) return stop;
    const horizontal = { x: target.x, z: stop.z };
    const vertical = { x: stop.x, z: target.z };
    if (Math.abs(target.x - stop.x) >= Math.abs(target.z - stop.z) && clear(stop, horizontal, radius, actors)) return horizontal;
    if (clear(stop, vertical, radius, actors)) return vertical;
    return clear(stop, horizontal, radius, actors) ? horizontal : stop;
  }

  function nearby(point: Point, radius: number, actors: readonly ActorFootprint[], maxDistance = 1.6): Point[] {
    if (fits(point, radius, actors)) return [point];
    const points: Point[] = [];
    for (let distance = GRID / 2; distance <= maxDistance; distance += GRID / 2) {
      for (let angle = 0; angle < 16; angle++) {
        const radians = angle * Math.PI / 8;
        const candidate = { x: point.x + Math.cos(radians) * distance, z: point.z + Math.sin(radians) * distance };
        if (fits(candidate, radius, actors)) points.push(candidate);
      }
      if (points.length) return points;
    }
    return points;
  }

  function route(from: Point, target: Point, radius: number, actors: readonly ActorFootprint[]): Point[] {
    const destinations = nearby(target, radius, actors);
    const goal = destinations.find((destination) => clear(from, destination, radius, actors)) ?? destinations[0];
    if (!goal) return [];
    if (clear(from, goal, radius, actors)) return [goal];

    const g = new Float64Array(SIZE).fill(Infinity);
    const previous = new Int32Array(SIZE).fill(-1);
    const open = new Set<number>();
    const seen = new Uint8Array(SIZE);
    const column = Math.round((from.x + MAX_X) / GRID);
    const row = Math.round((from.z + MAX_Z) / GRID);
    for (let z = Math.max(0, row - 2); z <= Math.min(ROWS - 1, row + 2); z++) {
      for (let x = Math.max(0, column - 2); x <= Math.min(COLUMNS - 1, column + 2); x++) {
        const index = z * COLUMNS + x;
        const point = gridPoint(index);
        if (!clear(from, point, radius, actors)) continue;
        g[index] = Math.hypot(from.x - point.x, from.z - point.z);
        open.add(index);
      }
    }
    while (open.size) {
      let index = -1;
      let score = Infinity;
      for (const candidate of open) {
        const point = gridPoint(candidate);
        const cost = g[candidate] + Math.hypot(point.x - goal.x, point.z - goal.z);
        if (cost < score) { index = candidate; score = cost; }
      }
      open.delete(index);
      seen[index] = 1;
      const point = gridPoint(index);
      if (Math.hypot(point.x - goal.x, point.z - goal.z) < GRID * 2 && clear(point, goal, radius, actors)) {
        const path = [goal];
        for (let at = index; at !== -1; at = previous[at]) path.push(gridPoint(at));
        path.reverse();
        const waypoints: Point[] = [];
        let start = from;
        for (let i = 0; i < path.length; i++) {
          let end = path.length - 1;
          while (end > i && !clear(start, path[end], radius, actors)) end--;
          start = path[end];
          waypoints.push(start);
          i = end;
        }
        return waypoints;
      }
      const x = index % COLUMNS;
      const z = Math.floor(index / COLUMNS);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = index + dx + dz * COLUMNS;
          if (x + dx < 0 || x + dx >= COLUMNS || z + dz < 0 || z + dz >= ROWS || seen[next]) continue;
          const cost = g[index] + Math.hypot(dx, dz) * GRID;
          if (cost >= g[next] || !clear(point, gridPoint(next), radius, actors)) continue;
          g[next] = cost;
          previous[next] = index;
          open.add(next);
        }
      }
    }
    return [];
  }

  const ray = new Ray();
  const hit = new Vector3();
  const padded = new Box3();
  function pullCamera(anchor: Vector3, position: Vector3) {
    const distance = anchor.distanceTo(position);
    if (!distance) return;
    ray.origin.copy(anchor);
    ray.direction.subVectors(position, anchor).normalize();
    let travel = distance;
    for (const box of solids) {
      if (!ray.intersectBox(padded.copy(box).expandByScalar(0.12), hit)) continue;
      // The head anchor can graze the padding at an oblique angle.
      const depth = anchor.distanceTo(hit);
      if (depth < travel) travel = Math.max(0, depth - 0.04);
    }
    if (travel < distance) ray.at(travel, position);
  }

  return {
    fits, move, nearby, route, pullCamera,
    floorY(point: Point, radius: number) {
      let height = 0;
      for (const floor of floors) {
        if (segmentBox(point, point, floor, radius)) height = Math.max(height, floor.max.y);
      }
      return height;
    },
  };
}
