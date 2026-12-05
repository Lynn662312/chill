import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/world/collision.js';

const world = () => {
  const w = new CollisionWorld({ minX: -5, maxX: 5, minZ: -5, maxZ: 5 });
  w.addBox(-1, 1, -0.1, 0.1, 'wall');
  return w;
};

test('free space and blocked space', () => {
  const w = world();
  assert.equal(w.isFree(0, 2, 0.3), true);
  assert.equal(w.isFree(0, 0.3, 0.3), false);
  assert.equal(w.isFree(4.9, 0, 0.3), false, 'room bounds');
});

test('movement slides along walls instead of stopping', () => {
  const w = world();
  const r = w.move(0, 1, 0.5, -1, 0.3); // diagonal into the wall
  assert.ok(r.blocked);
  assert.ok(r.z >= 0.4 - 1e-9, 'stopped before wall: ' + r.z);
  assert.ok(r.x > 0.4, 'slid sideways: ' + r.x);
});

test('fast movement does not tunnel through thin walls', () => {
  const w = world();
  const r = w.move(0, 1, 0, -3, 0.3);
  assert.ok(r.z > 0, 'tunnelled to ' + r.z);
});

test('rotated footprints become conservative AABBs', () => {
  const w = new CollisionWorld({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 });
  const b = w.addFootprint({ x: 0, z: 0, rotationY: Math.PI / 2, size: [4, 1] });
  assert.ok(Math.abs(b.maxX - 0.5) < 1e-9 && Math.abs(b.maxZ - 2) < 1e-9);
  const off = w.addFootprint({ x: 0, z: 0, rotationY: Math.PI / 2, size: [1, 1], offset: [0, 2] }); // local +Z → world +X
  assert.ok(Math.abs((off.minX + off.maxX) / 2 - 2) < 1e-9);
});

test('nearestFree escapes from inside an obstacle', () => {
  const w = world();
  const p = w.nearestFree(0, 0, 0.3);
  assert.ok(w.isFree(p.x, p.z, 0.3));
});
