// Run against the integrated Express app (dev or production) with the background project's browser tooling.
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const baseUrl = process.env.SHIFT_URL || 'http://127.0.0.1:3000';
const shifts = [
  { role: 'sales', button: 'Become a Sales', office: 'BeliFlow Sales office', models: ['sales-shell','reception','product_samples','deal_bell'],
    desk: [-5.57, 1.8], meetingCamera: [-5.43, -8.01], lounge: [['a','x',-9.55],['s','z',11.02]], route: [['a', 'x', -7.38], ['w', 'z', -2.73], ['d', 'x', -6.35]] },
  { role: 'analyst', button: 'Become a Product Analyst', office: 'BeliFlow Product Manager studio', models: ['studio-shell','monitor','hi3d-modern-office-building-3d-miniature-model-allparts-20261205-184735'],
    desk: [-0.67, 2.5], meetingCamera: [-3.82, -0.56], lounge: [['s','z',5.77],['d','x',9.26],['w','z',1.1],['d','x',10.8]], route: [['a', 'x', -3.1]] },
];

// Observe the rendered scene to locate the real meshes. All actions below use mouse and keyboard input.
function observeScene() {
  const observer = new EventTarget();
  window.__THREE_DEVTOOLS__ = observer;
  observer.addEventListener('observe', event => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      const result = render.call(this, scene, camera);
      if (scene.getObjectByName('player_avatar')) window.shiftFrame = { scene, camera };
      return result;
    };
  });
}

async function clickProp(page, target, label) {
  const position = await page.waitForFunction(({ target, label }) => {
    const { scene, camera } = window.shiftFrame;
    let point;
    scene.traverseVisible(object => {
      if (point || object.userData.interactType !== target || (label && object.userData.label !== label)) return;
      const projected = object.getWorldPosition(camera.position.clone()).project(camera);
      const x = (projected.x + 1) * innerWidth / 2;
      const y = (1 - projected.y) * innerHeight / 2;
      if (projected.z > 0 && projected.z < 1 && document.elementFromPoint(x, y)?.tagName === 'CANVAS') point = { x, y };
    });
    return point;
  }, { target, label });
  const { x, y } = await position.jsonValue();
  await page.mouse.click(x, y);
}

function waitForCamera(page, [x, z]) {
  return page.waitForFunction(({ x, z }) => {
    const pos = window.shiftFrame.camera.position;
    return Math.hypot(pos.x - x, pos.z - z) < 0.05;
  }, { x, z });
}

async function walkRoute(page, route) {
  if (!await page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').visible)) {
    await page.getByRole('button', { name: 'Switch 1st or 3rd person view' }).click();
  }
  await page.waitForFunction(() => window.shiftFrame.scene.getObjectByName('player_avatar').visible);
  for (const [key, axis, target] of route) {
    const sign = key === 'd' || key === 's' ? 1 : -1;
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(({ sign, axis, target }) =>
        sign * window.shiftFrame.scene.getObjectByName('player_avatar').position[axis] >= sign * target, { sign, axis, target }, {timeout:60000});
    } catch (error) {
      const position = await page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').position.toArray());
      throw new Error('Walking ' + key + ' to ' + axis + '=' + target + ' stopped at ' + position.join(', '), {cause:error});
    } finally {
      await page.keyboard.up(key);
    }
  }
}

async function walkToDoor(page, route) {
  await walkRoute(page, route);
  await page.keyboard.down('w');
  try { await page.getByRole('button', { name: 'Back to Desk' }).waitFor(); }
  finally { await page.keyboard.up('w'); }
}

const browser = await launch();
try {
  for (const shift of shifts) {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(observeScene);
    // The zero-activity evaluation uses the real server. NPC audio does not need a paid provider in this test.
    await page.route('**/api/npc/respond', route => route.fulfill({
      json: { spokenResponse: 'Welcome to the office.', action: 'stay', emotion: 'neutral' },
    }));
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
    await waitForCamera(page, shift.desk);
    await clickProp(page, 'mobile_phone');
    await page.getByRole('button', { name: 'Android Notes', exact: true }).click();
    await page.getByLabel('Android synced notes').fill('Check the delivery date');
    await page.getByRole('button', {name: 'Put phone away'}).click();
    await page.getByRole('button', {name: 'Toggle notes'}).click();
    assert.equal(await page.getByLabel('Your notes').inputValue(), 'Check the delivery date');
    await page.getByLabel('Your notes').fill('');
    await page.getByRole('button', {name: 'Close notes'}).click();
    await waitForCamera(page, shift.desk);
    await clickProp(page, 'handbook');
    await page.getByRole('button', { name: 'Dismiss handbook' }).click();
    await clickProp(page, 'phone');
    await page.getByLabel('Enter phone number to dial').fill('555-0100');
    await page.getByRole('button', { name: 'Put down desk phone' }).click();
    await waitForCamera(page, shift.desk);
    await clickProp(page, 'pc_desk', 'Work Laptop (Open / Carry)');
    await page.getByLabel('Windows password').fill('careersim2026');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('button', { name: 'Carry Laptop', exact: true }).click();
    await page.waitForSelector('[data-laptop="carrying"]');
    await walkToDoor(page, shift.route);
    await waitForCamera(page, shift.meetingCamera);
    await clickProp(page, 'meeting_hdmi');
    await page.waitForSelector('[data-laptop="meeting_table"]');
    await page.getByRole('button', { name: 'Next slide' }).click();
    await page.getByRole('button', { name: 'End Day' }).click();
    const reportPromise = page.waitForResponse(response => response.url().endsWith('/api/evaluate'));
    await page.getByRole('button', { name: 'Finalize Score', exact: true }).click();
    assert.equal((await (await reportPromise).json()).overallScore, 0);
    await page.getByRole('button', { name: /Try (Sales Executive|Product Analyst)/i }).click();
    await page.waitForFunction(role => {
      const office = document.querySelector('[data-state="office"]');
      return office && office.dataset.role !== role && office.dataset.laptop === 'desk';
    }, shift.role);
    const next = shifts.find(other => other.role !== shift.role);
    await page.waitForFunction(office => document.querySelector('canvas[aria-label]')?.getAttribute('aria-label') === office
      && document.querySelector('[data-testid="office-canvas-mount"]')?.getAttribute('aria-busy') === 'false', next.office);
    // End the second shift in the new wing, past the old exterior wall.
    await waitForCamera(page,next.desk);
    await walkRoute(page,next.lounge);
    assert.deepEqual(errors, []);
    console.log(shift.office + ' passed');
    await page.close();
  }
} finally {
  await browser.close();
}
