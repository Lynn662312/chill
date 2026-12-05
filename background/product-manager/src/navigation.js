export const CAMERA_MODES = ['bird', 'first', 'third'];
export const SPAWN = { x: 0, z: 3.9 };
export const ROOM = { x: 8.75, z: 6.15 };
export function isFree(x, z, obstacles) {
  return Math.abs(x) < ROOM.x && Math.abs(z) < ROOM.z && !obstacles.some(c => Math.abs(x - c.x) < c.w && Math.abs(z - c.z) < c.d);
}
export function movePlayer(position, input, yaw, dt, obstacles, fast = false) {
  const magnitude = Math.hypot(input.x, input.z);
  if (!magnitude) return { ...position };
  const speed = (fast ? 4.2 : 2.5) * Math.min(dt, 0.05) / Math.max(magnitude, 1);
  const dx = (input.x * Math.cos(yaw) + input.z * Math.sin(yaw)) * speed;
  const dz = (-input.x * Math.sin(yaw) + input.z * Math.cos(yaw)) * speed;
  let { x, z } = position;
  if (isFree(x + dx, z, obstacles)) x += dx;
  if (isFree(x, z + dz, obstacles)) z += dz;
  return { x, z };
}
export function findFreePoint(point, obstacles) {
  if (isFree(point.x, point.z, obstacles)) return { ...point };
  for (let radius = 0.3; radius < 4; radius += 0.3) {
    for (let i = 0; i < 24; i++) {
      const x = point.x + Math.sin(i * Math.PI / 12) * radius;
      const z = point.z + Math.cos(i * Math.PI / 12) * radius;
      if (isFree(x, z, obstacles)) return { x, z };
    }
  }
  return { ...SPAWN };
}
