// Validates the editable config so layout/asset edits fail fast in `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layout } from '../src/config/layout.js';
import { assets } from '../src/config/assets.js';
import { INTERACTION_TYPES } from '../src/world/interactions.js';

const { minX, maxX, minZ, maxZ } = layout.room;
const inside = ([x, , z]) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
const allInteractions = [
  ...layout.objects.flatMap(o => (o.interactions || []).map(i => ({ ...i, owner: o.id }))),
  ...layout.npcs.filter(n => n.interaction).map(n => ({ ...n.interaction, owner: n.id })),
];

test('object and NPC ids are unique', () => {
  const ids = [...layout.objects.map(o => o.id), ...layout.npcs.map(n => n.id)];
  assert.equal(new Set(ids).size, ids.length, 'duplicate: ' + ids.filter((v, i) => ids.indexOf(v) !== i));
});

test('interaction ids are unique and stable-looking (kebab-case)', () => {
  const ids = allInteractions.map(i => i.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate: ' + ids.filter((v, i) => ids.indexOf(v) !== i));
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/, id);
});

test('every required interaction type is present', () => {
  const types = new Set(allInteractions.map(i => i.type));
  for (const t of INTERACTION_TYPES) assert.ok(types.has(t), 'missing ' + t);
});

test('every interaction has a known type and a positive radius', () => {
  for (const i of allInteractions) {
    assert.ok(INTERACTION_TYPES.includes(i.type), `${i.id}: unknown type ${i.type}`);
    assert.ok((i.radius ?? 1.8) > 0, `${i.id}: radius`);
  }
});

test('objects, NPCs and spawns are inside the floor plan', () => {
  for (const o of layout.objects) assert.ok(inside(o.position), `${o.id} at ${o.position}`);
  for (const n of layout.npcs) assert.ok(inside(n.position), `${n.id} at ${n.position}`);
  for (const [name, s] of Object.entries(layout.spawns)) assert.ok(inside(s.position), `spawn ${name}`);
  assert.ok(layout.spawns[layout.defaultSpawn], 'defaultSpawn must exist');
});

test('every referenced asset exists in the registry with a placeholder', () => {
  for (const o of layout.objects) {
    if (o.asset === null) continue;
    assert.ok(assets[o.asset], `${o.id} → unknown asset "${o.asset}"`);
  }
  for (const [id, a] of Object.entries(assets)) assert.ok(a.placeholder, `${id} needs a placeholder fallback`);
});

test('enabled asset files exist on disk', () => {
  for (const [id, a] of Object.entries(assets)) {
    if (!a.file || a.enabled === false) continue;
    assert.ok(fs.existsSync(new URL('../public/' + a.file, import.meta.url)), `${id}: missing public/${a.file} — run npm run optimize-assets`);
  }
});

test('walls are axis-aligned and openings lie within them', () => {
  for (const w of layout.walls) {
    const alongX = w.from[1] === w.to[1];
    assert.ok(alongX || w.from[0] === w.to[0], `${w.id} is diagonal`);
    const [a, b] = alongX ? [w.from[0], w.to[0]].sort((p, q) => p - q) : [w.from[1], w.to[1]].sort((p, q) => p - q);
    for (const o of w.openings || []) assert.ok(o.from >= a && o.to <= b && o.from < o.to, `${w.id} opening ${o.from}..${o.to}`);
  }
});
