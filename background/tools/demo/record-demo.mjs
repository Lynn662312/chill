// Records the CareerSim demo video: a real playthrough of the integrated game (mouse and keyboard only,
// real simulation API and AI characters), paced to the narration clips, with subtitles and a visible cursor.
// Run from storyboard_mock/dayone-sim:
//   node --import tsx ../../background/tools/demo/record-demo.mjs <outDir> <voiceDir> [baseUrl]
// Writes <outDir>/frames/*.jpg, frames.json (wall-clock timestamps) and cues.json (narration start times).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createInitialLeads } from '../../../storyboard_mock/dayone-sim/src/logic/simulationRules.ts';

const [outDir, voiceDir, baseUrl = 'http://127.0.0.1:3123'] = process.argv.slice(2);
const narration = JSON.parse(fs.readFileSync(new URL('./narration.json', import.meta.url), 'utf8'));
const durations = JSON.parse(fs.readFileSync(path.join(voiceDir, 'durations.json'), 'utf8'));
const byId = Object.fromEntries(narration.map(n => [n.id, { ...n, dur: durations[n.id] }]));
const W = 1280, H = 720, REACH = 2.2;
fs.rmSync(path.join(outDir, 'frames'), { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
fs.mkdirSync(path.join(outDir, 'shots'), { recursive: true });

const chrome = path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe');
const browser = await chromium.launch({ headless: true, executablePath: fs.existsSync(chrome) ? chrome : undefined,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(45000);
page.on('pageerror', e => console.log('  pageerror', e.message));

// Cloud speech is off for the recording; the browser voice is replaced by a reading-time timer so captions stay up.
await page.route('**/api/speech/*', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"browser speech"}' }));
await page.addInitScript(() => {
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No microphone in the recording', 'NotAllowedError'); };
  window.speechSynthesis.speak = utterance => {
    const ms = Math.max(1600, Math.min(7500, utterance.text.length * 42));
    utterance.onstart?.(); setTimeout(() => utterance.onend?.(), ms);
  };
  window.speechSynthesis.cancel = () => {};
});

// Scene observer (same approach as tools/dayone-playthrough.mjs): find meshes and count rendered frames.
await page.addInitScript(() => {
  const observer = new EventTarget();
  window.__THREE_DEVTOOLS__ = observer;
  window.avatarTrack = { last: null, frames: 0, steadyYawFrames: 0, lastYaw: 0 };
  observer.addEventListener('observe', event => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      const result = render.call(this, scene, camera);
      const avatar = scene.getObjectByName('player_avatar');
      if (avatar) {
        window.shiftFrame = { scene, camera };
        const t = window.avatarTrack, yaw = avatar.rotation.y;
        t.steadyYawFrames = Math.abs(yaw - t.lastYaw) < 0.0001 ? t.steadyYawFrames + 1 : 0;
        t.lastYaw = yaw; t.frames++;
      }
      return result;
    };
  });
});

// Overlay: subtitles, a title card and a visible cursor. None of it takes pointer events.
await page.addInitScript(() => {
  const css = `
  #demo-sub{position:fixed;top:14px;left:50%;transform:translateX(-50%);width:min(660px,52vw);z-index:2147483646;pointer-events:none;
    font:500 15px/1.4 Inter,system-ui,sans-serif;color:#fff;text-align:center;transition:opacity .35s}
  #demo-sub .chip{display:inline-block;margin-bottom:6px;padding:3px 10px;border-radius:999px;background:#d97706;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
  #demo-sub .line{background:rgba(12,10,9,.78);padding:8px 14px;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.25)}
  #demo-card{position:fixed;inset:0;z-index:2147483645;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;
    background:radial-gradient(circle at 50% 40%,#292524 0%,#0c0a09 75%);color:#fff;font-family:Inter,system-ui,sans-serif;transition:opacity .8s;text-align:center}
  #demo-card h1{font-size:64px;margin:0;font-weight:800;letter-spacing:-.02em}
  #demo-card h1 span{color:#f59e0b}
  #demo-card p{margin:10px 0 0;font-size:22px;color:#e7e5e4}
  #demo-card small{margin-top:34px;font-size:14px;color:#a8a29e;letter-spacing:.06em;text-transform:uppercase}
  #demo-cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transition:opacity .2s}
  #demo-cursor .ring{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:3px solid #f59e0b;opacity:0;transform:scale(.4)}
  #demo-cursor.click .ring{animation:demoRing .45s ease-out}
  @keyframes demoRing{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(1.5)}}`;
  const ready = () => {
    const style = document.createElement('style'); style.textContent = css; document.head.append(style);
    const sub = Object.assign(document.createElement('div'), { id: 'demo-sub' }); sub.style.opacity = '0';
    const cursor = Object.assign(document.createElement('div'), { id: 'demo-cursor' });
    cursor.innerHTML = '<div class="ring"></div><svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.append(sub, cursor);
    addEventListener('mousemove', e => { cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    addEventListener('mousedown', () => { cursor.classList.remove('click'); void cursor.offsetWidth; cursor.classList.add('click'); }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
  let timers = [];
  window.demoSubtitle = (chip, chunks) => {
    const sub = document.getElementById('demo-sub');
    timers.forEach(clearTimeout); timers = [];
    if (!chunks.length) { sub.style.opacity = '0'; return; }
    const show = text => { sub.innerHTML = (chip ? `<div class="chip">${chip}</div>` : '') + `<div class="line">${text}</div>`; sub.style.opacity = '1'; };
    let at = 0;
    for (const c of chunks) { timers.push(setTimeout(() => show(c.text), at * 1000)); at += c.dur; }
    timers.push(setTimeout(() => { sub.style.opacity = '0'; }, (at + 0.6) * 1000));
  };
  window.demoCard = (html) => {
    let card = document.getElementById('demo-card');
    if (!card) { card = Object.assign(document.createElement('div'), { id: 'demo-card' }); document.body.append(card); }
    if (html) { card.innerHTML = html; card.style.opacity = '1'; } else card.style.opacity = '0';
  };
  window.demoCursor = visible => { document.getElementById('demo-cursor').style.opacity = visible ? '1' : '0'; };
});

// Split narration into sentence-sized subtitle chunks timed by length.
function chunksOf(text, dur) {
  const parts = text.match(/[^.:!?]+[.:!?]+/g)?.map(s => s.trim()) ?? [text];
  const merged = [];
  for (const p of parts) (merged.length && merged.at(-1).length + p.length < 70) ? merged[merged.length - 1] += ' ' + p : merged.push(p);
  const total = merged.reduce((a, s) => a + s.length, 0);
  return merged.map(s => ({ text: s, dur: dur * s.length / total }));
}

// --- screencast capture ---
const frames = [];
const cdp = await context.newCDPSession(page);
let frameNo = 0;
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = `f${String(frameNo++).padStart(6, '0')}.jpg`;
  fs.writeFileSync(path.join(outDir, 'frames', file), Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const cues = [];
const now = () => Date.now() / 1000;
const pause = s => page.waitForTimeout(s * 1000);

async function scene(id, actions = async () => {}, pad = 0.5) {
  const n = byId[id];
  const start = now();
  const chunks = chunksOf(n.text, n.dur);
  cues.push({ id, start, dur: n.dur, step: n.step, chunks });
  await page.evaluate(([chip, chunks]) => window.demoSubtitle(chip, chunks), [n.id === 'intro' || n.id === 'outro' ? '' : n.step, chunks]);
  console.log(`[${(start - cues[0].start).toFixed(1)}s] ${id}`);
  await actions();
  const left = start + n.dur + pad - now();
  if (left > 0) await pause(left);
  await page.screenshot({ path: path.join(outDir, 'shots', id + '.png') }).catch(() => {});
}

// --- game helpers (adapted from tools/dayone-playthrough.mjs) ---
const button = name => page.getByRole('button', { name, exact: true });
async function typeInto(locator, text, delay = 22) { await locator.click(); await locator.pressSequentially(text, { delay }); }
async function glide(x, y, steps = 14) { await page.mouse.move(x, y, { steps }); }
async function clickLocator(locator) {
  const box = await locator.boundingBox();
  if (box) await glide(box.x + box.width / 2, box.y + box.height / 2);
  await locator.click();
}

function findProp(target, label, timeout = 30000) {
  return page.waitForFunction(({ target, label }) => {
    const { scene, camera } = window.shiftFrame;
    const avatar = scene.getObjectByName('player_avatar').position;
    let hit;
    scene.traverseVisible(object => {
      if (hit || object.userData.interactType !== target || (label && object.userData.label !== label)) return;
      const world = object.getWorldPosition(camera.position.clone());
      const p = world.clone().project(camera);
      const x = (p.x + 1) * innerWidth / 2, y = (1 - p.y) * innerHeight / 2;
      if (p.z > 0 && p.z < 1 && document.elementFromPoint(x, y)?.tagName === 'CANVAS')
        hit = { x, y, distance: Math.hypot(world.x - avatar.x, world.z - avatar.z) };
    });
    return hit;
  }, { target, label }, { timeout }).then(h => h.jsonValue());
}
function propBearing(target, label) {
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
  }, { target, label }, { timeout: 15000 }).then(h => h.jsonValue());
}
async function clickProp(target, label) {
  if ((await propBearing(target, label)).distance > REACH - 0.2) await walkUpTo(target, REACH - 0.35, label);
  if (!await findProp(target, label, 1500).then(() => true, () => false)) await faceYaw((await propBearing(target, label)).yaw);
  const { x, y } = await findProp(target, label);
  await glide(x, y, 18);
  await pause(0.25);
  await page.mouse.click(x, y);
}
async function faceYaw(desired) {
  for (let i = 0; i < 60; i++) {
    const frame = await page.evaluate(() => window.avatarTrack.frames);
    await page.waitForFunction(f => window.avatarTrack.frames >= f + 3 && window.avatarTrack.steadyYawFrames >= 2, frame);
    const yaw = await page.evaluate(d => { const y = window.avatarTrack.lastYaw - Math.PI - d; return Math.atan2(Math.sin(y), Math.cos(y)); }, desired);
    if (Math.abs(yaw) < 0.01) return;
    const span = Math.max(-400, Math.min(400, yaw / 0.0045));
    const x0 = W / 2 - span / 2, y0 = H * 0.56;
    await page.mouse.move(x0, y0); await page.mouse.down();
    await page.mouse.move(x0 + 15, y0, { steps: 2 }); await page.mouse.move(x0 + 30, y0, { steps: 2 });
    await page.mouse.move(x0 + span, y0, { steps: Math.max(6, Math.ceil(Math.abs(span - 30) / 12)) });
    await page.mouse.up();
  }
  throw new Error('Could not turn to yaw ' + desired.toFixed(2));
}
async function walkRoute(route) {
  await faceYaw(0);
  const where = () => page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').position.toArray());
  for (const [key, axis, target] of route) {
    const sign = key === 'd' || key === 's' ? 1 : -1, index = { x: 0, z: 2 }[axis];
    const remaining = async () => sign * (target - (await where())[index]);
    if (await remaining() > 0.7) {
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(({ sign, axis, target }) =>
          sign * (target - window.shiftFrame.scene.getObjectByName('player_avatar').position[axis]) <= 0.7, { sign, axis, target }, { timeout: 60000 });
      } finally { await page.keyboard.up(key); }
    }
    for (let tap = 0; (await remaining()) > 0 && tap < 40; tap++) {
      await page.keyboard.down(key);
      try { const f = await page.evaluate(() => window.avatarTrack.frames); await page.waitForFunction(f => window.avatarTrack.frames > f, f); }
      finally { await page.keyboard.up(key); }
    }
  }
}
const opposite = k => ({ w: 's', s: 'w', a: 'd', d: 'a' })[k];
async function walkUpTo(target, stopAt = 1.7, label) {
  let stuck = 0, last = Infinity, sidestep = 0;
  for (let i = 0; i < 160; i++) {
    const step = await page.evaluate(({ target, label }) => {
      const { scene } = window.shiftFrame;
      const avatar = scene.getObjectByName('player_avatar');
      let world = null, best = Infinity;
      scene.traverseVisible(o => {
        if (o.userData.interactType !== target || (label && o.userData.label !== label)) return;
        const w = o.getWorldPosition(avatar.position.clone());
        const d = Math.hypot(w.x - avatar.position.x, w.z - avatar.position.z);
        if (d < best) { best = d; world = w; }
      });
      const dx = world.x - avatar.position.x, dz = world.z - avatar.position.z, yaw = avatar.rotation.y - Math.PI;
      return { distance: Math.hypot(dx, dz), forward: dx * -Math.sin(yaw) + dz * -Math.cos(yaw), right: dx * Math.cos(yaw) + dz * -Math.sin(yaw) };
    }, { target, label });
    if (step.distance <= stopAt) return;
    stuck = step.distance > last - 0.02 ? stuck + 1 : 0; last = step.distance;
    if (stuck >= 3) { sidestep = (sidestep + 1) % 4; stuck = 0; } else if (stuck === 0 && sidestep === 3) sidestep = 0;
    const byForward = Math.abs(step.forward) >= Math.abs(step.right);
    const primary = byForward ? (step.forward > 0 ? 'w' : 's') : (step.right > 0 ? 'd' : 'a');
    const alternate = byForward ? (step.right > 0 ? 'd' : 'a') : (step.forward > 0 ? 'w' : 's');
    const key = sidestep === 0 ? primary : sidestep === 1 ? alternate : sidestep === 2 ? opposite(alternate) : primary;
    await page.keyboard.down(key); await pause(sidestep ? 0.38 : 0.14); await page.keyboard.up(key);
  }
  if (last > REACH - 0.1) throw new Error('Could not walk up to ' + target);
}
async function setView(view) {
  const third = () => page.evaluate(() => window.shiftFrame.scene.getObjectByName('player_avatar').visible);
  if ((await third()) !== (view === 'third')) await clickLocator(page.getByRole('button', { name: 'Switch 1st or 3rd person view' }));
  await page.waitForFunction(t => window.shiftFrame.scene.getObjectByName('player_avatar').visible === t, view === 'third');
}
const notSpeaking = () => page.waitForFunction(() => !document.querySelector('[data-testid="live-caption-bar"] [aria-label="Speaking audio"]'), null, { timeout: 60000 });
async function officeReady(office) {
  await page.waitForFunction(o => document.querySelector('canvas[aria-label]')?.getAttribute('aria-label') === o
    && document.querySelector('[data-testid="office-canvas-mount"]')?.getAttribute('aria-busy') === 'false', office, { timeout: 120000 });
}
async function say(text) {
  const reply = page.waitForResponse(r => r.url().endsWith('/api/npc/respond') && r.request().postDataJSON()?.userMessage === text, { timeout: 90000 });
  await typeInto(page.getByLabel('Say or type something', { exact: true }), text, 16);
  await clickLocator(button('Send message'));
  const json = await (await reply).json();
  console.log('   NPC:', (json.spokenResponse || '').slice(0, 140), json.fallback ? '(fallback)' : '');
  await page.waitForTimeout(400); await notSpeaking();
  return json;
}
async function dial(number, waitPickup = true) {
  await page.getByLabel('Enter phone number to dial').fill('');
  await typeInto(page.getByLabel('Enter phone number to dial'), number, 70);
  const pickup = waitPickup ? page.waitForResponse(r => r.url().endsWith('/api/npc/respond') && !r.request().postDataJSON()?.userMessage, { timeout: 90000 }) : null;
  await clickLocator(button('Call'));
  if (pickup) { const j = await (await pickup).json(); console.log('   pickup:', (j.spokenResponse || '').slice(0, 100)); await pause(0.4); await notSpeaking(); }
}
async function hangUp() {
  if (await button('End call').count()) await clickLocator(button('End call'));
  await pause(0.5);
  if (await button('Put down desk phone').count()) await clickLocator(button('Put down desk phone'));
}

// ------------------------------------------------------------------ the demo
const rejector = createInitialLeads().find(l => l.kind === 'rejector');
const salesRoute = [['s', 'z', 1.8], ['a', 'x', -7.38], ['w', 'z', -2.73], ['d', 'x', -6.35]];
const salesTable = [['w', 'z', -6.2], ['a', 'x', -6.6]];
let ok = false;
try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await button('Become a Sales').waitFor();
  await page.evaluate(() => { window.demoCursor(false); window.demoCard('<h1>Career<span>Sim</span></h1><p>Experience the role before choosing the career</p><small>Team Chill Chill · ATOX AI for Malaysia 2026 · Education, Skills &amp; Employment</small>'); });
  await page.mouse.move(W / 2, H * 0.8);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await pause(0.6);

  await scene('intro', async () => {}, 0.8);
  await page.evaluate(() => { window.demoCard(null); window.demoCursor(true); });

  await scene('select', async () => {
    await pause(1.2);
    const pa = page.getByRole('button', { name: 'Become a Product Analyst', exact: true });
    const pb = await pa.boundingBox(); await glide(pb.x + pb.width / 2, pb.y + pb.height / 2, 20); await pause(1.6);
    const sb = await button('Become a Sales').boundingBox(); await glide(sb.x + sb.width / 2, sb.y + sb.height / 2, 20); await pause(1.4);
  }, 0);
  await button('Become a Sales').click();
  await officeReady('BeliFlow Sales office');
  await pause(1.0);

  await scene('arrive', async () => {
    await glide(150, 60, 20); await pause(1.5);   // point at the objective card
    await glide(W / 2, H * 0.62, 20);
    await notSpeaking();
  });

  await scene('handbook', async () => {
    await clickProp('handbook');
    await page.getByRole('button', { name: 'Close handbook' }).waitFor();
    await pause(2.5);
    await page.mouse.move(W / 2, H / 2); await page.mouse.wheel(0, 500); await pause(2.2);
  }, 0.3);
  await clickLocator(page.getByRole('button', { name: 'Close handbook' }));

  await scene('notes', async () => {
    await clickLocator(button('Toggle notes'));
    await typeInto(page.getByLabel('Your notes'), 'Day 1: call list, ask the agency for more numbers, log buyers in CRM.', 18);
    await clickLocator(page.getByRole('checkbox', { name: 'Allow typing during phone calls' }));
    await pause(0.8);
    await clickLocator(button('Close notes'));
  }, 0.2);

  await scene('cold', async () => {
    await clickProp('phone');
    await dial(rejector.phone);
    await say('Hello! I am calling from BeliFlow. We help local shops get more customers online.');
    await pause(1.2);
    await hangUp();
  }, 0.2);

  await scene('agency', async () => {
    await clickProp('phone');
    await dial('555-0100');
    await say('Hi, none of my first 25 numbers worked. Could I have 25 more phone numbers please?');
    await pause(0.8);
    await hangUp();
  }, 0.2);

  await scene('buyer', async () => {
    await clickProp('phone');
    await dial('555-0229');
    await say('Hello Auntie, I am calling from BeliFlow. How is the bakery doing, and what would help you get more customers?');
    await say('That sounds great. Roughly what budget do you have in mind, and would posters and online ads help?');
    await pause(1.0);
    await hangUp();
  }, 0.2);

  await scene('crm', async () => {
    await clickProp('pc_desk', 'Work laptop');
    await typeInto(page.getByLabel('Windows password'), 'careersim2026', 45);
    await clickLocator(button('Sign in'));
    const crm = button('CRM Tracker'); await crm.waitFor();
    const cb = await crm.boundingBox(); await glide(cb.x + cb.width / 2, cb.y + cb.height / 2); await crm.dblclick();
    await typeInto(page.getByPlaceholder('Shop or client name'), 'Sweet Crumb Bakery', 18);
    await typeInto(page.getByPlaceholder('Budget or timeline'), 'About RM 2,200', 18);
    await typeInto(page.getByPlaceholder('What do they need?'), 'More customers: posters and online ads first.', 14);
    await clickLocator(button('Save'));
    await typeInto(page.getByPlaceholder('A few lines on who is worth following up, and why'), 'Follow up the bakery first: clear need and budget.', 14);
    await pause(1.0);
  }, 0.2);

  await scene('walk', async () => {
    await clickLocator(button('Carry laptop'));
    await page.waitForSelector('[data-laptop="carrying"]');
    await pause(1.2);
    await setView('third');
    await pause(0.8);
    await walkRoute(salesRoute);
    await faceYaw(0);
    const cable = page.getByText('Pick up the HDMI cable on the meeting table.');
    await page.keyboard.down('w');
    let inside;
    try { inside = await cable.waitFor({ timeout: 8000 }).then(() => true, () => false); } finally { await page.keyboard.up('w'); }
    if (!inside) await walkUpTo('meeting_hdmi', 1.8);
    await walkRoute(salesTable);
    if (!(await cable.isVisible())) { await page.keyboard.down('w'); try { await cable.waitFor({ timeout: 15000 }); } finally { await page.keyboard.up('w'); } }
  }, 0);

  await scene('hdmi', async () => {
    await walkUpTo('meeting_hdmi', 1.95);
    await clickProp('meeting_hdmi');
    await page.getByText('Now click the meeting table to set your laptop down').first().waitFor();
    await pause(1.0);
    await clickProp('meeting_table');
    await page.waitForSelector('[data-laptop-placed="true"]');
    await pause(0.8);
    await page.waitForFunction(() => { let f = false; window.shiftFrame.scene.traverseVisible(o => { if (o.userData.interactType === 'meeting_laptop') f = true; }); return f; });
    await clickProp('meeting_laptop');
    await page.waitForSelector('[data-laptop="meeting_table"]');
    await pause(1.5);
  }, 0.2);

  await scene('pitch', async () => {
    const q = page.waitForResponse(r => r.url().endsWith('/api/meeting/question'), { timeout: 90000 });
    await clickLocator(button('Start pitch'));
    const j = await (await q).json(); console.log('   boss:', (j.spokenResponse || '').slice(0, 140));
    await pause(0.5); await notSpeaking();
    await clickLocator(button('Type instead'));
    const a = page.waitForResponse(r => r.url().includes('/api/meeting/'), { timeout: 90000 });
    await typeInto(page.getByLabel('Type your presentation pitch'), 'Today I found one strong lead, Sweet Crumb Bakery. She needs more customers and has about RM 2,200, so I suggest posters and online ads first.', 12);
    await clickLocator(page.getByRole('button', { name: 'Send pitch' }));
    const k = await (await a).json(); console.log('   boss 2:', (k.spokenResponse || '').slice(0, 140));
    await pause(0.5); await notSpeaking();
    await clickLocator(page.getByRole('button', { name: 'Next slide' }));
    await pause(1.0);
  }, 0.2);

  await scene('report', async () => {
    await clickLocator(button('End Day'));
    const ev = page.waitForResponse(r => r.url().endsWith('/api/evaluate'), { timeout: 120000 });
    await pause(1.2);
    await clickLocator(button('Finalize Score'));
    const report = await (await ev).json(); console.log('   score:', report.overallScore, report.fallback ? '(fallback)' : '');
    await page.getByTestId('overall-score').waitFor();
    await pause(1.5);
  }, 0);

  await scene('report2', async () => {
    await page.mouse.move(W / 2, H * 0.6, { steps: 10 });
    for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, 260); await pause(0.95); }
  }, 0.2);

  await scene('analyst', async () => {
    const next = page.getByRole('button', { name: /^Try another role/ });
    await next.scrollIntoViewIfNeeded(); await pause(0.6);
    await clickLocator(next);
    await officeReady('BeliFlow Product Manager studio');
    await pause(1.5);
    await setView('third'); await pause(0.6);
    // A slow look around the studio.
    await page.mouse.move(W / 2 - 200, H * 0.56); await page.mouse.down();
    await page.mouse.move(W / 2 + 200, H * 0.56, { steps: 70 }); await page.mouse.up(); await pause(0.6);
    await page.mouse.move(W / 2 + 200, H * 0.56); await page.mouse.down();
    await page.mouse.move(W / 2 - 200, H * 0.56, { steps: 70 }); await page.mouse.up();
  }, 0.2);

  await scene('analyst2', async () => {
    await setView('first');
    await clickProp('pc_desk', 'Work laptop');
    await typeInto(page.getByLabel('Windows password'), 'careersim2026', 40);
    await clickLocator(button('Sign in'));
    const file = button('client_requests.txt'); await file.waitFor();
    const fb = await file.boundingBox(); await glide(fb.x + fb.width / 2, fb.y + fb.height / 2); await file.dblclick();
    await pause(3.5);
    await clickLocator(page.getByRole('button', { name: /^Close Notepad/ }));
    const slides = button('Pitch Slides');
    const sb = await slides.boundingBox(); await glide(sb.x + sb.width / 2, sb.y + sb.height / 2); await slides.dblclick();
    await typeInto(page.getByPlaceholder('1. What problem does each client have?'), 'Bakery needs 100 more customers. Cafe Wi-Fi slows the counter.', 14);
    await pause(1.0);
  }, 0.4);

  await page.evaluate(() => { window.demoCursor(false); window.demoCard('<h1>Career<span>Sim</span></h1><p>Experience the role before choosing the career</p><small>Sales Executive · Product Analyst · AI characters · Deterministic scoring</small>'); });
  await scene('outro', async () => {}, 1.5);
  ok = true;
} catch (error) {
  console.error('FAILED:', error.message);
  await page.screenshot({ path: path.join(outDir, 'shots', '_failure.png') }).catch(() => {});
} finally {
  await cdp.send('Page.stopScreencast').catch(() => {});
  await pause(0.3).catch(() => {});
  fs.writeFileSync(path.join(outDir, 'frames.json'), JSON.stringify(frames));
  fs.writeFileSync(path.join(outDir, 'cues.json'), JSON.stringify(cues, null, 1));
  console.log(ok ? 'DONE' : 'INCOMPLETE', frames.length, 'frames');
  await browser.close();
  process.exitCode = ok ? 0 : 1;
}
