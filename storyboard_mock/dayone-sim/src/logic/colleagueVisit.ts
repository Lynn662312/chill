import { wallBlocks, type WallOccluder } from './conversationRouting.ts';
import { floorDistance, type FloorPoint } from './interactionRules.ts';

interface WalkableFloor {
  nearestFree(x: number, z: number, radius: number): FloorPoint;
  isFree(x: number, z: number, radius: number): boolean;
  canWalk(sx: number, sz: number, tx: number, tz: number, radius: number): boolean;
  findPath(sx: number, sz: number, tx: number, tz: number, radius: number): number[][] | null;
}

export function pathToPlayer(world: WalkableFloor, from: FloorPoint, player: FloorPoint, deskSpot: FloorPoint, walls: WallOccluder[], radius: number) {
  const start = world.nearestFree(from.x, from.z, radius);
  const bearing = Math.atan2(from.z - player.z, from.x - player.x);
  const candidates = [deskSpot, ...Array.from({ length: 8 }, (_, i) => {
    const angle = bearing + i * Math.PI / 4;
    return { x: player.x + Math.cos(angle) * 1.25, z: player.z + Math.sin(angle) * 1.25 };
  })];
  const head = { ...player, y: 1.5 };
  for (const spot of candidates) {
    const distance = floorDistance(spot, player);
    if (distance < 0.7 || distance > 2.5 || !world.isFree(spot.x, spot.z, radius)) continue;
    if (walls.some(wall => wallBlocks(head, { ...spot, y: 1.5 }, wall))) continue;
    const route = world.findPath(start.x, start.z, spot.x, spot.z, radius);
    if (route) {
      const steps = [[start.x, start.z], ...route];
      if (steps.every(([x, z], i) => i === 0 || world.canWalk(steps[i - 1][0], steps[i - 1][1], x, z, radius))) return steps;
    }
  }
  return [];
}
