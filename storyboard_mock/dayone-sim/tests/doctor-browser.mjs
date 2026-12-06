import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { PerspectiveCamera, Vector3 } from 'three';
import { launch, mockVoiceOutage } from '../../../background/tools/browser.mjs';
import { SITE, SCRUB_AREA, GUIDE_SAMPLES, ANESTHESIA_POINTS, SUTURE_POINTS } from '../src/doctor/patient/site.ts';

const base = process.env.SHIFT_URL || 'http://127.0.0.1:3000';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
page.setDefaultTimeout(45000);
await mockVoiceOutage(page);
const errors = [], missing = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', message => {
  if (message.type() === 'error' && !message.location().url.includes('/api/speech/')) errors.push(message.text());
});
page.on('response', r => { if (r.status() >= 400 && /\.(glb|vrm|vrma|png|jpg|js|css)(\?|$)/.test(r.url())) missing.push(r.status() + ' ' + r.url()); });
const button = name => page.getByRole('button', { name, exact: true });
const shot = async name => page.screenshot({ path: 'test-results/doctor-' + name + '.png' });
const step = id => page.locator('[data-testid="procedure-step"][data-step="' + id + '"]').waitFor();
async function interact(id) {
  await page.evaluate(id => {
    const env = window.hospitalEnv;
    const item = env.getInteraction(id);
    env.teleport([item.position[0], item.position[2] + .6]);
  }, id);
  await page.waitForFunction(id => {
    const label = window.hospitalEnv.getInteraction(id).prompt;
    return document.querySelector('.cs-prompt.cs-show')?.textContent.includes(label);
  }, id);
  await page.locator('.hospital-stage canvas').focus();
  await page.keyboard.press('e');
}
// Project authored site points into the real operating-room camera; all progress uses pointer input.
let surgeryRect;
async function screenPoint(p, lift = 0) {
  const rect = surgeryRect ??= await page.locator('.surgery-stage canvas').boundingBox();
  const camera = new PerspectiveCamera(45, rect.width / rect.height, .02, 50);
  camera.position.set(.1, 1.72, .72);
  camera.lookAt(0, 1.08, -.08); camera.updateMatrixWorld();
  const v = new Vector3(p.x, SITE.center.y + lift, -p.y).project(camera);
  return { x: rect.x + (v.x + 1) * rect.width / 2, y: rect.y + (1 - v.y) * rect.height / 2 };
}
async function clickPoint(p, lift = 0) { const q = await screenPoint(p, lift); await page.mouse.click(q.x, q.y); }
async function trace(points, delay = 10) {
  const first = await screenPoint(points[0]); await page.mouse.move(first.x, first.y); await page.mouse.down();
  for (const p of points) { const q = await screenPoint(p); await page.mouse.move(q.x, q.y); if (delay) await page.waitForTimeout(delay); }
  await page.mouse.up();
}
try {
  await mkdir('test-results', { recursive: true });
  const health = await page.request.get(base + '/api/health'); assert.equal(health.status(), 200);
  await page.goto(base + '/?debug=1');
  await button('Become a Doctor').click();
  await page.waitForFunction(() => window.hospitalPeople?.size >= 7);
  await page.getByText('Preparing the hospital and your care team?').waitFor({ state: 'hidden' });
  await shot('hospital'); console.log('Hospital assets and characters loaded.');
  const before = await page.evaluate(() => window.hospitalEnv.getPlayerPosition());
  await page.keyboard.down('w'); await page.waitForTimeout(500); await page.keyboard.up('w');
  const after = await page.evaluate(() => window.hospitalEnv.getPlayerPosition());
  assert.ok(Math.hypot(before[0]-after[0], before[2]-after[2]) > .1, 'hospital walking works');
  await interact('operating-table');
  await page.getByRole('dialog', { name: 'Your first objective' }).waitFor(); await button('Continue').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await interact('nurse-aina'); await page.getByRole('dialog', { name: 'Nurse Aina' }).waitFor(); await button('Continue').click();
  await interact('operating-table'); await page.getByRole('dialog', { name: 'Dr. Farah' }).waitFor(); await button('Continue').click();
  await interact('scrub-sink'); await page.getByText(/Scrubbing in/).waitFor();
  await page.getByText(/Scrubbed in/).waitFor();
  await page.getByText(/Scrubbed in/).waitFor({ state: 'hidden' });
  await interact('operating-table');
  await page.getByRole('dialog', { name: 'Case briefing' }).waitFor(); await shot('briefing');
  await page.getByRole('button', { name: /Begin surgery/ }).click(); await step('scrub'); console.log('Hospital check-in, scrub and briefing passed.');
  await page.waitForTimeout(1500); await shot('surgery');
  await page.setViewportSize({ width: 390, height: 844 }); await shot('mobile-surgery');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const tray = await page.locator('.toolbar').boundingBox(); assert.ok(tray.x >= 0 && tray.x + tray.width <= 391);
  await page.setViewportSize({ width: 1366, height: 900 });
  await button('Pause and settings').click();
  const clock = await page.locator('.clock').textContent(); await page.waitForTimeout(1200);
  assert.equal(await page.locator('.clock').textContent(), clock); await button('Resume').click();
  await button('Iodine sponge').click();
  const cells = [];
  for (let y = SCRUB_AREA.minY + .005; y <= SCRUB_AREA.maxY; y += .03) {
    const row = []; for (let x = SCRUB_AREA.minX + .005; x <= SCRUB_AREA.maxX; x += .03) row.push({x,y});
    if (Math.round((y - SCRUB_AREA.minY) / .03) % 2) row.reverse(); cells.push(...row);
  }
  await trace(cells); await step('mark'); console.log('Disinfection pointer interaction passed.');
  await button('Skin marker').click(); await trace(GUIDE_SAMPLES); await step('anesthesia'); console.log('Marking passed.');
  await button('Syringe').click(); for (const p of ANESTHESIA_POINTS) await clickPoint(p); await step('incision'); console.log('Anesthesia passed.');
  await button('Scalpel').click(); await trace(GUIDE_SAMPLES, 65); await step('remove'); console.log('Incision passed.');
  await button('Forceps').click(); await clickPoint({x:0,y:0}, .01); await step('suture'); console.log('Cyst removal passed.');
  await button('Needle holder').click(); for (const p of SUTURE_POINTS) await clickPoint(p); await step('bandage'); console.log('Suturing passed.');
  await button('Gauze').click(); await clickPoint({x:0,y:0});
  await page.getByRole('dialog', { name: 'Doctor shift debrief' }).waitFor(); await shot('results');
  await button('Back to hospital').click(); await page.locator('[data-state="hospital"]').waitFor();
  await button('Pause and settings').click(); await button('Return to role selection').click(); await button('Confirm role selection').click();
  for (const [label, role] of [['Become a Sales','sales'],['Become a Product Analyst','analyst']]) {
    await button(label).click(); await page.locator('[data-state="office"][data-role="' + role + '"]').waitFor();
    await button('Pause and settings').click(); await button('Return to role selection').click();
    if (await button('Confirm role selection').count()) await button('Confirm role selection').click();
  }
  await page.setViewportSize({ width: 390, height: 844 }); await shot('mobile-entry');
  await button('Become a Doctor').click(); await page.waitForFunction(() => window.hospitalPeople?.size >= 7);
  await shot('mobile-hospital');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []); assert.deepEqual(missing, []);
  console.log('PASS Doctor selection, live WebGL hospital, walking, check-in gates, scrub, seven pointer-driven surgery steps, frozen pause, debrief, role switching, mobile layout, API health, and no missing assets/page errors.');
} catch (error) {
  await shot('failure'); console.error({ errors, missing }); throw error;
} finally { await browser.close(); }
