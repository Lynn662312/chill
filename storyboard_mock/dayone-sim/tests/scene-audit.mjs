// Clearance audit of the live 3D office (run against the dev or production server).
// Checks the loaded scene, not the authored numbers: measured seats, collision-safe routes between
// every place a person can stand or sit, props resting on the real desk and table tops, the cast,
// the skinned cast on each rig, and NPCs never inside furniture or the player while they walk.
import assert from 'node:assert/strict';
import { launch } from '../../../background/tools/browser.mjs';

const base = process.env.SHIFT_URL || 'http://127.0.0.1:3000';
const watchSeconds = { sales: Number(process.env.AUDIT_SALES_S ?? 200), analyst: Number(process.env.AUDIT_ANALYST_S ?? 130) };

function observeScene() {
  const observer = new EventTarget();
  window.__THREE_DEVTOOLS__ = observer;
  window.npcAudit = { inside: [], crowding: [], frames: 0, seen: {} };
  observer.addEventListener('observe', event => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      if (scene.getObjectByName('player_avatar')) {
        window.shiftFrame = { scene, camera };
        const nav = scene.userData.officeNav;
        if (nav) {
          const audit = window.npcAudit;
          audit.frames++;
          const player = scene.getObjectByName('player_avatar').position;
          const seats = Object.values(nav.seats);
          for (const person of scene.children) {
            if (!person.name.startsWith('character_') || !person.visible) continue;
            const { x, z } = person.position;
            const last = audit.seen[person.name];
            audit.seen[person.name] = { x, z };
            if (!last || Math.hypot(x - last.x, z - last.z) < 1e-4) continue; // only people on the move
            // Stepping in front of a chair and backing into it happens inside its footprint on purpose.
            const atChair = seats.some(seat => Math.hypot(x - seat.x, z - seat.z) < 0.7);
            if (!atChair && !nav.collision.isFree(x, z, nav.personRadius - 0.08)) {
              audit.inside.push([person.name, +x.toFixed(2), +z.toFixed(2)]);
            }
            const gap = Math.hypot(x - player.x, z - player.z);
            if (gap < 0.55) audit.crowding.push([person.name, +gap.toFixed(2)]);
          }
        }
      }
      return render.call(this, scene, camera);
    };
  });
}

const browser = await launch();
try {
  for (const role of ['sales', 'analyst']) {
    const expectedFiles = {
      player: role === 'sales' ? 'sales' : 'product-analyst',
      boss: 'boss', manager: 'manager', customer_handicraft: 'customer-bakery', customer_cafe: 'customer-cafe',
      ...(role === 'analyst' ? { mock_sales: 'sales' } : {}),
    };
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(observeScene);
    await page.goto(`${base}/?autostart=1&role=${role}`);
    await page.waitForFunction(() => document.querySelector('[data-testid="office-canvas-mount"]')?.getAttribute('aria-busy') === 'false'
      && window.shiftFrame?.scene.userData.officeNav, null, { timeout: 180000 });
    await page.waitForFunction(ids => ids.every(id => window.shiftFrame.scene.userData.characterModels[id]),
      Object.keys(expectedFiles), { timeout: 120000 });

    const report = await page.evaluate(expectedFiles => {
      const { scene } = window.shiftFrame;
      const nav = scene.userData.officeNav;
      const { collision, layout, seats, personRadius: r, surfaceAt } = nav;
      const V = scene.position.constructor;
      const problems = [];
      // Distance from a point to the nearest collider, ignoring boxes that contain `skip`.
      const clearance = (p, skip) => Math.min(...collision.boxes.filter(b => !(skip && skip.x >= b.minX && skip.x <= b.maxX
        && skip.z >= b.minZ && skip.z <= b.maxZ)).map(b => Math.hypot(p.x - Math.max(b.minX, Math.min(p.x, b.maxX)),
        p.z - Math.max(b.minZ, Math.min(p.z, b.maxZ)))));

      const seatReport = {};
      for (const [name, seat] of Object.entries(seats)) {
        seatReport[name] = { height: +seat.height.toFixed(3), front: +clearance(seat.front, seat).toFixed(2), entry: +clearance(seat.entry).toFixed(2) };
        if (seat.height < 0.35 || seat.height > 0.8) problems.push(`${name} seat measured at ${seat.height} m`);
        if (!collision.isFree(seat.entry.x, seat.entry.z, r)) problems.push(`${name} entry is not a clear aisle point`);
        // Standing in front of the chair, the torso (0.12 m deep, arms at the sides) stays clear of the desk.
        if (clearance(seat.front, seat) < 0.2) problems.push(`${name} front spot is ${clearance(seat.front, seat).toFixed(2)} m from furniture`);
      }

      const w = layout.waypoints;
      const spots = { managerStandby: w.managerStandby, managerDeskVisit: w.managerDeskVisit, bossDeskVisit: w.bossDeskVisit,
        mockSalesStandby: w.mockSalesStandby, receptionDoor: w.receptionDoor, bakeryStandby: w.bakeryStandby,
        cafeStandby: w.cafeStandby, meetingBossSpot: w.meetingBossSpot, meetingManagerSpot: w.meetingManagerSpot,
        ...Object.fromEntries(Object.entries(seats).map(([name, seat]) => [name + 'Entry', seat.entry])) };
      const free = {};
      for (const [name, p] of Object.entries(spots)) {
        const f = collision.nearestFree(p.x, p.z, r);
        free[name] = f;
        const drift = Math.hypot(f.x - p.x, f.z - p.z);
        if (drift > 0.5) problems.push(`${name} has no clear floor nearby (nearest ${drift.toFixed(2)} m away)`);
      }
      const names = Object.keys(free);
      let routes = 0;
      for (const a of names) for (const b of names) {
        if (a >= b) continue;
        const path = collision.findPath(free[a].x, free[a].z, free[b].x, free[b].z, r);
        if (!path) { problems.push(`no collision-safe route ${a} -> ${b}`); continue; }
        let at = free[a];
        for (const [x, z] of path) {
          if (!collision.canWalk(at.x, at.z, x, z, r)) problems.push(`route ${a} -> ${b} cuts a corner`);
          at = { x, z };
        }
        routes++;
      }

      // Resting props: the bottom of what you see sits on the highest point under its footprint
      // (the desk inlay counts as the desk top).
      let inlay = null;
      scene.traverse(o => { if (!inlay && o.userData.assetId === 'desk-inlay') inlay = o.parent; });
      const props = {};
      for (const name of ['desk_keyboard', 'desk_laptop', 'meeting_laptop', 'hdmi_hub']) {
        const object = scene.getObjectByName(name);
        object.updateWorldMatrix(true, true);
        const min = new V(Infinity, Infinity, Infinity), max = new V(-Infinity, -Infinity, -Infinity);
        object.traverse(o => {
          if (!o.isMesh || o.material.visible === false) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const v = new V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
            min.min(v); max.max(v);
          }
        });
        let top = -Infinity;
        for (const [tx, tz] of [[.5, .5], [.15, .15], [.85, .15], [.15, .85], [.85, .85]]) {
          const y = surfaceAt(min.x + (max.x - min.x) * tx, min.z + (max.z - min.z) * tz, min.y + 0.12, inlay ? [inlay] : []);
          if (y !== null) top = Math.max(top, y);
        }
        props[name] = +(min.y - top).toFixed(4);
        if (Math.abs(min.y - top) > 0.004) problems.push(`${name} is ${(min.y - top).toFixed(3)} m off the surface`);
        if (name === 'desk_keyboard' && (Math.abs(max.x - min.x - 0.44) > 0.01 || max.y - min.y > 0.05)) {
          problems.push('keyboard must be 44 cm wide and rest flat');
        }
      }
      for (const [name, lift] of Object.entries(nav.settled)) if (Math.abs(lift) > 0.06) problems.push(`${name} not settled (${lift})`);

      const cast = [];
      scene.traverseVisible(o => { if (o.userData.interactType === 'character') cast.push(o.userData.characterId); });
      for (const [who, file] of Object.entries(expectedFiles)) {
        const rig = scene.getObjectByName(who === 'player' ? 'player_avatar' : 'character_' + who);
        const model = rig?.children.find(child => child.userData.assetSource === 'character-glb');
        let skinned = false;
        model?.traverseVisible(child => { if (child.isSkinnedMesh && child.skeleton.bones.length) skinned = true; });
        if (!skinned || scene.userData.characterModels[who] !== 'characters/' + file + '.glb') {
          problems.push(who + ' missing its visible skinned model ' + file);
        }
      }
      return { problems, seatReport, routes, props, settled: nav.settled, cast: cast.sort(),
        models: scene.userData.characterModels };
    }, expectedFiles);

    console.log(`${role}: seats ${JSON.stringify(report.seatReport)}`);
    console.log(`${role}: props off surface ${JSON.stringify(report.props)}; settled by ${JSON.stringify(report.settled)}`);
    console.log(`${role}: ${report.routes} collision-safe routes; cast ${report.cast.join(', ')}`);
    console.log(`${role}: character models ${JSON.stringify(report.models)}`);
    assert.deepEqual(report.problems, []);
    if (role === 'sales') assert.ok(!report.cast.includes('mock_sales'), 'no Sales Alex NPC while you are the Sales intern');
    else assert.ok(report.cast.includes('mock_sales'), 'Sales Alex is in the Product Analyst office');
    assert.deepEqual(Object.keys(report.models).sort(), Object.keys(expectedFiles).sort());

    // Watch the shift's scheduled walks: nobody passes through furniture or the player.
    await page.waitForTimeout(watchSeconds[role] * 1000);
    const audit = await page.evaluate(() => window.npcAudit);
    console.log(`${role}: watched ${audit.frames} frames; inside furniture ${audit.inside.length}, crowding the player ${audit.crowding.length}`);
    assert.deepEqual(audit.inside.slice(0, 5), [], 'people walk only through clear floor');
    assert.deepEqual(audit.crowding.slice(0, 5), [], 'people keep out of the player');
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS scene audit');
} finally {
  await browser.close();
}
