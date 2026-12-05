// Run against the integrated Express app (dev or production) with the background project's browser tooling.
// Every action uses mouse and keyboard input. The player walks to each object (2.2 m reach); nothing teleports.
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
import { selectConversationTarget } from '../../storyboard_mock/dayone-sim/src/logic/conversationRouting.ts';

const baseUrl = process.env.SHIFT_URL || 'http://127.0.0.1:3000';
const REACH = 2.2;
const shifts = [
  { role: 'sales', button: 'Become a Sales', office: 'BeliFlow Sales office', models: ['sales-shell','reception','product_samples','deal_bell'],
    cast: { must: ['boss', 'manager'], never: ['mock_sales'] },
    lounge: [['s','z',1.8],['a','x',-9.55],['s','z',11.02]], route: [['s', 'z', 1.8], ['a', 'x', -7.38], ['w', 'z', -2.73], ['d', 'x', -6.35]] },
  { role: 'analyst', button: 'Become a Product Analyst', office: 'BeliFlow Product Manager studio', models: ['studio-shell','monitor','hi3d-modern-office-building-3d-miniature-model-allparts-20261205-184735'],
    cast: { must: ['boss', 'manager', 'mock_sales', 'customer_handicraft', 'customer_cafe'], never: [] },
    // Follow the south wall past the collaboration desks and the plant at (8.2, 5.2).
    lounge: [['s','z',2.5],['a','x',-0.67],['s','z',6.16],['d','x',6.5],['s','z',6.16],['d','x',9.26],['w','z',1.1],['d','x',10.8]], route: [['s', 'z', 2.5], ['a', 'x', -3.1]] },
];

// Observe the rendered scene to locate the real meshes, and record the avatar every frame
// so the test can prove the player never jumps.
function observeScene() {
  const observer = new EventTarget();
  window.__THREE_DEVTOOLS__ = observer;
  window.avatarTrack = { last: null, maxStep: 0, frames: 0 };
  window.npcTrack = { last: {}, maxStep: 0, who: '' };
  observer.addEventListener('observe', event => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      const result = render.call(this, scene, camera);
      const avatar = scene.getObjectByName('player_avatar');
      if (avatar) {
        window.shiftFrame = { scene, camera };
        const t = window.avatarTrack;
        const p = avatar.position;
        if (t.last) t.maxStep = Math.max(t.maxStep, Math.hypot(p.x - t.last.x, p.z - t.last.z));
        t.last = { x: p.x, z: p.z };
        t.frames++;
        // NPCs too: any visible character that moves more than a stride in one frame teleported.
        const n = window.npcTrack;
        for (const child of scene.children) {
          if (!child.name.startsWith('character_')) continue;
          const prev = n.last[child.name];
          if (child.visible && prev) {
            const step = Math.hypot(child.position.x - prev.x, child.position.z - prev.z);
            if (step > n.maxStep) { n.maxStep = step; n.who = child.name; }
          }
          n.last[child.name] = child.visible ? { x: child.position.x, z: child.position.z } : null;
        }
      }
      return result;
    };
  });
}

const resetTrack = page => page.evaluate(() => {
  window.avatarTrack = { last: null, maxStep: 0, frames: 0 };
  window.npcTrack = { last: {}, maxStep: 0, who: '' };
});
async function assertNoTeleport(page, where) {
  const t = await page.evaluate(() => window.avatarTrack);
  assert.ok(t.frames > 10, 'avatar was tracked');
  // Walking speed is 3.1 m/s with a 0.18 s frame cap, so one frame never covers more than ~0.56 m.
  assert.ok(t.maxStep < 0.6, `${where}: avatar jumped ${t.maxStep.toFixed(2)} m in one frame`);
  // NPCs walk at most 1.85 m/s with a 0.08 s step, plus a final snap of under 0.08 m.
  const n = await page.evaluate(() => window.npcTrack);
  assert.ok(n.maxStep < 0.35, `${where}: ${n.who} jumped ${n.maxStep.toFixed(2)} m in one frame`);
}

// The carried laptop sits on the avatar's forearms: in front of the chest, at forearm height.
async function assertLaptopInHands(page, where) {
  // Software WebGL can drop to a frame or two per second, so wait for the frame that shows it, then let the arms settle.
  await page.waitForFunction(() => window.shiftFrame.scene.getObjectByName('carried_laptop').visible, null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const carry = await page.evaluate(() => {
    const { scene } = window.shiftFrame;
    const laptop = scene.getObjectByName('carried_laptop');
    const avatar = scene.getObjectByName('player_avatar');
    const yaw = avatar.rotation.y; // avatar faces +Z rotated by yaw
    const dx = laptop.position.x - avatar.position.x, dz = laptop.position.z - avatar.position.z;
    const copies = []; scene.traverse(o => { if (o.name === 'carried_laptop') copies.push(o.visible); });
    return { copies, data: JSON.stringify(document.querySelector('[data-state]')?.dataset), visible: laptop.visible, ahead: dx * Math.sin(yaw) + dz * Math.cos(yaw),
      side: dx * Math.cos(yaw) - dz * Math.sin(yaw), y: laptop.position.y };
  });
  assert.ok(carry.visible, `${where}: carried laptop is shown ${JSON.stringify(carry)}`);
  assert.ok(carry.ahead > 0.12 && carry.ahead < 0.45, `${where}: laptop ${carry.ahead.toFixed(2)} m in front of the body`);
  assert.ok(Math.abs(carry.side) < 0.05, `${where}: laptop centred between both hands (${carry.side.toFixed(2)} m off)`);
  assert.ok(carry.y > 0.95 && carry.y < 1.3, `${where}: laptop at forearm height (${carry.y.toFixed(2)} m)`);
}

// Screen point of a visible interactable, plus its floor distance from the avatar.
function findProp(page, target, label, timeout = 30000) {
  return page.waitForFunction(({ target, label }) => {
    const { scene, camera } = window.shiftFrame;
    const avatar = scene.getObjectByName('player_avatar').position;
    let hit;
    scene.traverseVisible(object => {
      if (hit || object.userData.interactType !== target || (label && object.userData.label !== label)) return;
      const world = object.getWorldPosition(camera.position.clone());
      const projected = world.clone().project(camera);
      const x = (projected.x + 1) * innerWidth / 2;
      const y = (1 - projected.y) * innerHeight / 2;
      if (projected.z > 0 && projected.z < 1 && document.elementFromPoint(x, y)?.tagName === 'CANVAS') {
        hit = { x, y, distance: Math.hypot(world.x - avatar.x, world.z - avatar.z) };
      }
    });
    return hit;
  }, { target, label }, { timeout }).then(handle => handle.jsonValue());
}

// Wait for the scene to apply the latest interaction state before measuring the prop.
function propBearing(page, target, label) {
  return page.waitForFunction(({ target, label }) => {
    const { scene } = window.shiftFrame;
    const a = scene.getObjectByName('player_avatar').position;
    let best = null;
    scene.traverseVisible(o => {
      if (o.userData.interactType !== target || (label && o.userData.label !== label)) return;
      const w = o.getWorldPosition(a.clone());
      const distance = Math.hypot(w.x - a.x, w.z - a.z);
      if (!best || distance < best.distance) best = { distance, yaw: Math.atan2(-(w.x - a.x), -(w.z - a.z)) };
    });
    return best;
  }, { target, label }, { timeout: 15000 }).then(handle => handle.jsonValue());
}

async function clickProp(page, target, label) {
  // Like a player: step closer if needed, turn to look at it, then click.
  if ((await propBearing(page, target, label)).distance > REACH - 0.2) await walkUpTo(page, target, REACH - 0.35, label);
  if (!await findProp(page, target, label, 1500).then(() => true, () => false)) {
    await faceYaw(page, (await propBearing(page, target, label)).yaw);
  }
  const { x, y, distance } = await findProp(page, target, label);
  assert.ok(distance <= REACH + 0.4, `${target} clicked from ${distance.toFixed(2)} m`);
  await page.mouse.click(x, y);
  if (process.env.DEBUG_PLAYTHROUGH) {
    await page.waitForTimeout(400);
    const toast = await page.locator('[role="status"], .fixed.bottom-24').allInnerTexts();
    console.log(`  clicked ${target} at ${distance.toFixed(2)} m`, toast.join(' | ').slice(0, 200));
  }
}

// Click things on screen that are clearly out of reach: nothing may open, and an unblocked
// one shows the walk-closer hint. (A far object behind a wall simply takes no click.)
async function clickFarPropIsRefused(page) {
  const candidates = await page.evaluate(reach => {
    const { scene, camera } = window.shiftFrame;
    const avatar = scene.getObjectByName('player_avatar').position;
    const out = [];
    scene.traverseVisible(object => {
      if (!object.userData.interactType) return;
      const world = object.getWorldPosition(camera.position.clone());
      const distance = Math.hypot(world.x - avatar.x, world.z - avatar.z);
      if (distance < reach + 1.2) return;
      const projected = world.clone().project(camera);
      const x = (projected.x + 1) * innerWidth / 2;
      const y = (1 - projected.y) * innerHeight / 2;
      if (projected.z > 0 && projected.z < 1 && Math.abs(projected.x) < .9 && Math.abs(projected.y) < .9
        && document.elementFromPoint(x, y)?.tagName === 'CANVAS') out.push({ x, y, type: object.userData.interactType, distance });
    });
    return out;
  }, REACH);
  const dialogsBefore = await page.getByRole('dialog').count();
  for (const far of candidates) {
    // Only click when the hover hint confirms the pointer is on a far object (not a nearer prop in front).
    await page.mouse.move(far.x, far.y);
    const farHover = await page.getByText('· walk closer').first().waitFor({ timeout: 600 }).then(() => true, () => false);
    if (!farHover) continue;
    await page.mouse.click(far.x, far.y);
    const hinted = await page.getByText(/Walk closer to (use it|talk|someone)/).first().waitFor({ timeout: 1500 }).then(() => true, () => false);
    assert.equal(await page.getByRole('dialog').count(), dialogsBefore, `far ${far.type} must not open anything`);
    assert.ok(hinted, `far ${far.type} shows a walk-closer hint`);
    return far;
  }
  return null;
}

async function setView(page, view) {
  const visible = () => page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').visible);
  if ((await visible()) !== (view === 'third')) await page.getByRole('button', { name: 'Switch 1st or 3rd person view' }).click();
  await page.waitForFunction(third => window.shiftFrame.scene.getObjectByName('player_avatar').visible === third, view === 'third');
}

// The camera follows the player in both views: never a cut to a fixed room camera.
async function assertCameraFollows(page, view) {
  await page.waitForTimeout(800);
  const gap = await page.evaluate(() => {
    const { scene, camera } = window.shiftFrame;
    const p = scene.getObjectByName('player_avatar').position;
    return Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
  });
  assert.ok(view === 'first' ? gap < 0.5 : gap > 0.8 && gap < 3.2, `${view}-person camera is ${gap.toFixed(2)} m from the player`);
}

// The routes below are in world axes, so face north (yaw 0) first: drag the view like a player.
async function faceNorth(page) { return faceYaw(page, 0); }

async function faceYaw(page, desired) {
  for (let i = 0; i < 60; i++) { // controls are locked while an opening line plays, so keep trying
    const yaw = await page.evaluate(desired => {
      const y = window.shiftFrame.scene.getObjectByName('player_avatar').rotation.y - Math.PI - desired;
      return Math.atan2(Math.sin(y), Math.cos(y));
    }, desired);
    if (process.env.DEBUG_PLAYTHROUGH && i % 6 === 5) console.log("  yaw residual", yaw.toFixed(4));
    if (Math.abs(yaw) < 0.005) return; // one pixel of drag is 0.0045 rad
    const dx = yaw / 0.0045;
    const x0 = 576 - Math.max(-400, Math.min(400, dx)) / 2, y0 = 430;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    const span = Math.max(-400, Math.min(400, dx));
    // Swing out 30 px and back so even a one-pixel correction is a drag, never a click on a prop.
    await page.mouse.move(x0 + 15, y0, { steps: 2 });
    await page.mouse.move(x0 + 30, y0, { steps: 2 });
    await page.mouse.move(x0 + span, y0, { steps: Math.max(2, Math.ceil(Math.abs(span - 30) / 20)) });
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  if (process.env.DEBUG_SHOT) await page.screenshot({ path: process.env.DEBUG_SHOT });
  throw new Error('Could not turn to yaw ' + desired.toFixed(2));
}

async function walkRoute(page, route) {
  await faceNorth(page);
  const where = () => page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').position.toArray());
  for (const [key, axis, target] of route) {
    const sign = key === 'd' || key === 's' ? 1 : -1;
    const index = { x: 0, z: 2 }[axis];
    const remaining = async () => sign * (target - (await where())[index]);
    // Hold the key for the long stretch, then tap so the player stops at the waypoint (doorways are narrow).
    if (await remaining() > 0.7) {
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(({ sign, axis, target }) =>
          sign * (target - window.shiftFrame.scene.getObjectByName('player_avatar').position[axis]) <= 0.7, { sign, axis, target }, {timeout:60000});
      } catch (error) {
        throw new Error('Walking ' + key + ' to ' + axis + '=' + target + ' stopped at ' + (await where()).join(', '), {cause:error});
      } finally {
        await page.keyboard.up(key);
      }
    }
    for (let tap = 0; (await remaining()) > 0; tap++) {
      if (tap > 40) throw new Error('Walking ' + key + ' to ' + axis + '=' + target + ' stopped at ' + (await where()).join(', '));
      await page.keyboard.down(key);
      await page.waitForTimeout(60);
      await page.keyboard.up(key);
      await page.waitForTimeout(30);
    }
    if (process.env.DEBUG_PLAYTHROUGH) console.log('  walked', key, axis, target, (await where()).map(v => v.toFixed(2)).join(','),
      'yaw', (await page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').rotation.y - Math.PI)).toFixed(3));
  }
}

const opposite = key => ({ w: 's', s: 'w', a: 'd', d: 'a' })[key];

// Walk toward an interactable with WASD until it is comfortably within reach.
async function walkUpTo(page, target, stopAt = 1.7, label) {
  let stuck = 0, last = Infinity, sidestep = 0, closest = Infinity;
  for (let i = 0; i < 160; i++) {
    const step = await page.evaluate(({ target, label }) => {
      const { scene } = window.shiftFrame;
      const avatar = scene.getObjectByName('player_avatar');
      let world = null, best = Infinity;
      scene.traverseVisible(object => {
        if (object.userData.interactType !== target || (label && object.userData.label !== label)) return;
        const w = object.getWorldPosition(avatar.position.clone());
        const d = Math.hypot(w.x - avatar.position.x, w.z - avatar.position.z);
        if (d < best) { best = d; world = w; }
      });
      const dx = world.x - avatar.position.x, dz = world.z - avatar.position.z;
      const yaw = avatar.rotation.y - Math.PI;
      const forward = dx * -Math.sin(yaw) + dz * -Math.cos(yaw);
      const right = dx * Math.cos(yaw) + dz * -Math.sin(yaw);
      return { distance: Math.hypot(dx, dz), forward, right };
    }, { target, label });
    if (step.distance <= stopAt) return step.distance;
    closest = Math.min(closest, step.distance);
    stuck = step.distance > last - 0.02 ? stuck + 1 : 0;
    last = step.distance;
    if (stuck >= 3) { sidestep = (sidestep + 1) % 4; stuck = 0; } else if (stuck === 0 && sidestep === 3) sidestep = 0;
    const byForward = Math.abs(step.forward) >= Math.abs(step.right);
    const primary = byForward ? (step.forward > 0 ? 'w' : 's') : (step.right > 0 ? 'd' : 'a');
    const alternate = byForward ? (step.right > 0 ? 'd' : 'a') : (step.forward > 0 ? 'w' : 's');
    // Blocked: slide sideways around the obstacle (both directions in turn), then retry.
    const key = sidestep === 0 ? primary : sidestep === 1 ? alternate : sidestep === 2 ? opposite(alternate) : primary;
    await page.keyboard.down(key);
    await page.waitForTimeout(sidestep ? 380 : 140);
    await page.keyboard.up(key);
  }
  // Furniture can stop us short; anything inside reach is still fine for a player.
  if (last <= REACH - 0.1) return last;
  throw new Error(`Could not walk up to ${target} (closest ${closest.toFixed(2)} m)`);
}

async function rosterOf(page) {
  return page.evaluate(() => {
    const ids = new Set();
    window.shiftFrame.scene.traverseVisible(object => {
      if (object.userData.interactType === 'character') ids.add(object.userData.characterId);
    });
    return [...ids].sort();
  });
}

async function objective(page) {
  return page.getByTestId('objective-guide').getAttribute('data-objective');
}

const browser = await launch();
try {
  for (const shift of shifts) {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(observeScene);
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: shift.button, exact: true }).click();
    await page.getByTestId('office-canvas-mount').locator('canvas[aria-label="' + shift.office + '"]').waitFor();
    await page.waitForFunction(({ office, models: expected }) => {
      const models = new Set();
      window.shiftFrame?.scene.traverse(object => {
        if (object.userData.assetSource === 'glb') models.add(object.userData.assetId);
      });
      return document.querySelector('canvas[aria-label]')?.getAttribute('aria-label') === office && document.querySelector('[data-testid="office-canvas-mount"]')?.getAttribute('aria-busy') === 'false'
        && [...expected,'player-workstation','telephone','laptop','hdmi-loose','presentation-display','armchair','smartphone','handbook','planning-board'].every(id => models.has(id));
    }, shift);
    assert.equal(await page.getByText('Some office models could not load.').count(), 0);
    await page.waitForTimeout(1500);
    await resetTrack(page);

    // Role roster: fake procedural characters only, and never a second Sales Alex in Sales mode.
    const cast = await rosterOf(page);
    for (const id of shift.cast.must) assert.ok(cast.includes(id), `${shift.role}: ${id} missing from ${cast}`);
    for (const id of shift.cast.never) assert.ok(!cast.includes(id), `${shift.role}: ${id} must not appear`);

    // One objective at a time, starting with the handbook.
    assert.equal(await objective(page), 'read_handbook');
    await setView(page, 'first');
    const refused = await clickFarPropIsRefused(page);
    if (refused) console.log(`  far ${refused.type} at ${refused.distance.toFixed(1)} m was refused`);

    await clickProp(page, 'handbook');
    await page.getByRole('button', { name: 'Close handbook' }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="objective-guide"]')?.dataset.objective === 'unlock_laptop');

    await clickProp(page, 'mobile_phone');
    await page.getByRole('button', { name: 'Notes', exact: true }).first().click();
    await page.getByLabel('Notes', { exact: true }).fill('Check the delivery date');
    await page.getByRole('button', {name: 'Put phone away'}).click();
    await page.getByRole('button', {name: 'Toggle notes'}).click();
    assert.equal(await page.getByLabel('Your notes').inputValue(), 'Check the delivery date');
    await page.getByLabel('Your notes').fill('');
    await page.getByRole('button', {name: 'Close notes'}).click();

    await clickProp(page, 'phone');
    await page.getByLabel('Enter phone number to dial').fill('555-0100');
    await page.getByRole('button', { name: 'Put down desk phone' }).click();

    await clickProp(page, 'pc_desk', 'Work laptop');
    await page.getByLabel('Windows password').fill('careersim2026');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('button', { name: 'Carry laptop', exact: true }).click();
    await page.waitForSelector('[data-laptop="carrying"]');
    assert.equal(await objective(page), 'take_hdmi');
    await assertLaptopInHands(page, shift.role + ' at the desk');

    // Walk (third person) into the glass meeting room. The camera keeps following the player.
    await setView(page, 'third');
    await walkRoute(page, shift.route);
    await page.keyboard.down('w');
    try { await page.getByText('Pick up the HDMI cable on the table.').waitFor(); }
    finally { await page.keyboard.up('w'); }
    await page.waitForTimeout(400);
    await assertCameraFollows(page, 'third');

    await assertLaptopInHands(page, shift.role + ' after walking to the meeting room');
    await walkUpTo(page, 'meeting_hdmi', 1.95);
    await clickProp(page, 'meeting_hdmi');
    await page.getByText('Now click the table to set your laptop down').waitFor();
    assert.equal(await objective(page), 'place_laptop');
    // The loose end is in the player's hand, and the cable runs back to the hub.
    await page.waitForFunction(() => window.shiftFrame.scene.getObjectByName('held_hdmi_plug').visible);
    await page.waitForTimeout(300);
    const plug = await page.evaluate(() => {
      const { scene } = window.shiftFrame;
      const held = scene.getObjectByName('held_hdmi_plug');
      const a = scene.getObjectByName('player_avatar').position;
      return { visible: held.visible, d: Math.hypot(held.position.x - a.x, held.position.z - a.z), y: held.position.y };
    });
    assert.ok(plug.visible && plug.d < 0.6 && plug.y > 0.6, `HDMI end follows the hand (${plug.d.toFixed(2)} m, y ${plug.y.toFixed(2)})`);
    // Step 1: set the laptop down. It is on the table but nothing is connected yet.
    await clickProp(page, 'meeting_table');
    await page.waitForSelector('[data-laptop-placed="true"]');
    assert.equal(await page.locator('[data-state="office"]').getAttribute('data-laptop'), 'carrying');
    assert.equal(await objective(page), 'plug_hdmi');
    // Step 2: plug the cable into the laptop. Only then does the display switch over.
    await page.waitForFunction(() => { let found = false;
      window.shiftFrame.scene.traverseVisible(o => { if (o.userData.interactType === 'meeting_laptop') found = true; }); return found; });
    await clickProp(page, 'meeting_laptop');
    await page.waitForSelector('[data-laptop="meeting_table"]');
    assert.equal(await objective(page), 'pitch');
    // One end of the cable stays in the hub; the loose connector is no longer lying on the table.
    await page.waitForFunction(() => {
      let looseVisible = false;
      window.shiftFrame.scene.traverseVisible(o => { if (o.userData.interactType === 'meeting_hdmi') looseVisible = true; });
      return !looseVisible;
    }, null, { timeout: 3000 });
    await assertNoTeleport(page, shift.role + ' walk to meeting');

    await page.getByRole('button', { name: 'Next slide' }).click();
    await page.getByRole('button', { name: 'End Day' }).click();
    const reportPromise = page.waitForResponse(response => response.url().endsWith('/api/evaluate'), { timeout: 120000 });
    await page.getByRole('button', { name: 'Finalize Score', exact: true }).click();
    const evaluation = await (await reportPromise).json();
    assert.equal(evaluation.overallScore, 0, JSON.stringify(evaluation).slice(0, 300));
    for (const name of ['Play again', 'Back to role selection']) await page.getByRole('button', { name, exact: true }).waitFor();
    await page.getByRole('button', { name: /^Try another role/ }).click();
    await page.waitForFunction(role => {
      const office = document.querySelector('[data-state="office"]');
      return office && office.dataset.role !== role && office.dataset.laptop === 'desk';
    }, shift.role);
    const next = shifts.find(other => other.role !== shift.role);
    await page.waitForFunction(office => document.querySelector('canvas[aria-label]')?.getAttribute('aria-label') === office
      && document.querySelector('[data-testid="office-canvas-mount"]')?.getAttribute('aria-busy') === 'false', next.office);
    await page.waitForTimeout(1500);
    const nextCast = await rosterOf(page);
    for (const id of next.cast.never) assert.ok(!nextCast.includes(id), `${next.role}: ${id} must not appear after switching`);
    // End the second shift in the new wing, walking in first person.
    await resetTrack(page);
    await setView(page, 'first');
    await walkRoute(page, next.lounge);
    await assertCameraFollows(page, 'first');
    await assertNoTeleport(page, next.role + ' first-person walk');
    // Take the actual player utterance from the lounge through the real Express endpoint.
    const greeting = 'Can someone in this room hear me?';
    const heard = page.waitForResponse(r => r.url().endsWith('/api/npc/respond') && r.request().postDataJSON()?.userMessage === greeting);
    await page.getByLabel('Say or type something', { exact: true }).fill(greeting);
    await page.getByRole('button', { name:'Send message', exact:true }).click();
    const response = await heard;
    const { space } = response.request().postDataJSON();
    assert.ok(Number.isFinite(space.userPos.x) && space.npcs.length && space.wallOccluders.length, 'scene sent its geometry');
    assert.equal(response.status(), 200);
    const expected = selectConversationTarget(space);
    const reply = await response.json();
    assert.equal(reply.routing, expected ? 'selected' : 'walk_closer');
    assert.equal(reply.targetId, expected?.id);
    if (!expected) await page.getByText(reply.spokenResponse, {exact:true}).first().waitFor();
    console.log('  ' + next.role + ' lounge speech: ' + reply.routing + (expected ? ' ' + expected.id : ''));
    assert.deepEqual(errors, []);
    console.log(shift.office + ' passed');
    await page.close();
  }
} finally {
  await browser.close();
}
