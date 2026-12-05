// End-to-end smoke test in a real (headless) browser.
//   1. npm run dev        (in another terminal)
//   2. npm run test:browser  [-- --url=http://127.0.0.1:5180/]
// Checks loading, assets, movement, collision, E / click interaction, Tab
// cycling, reset, input lock and runtime hotspots. Exits non-zero on failure.
import { launch } from './browser.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const URL = arg.url || 'http://127.0.0.1:5180/?quality=low';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) errors.push(m.text()); });

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name, e.message]); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const evalJs = (fn, a) => page.evaluate(fn, a);
const waitFor = (fn, a, timeout = 30000) => page.waitForFunction(fn, a, { timeout, polling: 100 });
// Hold a key until predicate(position) is true or timeout — independent of frame rate.
async function holdUntil(code, predicate, timeout = 15000) {
  await page.keyboard.down(code);
  try { await page.waitForFunction(predicate, null, { timeout, polling: 100 }); return true; }
  catch { return false; }
  finally { await page.keyboard.up(code); }
}
const pos = () => evalJs(() => window.office.getPlayerPosition());

await page.goto(URL);
await page.waitForFunction(() => window.office, null, { timeout: 60000 });
await page.evaluate(() => {
  window.__events = [];
  for (const t of ['interact', 'enter', 'leave', 'focus', 'reset', 'camera']) window.office.on(t, d => window.__events.push({ t, id: d?.id, source: d?.source }));
});
await check('environment becomes ready', async () => { await page.evaluate(() => window.office.ready); });
await page.evaluate(() => { document.querySelector('.cs-help').hidden = true; window.office.renderer.domElement.focus(); });

await check('Hi3D GLB models load (workstation, chair, desk row)', async () => {
  const r = await evalJs(() => window.office.getAssetReport());
  for (const id of ['workstation', 'officeChair', 'workstationRow']) assert(r[id]?.source === 'glb', `${id} → ${JSON.stringify(r[id])}`);
});

await check('all 10 required interaction types exist with id, position, radius', async () => {
  const list = await evalJs(() => window.office.listInteractions());
  const types = new Set(list.map(i => i.type));
  for (const t of ['reception', 'workstation', 'computer', 'telephone', 'meeting-table', 'planning-board', 'presentation-screen', 'manager', 'npc', 'document']) assert(types.has(t), 'missing type ' + t);
  for (const i of list) assert(i.id && i.position.length === 3 && i.radius > 0, 'bad hotspot ' + JSON.stringify(i));
  assert(new Set(list.map(i => i.id)).size === list.length, 'duplicate ids');
});

await check('player spawns at entrance', async () => {
  const [x, , z] = await evalJs(() => window.office.getPlayerPosition());
  assert(Math.abs(x - 10.5) < 0.5 && Math.abs(z - 8.7) < 0.5, `at ${x},${z}`);
});

await check('W key moves the player', async () => {
  const ok = await holdUntil('KeyW', () => window.office.getPlayerPosition()[2] < 7.7);
  assert(ok, 'did not move forward: ' + JSON.stringify(await pos()));
});

await check('collision: cannot walk through the north wall', async () => {
  await evalJs(() => window.office.teleport([4.2, -8.0], 180));
  const passed = await holdUntil('KeyW', () => window.office.getPlayerPosition()[2] < -9.95, 6000);
  const [, , z] = await pos();
  assert(!passed && z < -9.3, 'expected to stop at the wall, z=' + z);
  assert(z > -9.95, 'player went through wall: z=' + z);
});

await check('collision: cannot walk through a workstation desk', async () => {
  await evalJs(() => window.office.teleport([-2.25, 0.9], 180)); // in front of workstation 2, facing it
  const passed = await holdUntil('KeyW', () => window.office.getPlayerPosition()[2] < 0.0, 6000);
  const [, , z] = await pos();
  assert(!passed && z < 0.6, 'expected to stop at the desk edge, z=' + z);
});

await check('collision: glass partition blocks, door gap lets you through', async () => {
  await evalJs(() => window.office.teleport([-9, -2.6], 180));
  const through = await holdUntil('KeyW', () => window.office.getPlayerPosition()[2] < -3.6, 6000);
  assert(!through, 'walked through glass: ' + JSON.stringify(await pos()));
  await evalJs(() => window.office.teleport([-6.1, -2.4], 180)); // facing the meeting room door
  const entered = await holdUntil('KeyW', () => window.office.getPlayerPosition()[2] < -4.0);
  assert(entered, 'could not pass through door: ' + JSON.stringify(await pos()));
});

await check('proximity focus + E key fires interact for the focused hotspot', async () => {
  await evalJs(() => { window.__events.length = 0; window.office.teleport('reception'); });
  await waitFor(() => window.__events.some(e => e.t === 'focus' && e.id));
  await page.keyboard.press('KeyE');
  await waitFor(() => window.__events.some(e => e.t === 'interact' && e.source === 'keyboard'));
  const ev = await evalJs(() => window.__events.find(e => e.t === 'interact'));
  assert(['reception', 'npc-receptionist', 'telephone-reception'].includes(ev.id), 'unexpected ' + ev.id);
});

await check('Tab cycles between hotspots in reach', async () => {
  await evalJs(() => { window.office.teleport('desk'); window.office.renderer.domElement.focus(); });
  await waitFor(() => /Tab/.test(document.querySelector('.cs-prompt').textContent));
  const first = await evalJs(() => document.querySelector('.cs-prompt').textContent);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  const second = await evalJs(() => document.querySelector('.cs-prompt').textContent);
  assert(first !== second, `prompt unchanged: "${first}"`);
});

await check('per-id onInteract callback + click on a hotspot (walks there, then interacts)', async () => {
  await evalJs(() => {
    window.__managerHits = 0;
    window.office.onInteract('manager', () => window.__managerHits++);
    window.office.teleport('managerOffice');
    window.office.setCameraMode('overview');
  });
  await page.waitForTimeout(2500);
  const pt = await evalJs(() => {
    const o = window.office; const npc = o.getNpc('manager');
    const v = npc.position.clone(); v.y = 1.0; v.project(o.camera);
    const r = o.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  });
  await page.mouse.click(pt.x, pt.y);
  await waitFor(() => window.__managerHits > 0, null, 60000);
  await evalJs(() => window.office.setCameraMode('follow'));
});

await check('walkTo(id, {interact:true}) API reaches the planning board', async () => {
  await evalJs(() => { window.__events.length = 0; window.office.teleport('planning'); window.office.walkTo('planning-board', { interact: true }); });
  await waitFor(() => window.__events.some(e => e.t === 'interact' && e.id === 'planning-board'), null, 60000);
});

await check('setInputEnabled(false) blocks movement and E', async () => {
  await evalJs(() => { window.__events.length = 0; window.office.teleport('reception'); window.office.setInputEnabled(false); });
  const before = await evalJs(() => window.office.getPlayerPosition());
  await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  const after = await evalJs(() => window.office.getPlayerPosition());
  const fired = await evalJs(() => window.__events.some(e => e.t === 'interact'));
  await evalJs(() => window.office.setInputEnabled(true));
  assert(Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.01 && !fired, 'input not locked');
});

await check('R resets position to the spawn point', async () => {
  await evalJs(() => window.office.teleport([0, 6]));
  await page.keyboard.press('KeyR');
  const [x, , z] = await evalJs(() => window.office.getPlayerPosition());
  assert(Math.abs(x - 10.5) < 0.5 && Math.abs(z - 8.7) < 0.5, `at ${x},${z}`);
});

await check('runtime addInteraction + triggerInteraction', async () => {
  const ok = await evalJs(() => new Promise(res => {
    window.office.addInteraction({ id: 'test-hotspot', type: 'document', label: 'Test', position: [0, 1, 6], radius: 1.5, onInteract: () => res(true) });
    window.office.triggerInteraction('test-hotspot');
    setTimeout(() => res(false), 1000);
  }));
  assert(ok, 'callback not called');
  await evalJs(() => window.office.removeInteraction('test-hotspot'));
});

await check('missing model falls back to placeholder (no crash)', async () => {
  const report = await evalJs(() => window.office.getAssetReport());
  assert(report.receptionDesk?.source === 'placeholder', JSON.stringify(report.receptionDesk));
});

await check('frame stats are within the laptop budget', async () => {
  await evalJs(() => window.office.setCameraMode('overview'));
  await page.waitForTimeout(1500);
  const s = await evalJs(() => window.office.getStats());
  console.log('   stats (overview):', JSON.stringify(s));
  assert(s.triangles < 900000, 'too many triangles: ' + s.triangles);
  assert(s.drawCalls < 900, 'too many draw calls: ' + s.drawCalls);
});

await check('no uncaught page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });

await browser.close();
for (const [s, n, m] of results) console.log(`${s === 'PASS' ? '✔' : '✘'} ${n}${m ? '\n    ' + m : ''}`);
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
