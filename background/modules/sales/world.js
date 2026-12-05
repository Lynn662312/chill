// 3D side of the sales day. Uses ONLY the public environment API, so the shared
// office stays career-neutral. The world shows what the engine decided
// (Norman: feedback + mapping): people walk to your desk and to the meeting
// room, visitors come through reception and sit in front of you, your laptop
// screen mirrors its state, you physically carry it to the HDMI cable, and the
// wall screen goes from "NO SIGNAL" to your slides.
import * as THREE from 'three';
import * as S from './scenario.js';
import { funnel } from './engine.js';
import { slideOutline } from './devices.js';

import { salesPropAssets } from './assets.js';

const LABELS = {
  'computer-1': { label: 'Work laptop', prompt: 'Open your laptop' },
  'telephone-1': { label: 'Desk phone', prompt: 'Use the desk phone' },
  'documents-desk': { label: 'Handbook', prompt: 'Read your Handbook' },
  'documents-meeting': { label: 'HDMI cable', prompt: 'Plug in / unplug your laptop' },
  'presentation-screen': { label: 'Meeting wall screen', prompt: 'Look at the wall screen' },
  'meeting-table': { label: 'Conference table', prompt: 'Conference table' },
  'planning-board': { label: 'Team call board', prompt: 'Look at the team board' },
  'documents-manager': { label: 'Boss Richard’s papers', prompt: 'Look at the papers' },
  reception: { label: 'Reception', prompt: 'Talk to reception' },
};

// Where people stand (x, z) and how they get there (clear waypoints, no pathfinding).
const P = {
  elenaHome: [2.9, -0.1], elenaDesk: [-3.9, 1.3], elenaMeet: [-6.4, -5.6],
  richardHome: [12.1, -7.7], richardDesk: [-3.9, 1.6], richardMeet: [-7.0, -7.4],
  alexSeat: [-2.25, 0.5],
  entrance: [10.5, 9.4], chair: [-5.6, -2.05], standing: [-3.9, -2.4],
  meetingInside: [-6.1, -4.4], meetingDoor: [-6.1, -2.6],
};
const ROUTES = {
  elenaToDesk: [[2.9, 1.3], P.elenaDesk],
  elenaHome: [[2.9, 1.3], P.elenaHome],
  elenaToMeet: [[2.9, -2.6], P.meetingDoor, P.meetingInside, P.elenaMeet],
  richardToDesk: [[10.0, -5.2], [8.0, -4.4], [8.0, -2.6], [4.0, -2.6], [2.6, 1.3], P.richardDesk],
  richardHome: [[2.6, 1.3], [4.0, -2.6], [8.0, -2.6], [8.0, -4.4], [10.0, -5.2], P.richardHome],
  richardToMeet: [[10.0, -5.2], [8.0, -4.4], [8.0, -2.6], P.meetingDoor, P.meetingInside, [-6.2, -7.4], P.richardMeet],
  meetToDesk: [P.meetingInside, P.meetingDoor, [-3.9, -2.6], P.richardDesk],
  deskToMeet: [[-3.9, -2.6], P.meetingDoor, P.meetingInside, [-6.2, -7.4], P.richardMeet],
  visitorIn: spot => [[6.0, 2.0], [4.0, -2.6], spot === 'standing' ? P.standing : [-5.6, -2.6], spot === 'standing' ? P.standing : P.chair],
  visitorOut: [[-5.6, -2.6], [4.0, -2.6], [6.0, 2.0], P.entrance],
};
const VISITOR_COLOR = { meilin: '#c2703d', marcus: '#2f7a5a' };

export const inMeetingRoom = ([x, , z]) => x < -5 && z < -3.5;

export function createSalesWorld(office, { sound, timeScale = 1 }) {
  const walkSpeed = Math.min(6, 1.35 * Math.max(1, timeScale));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c, t]; };
  const [boardCanvas, boardTex] = canvas(1280, 600);
  const [slideCanvas, slideTex] = canvas(1280, 720);
  const [lapCanvas, lapTex] = canvas(512, 320);
  let laptop = null, hdmiLed = null, bellObj = null;
  const visitors = {}; // key → 'out' | 'walking' | 'seated' | 'leaving'
  let lastKey = { board: '', slide: '', lap: '' };

  async function setup() {
    for (const c of Object.values(S.cast)) if (c.npc && office.getNpc(c.npc)) office.setNpcInfo(c.npc, { name: c.name, role: c.role });
    if (office.getNpc('colleague-c')) office.removeNpc('colleague-c');
    for (const [id, patch] of Object.entries(LABELS)) if (office.getInteraction(id)) office.updateInteraction(id, patch);
    office.placeNpc('colleague-b', P.alexSeat, 180);
    office.addInteraction({ id: 'computer-alex', type: 'computer', label: 'Sales Alex’s PC', prompt: 'Use Alex’s PC (Password2)', position: [-1.95, 1.05, -1.05], radius: 1.6, priority: 2 });
    for (const [id, entry] of Object.entries(salesPropAssets)) office.registerAsset(id, entry);
    await Promise.all([
      office.addObject({ id: 'visitor-chair', asset: 'officeChair', position: [P.chair[0], 0, P.chair[1] - 0.05], rotationY: 0 }).catch(() => {}),
      office.addObject({ id: 'sales-brochures', asset: 'brochureStand', position: [9.25, 1.09, 5.62], rotationY: 0 }).catch(() => {}),
      office.addObject({ id: 'sales-bell', asset: 'dealBell', position: [-3.2, 0.98, -9.62], rotationY: 0 }).catch(() => {}),
    ]);
    bellObj = office.getObject('sales-bell');
    buildLaptop();
    buildHdmi();
    const board = office.getObject('planning-board');
    board?.traverse(o => { if (['note', 'divider', 'boardHeader'].includes(o.name)) o.visible = false; });
    office.setSurface('planning-board', 'board', boardTex);
    office.setSurface('presentation-screen', 'screen', slideTex);
    office.refreshShadows();
  }

  // ── Laptop: a real object you pick up, carry and plug in ────────────────
  function buildLaptop() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.6, roughness: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.018, 0.25), metal);
    base.position.y = 0.009;
    const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.8 }));
    keys.rotation.x = -Math.PI / 2; keys.position.set(0, 0.0185, 0.02);
    const lid = new THREE.Group();
    lid.position.set(0, 0.018, -0.12);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.012), metal);
    shell.position.set(0, 0.12, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.205), new THREE.MeshBasicMaterial({ map: lapTex, toneMapped: false }));
    screen.position.set(0, 0.12, 0.0065);
    lid.add(shell, screen);
    lid.rotation.x = -0.32;
    g.add(base, keys, lid);
    g.userData.lid = lid;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    office.scene.add(g);
    laptop = g;
  }
  function placeLaptop(where) {
    if (!laptop) return;
    const player = office.getPlayer();
    if (where === 'carrying') {
      player.add(laptop);
      laptop.position.set(0.28, 0.95, 0.12); laptop.rotation.set(0, 0, Math.PI / 2.4);
      laptop.userData.lid.rotation.x = 0;
    } else {
      office.scene.add(laptop);
      laptop.userData.lid.rotation.x = -0.32;
      if (where === 'meeting') { laptop.position.set(-8.55, 0.765, -6.75); laptop.rotation.set(0, Math.PI / 2, 0); }
      else { laptop.position.set(-5.35, 0.765, -0.95); laptop.rotation.set(0, 0, 0); }
    }
  }
  function drawLaptopScreen(st) {
    const key = `${st.laptop.unlocked}|${st.laptop.location}`;
    if (key === lastKey.lap) return;
    lastKey.lap = key;
    const c = lapCanvas.getContext('2d');
    const W = lapCanvas.width, H = lapCanvas.height;
    if (!st.handbookOpened && !st.laptop.unlocked) { c.fillStyle = '#050608'; c.fillRect(0, 0, W, H); }
    else if (!st.laptop.unlocked) {
      const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b3d6b'); g.addColorStop(1, '#1a6fa8');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '600 30px "Segoe UI", system-ui'; c.fillText('CAREERSIM.CORP', W / 2, 120);
      c.font = '22px "Segoe UI", system-ui'; c.fillText('Sign in · intern', W / 2, 170);
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(W / 2 - 110, 200, 220, 36);
    } else {
      c.fillStyle = '#1b5e8c'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#f4f6f8'; c.fillRect(30, 30, W - 60, H - 90);
      c.fillStyle = '#23443f'; c.font = '600 24px "Segoe UI", system-ui'; c.textAlign = 'left'; c.fillText(st.laptop.location === 'meeting' ? 'Slides — presenting' : 'Lead Directory', 48, 70);
      c.fillStyle = '#cfd8dc'; for (let i = 0; i < 6; i++) c.fillRect(48, 92 + i * 28, W - 96, 16);
      c.fillStyle = '#20262e'; c.fillRect(0, H - 40, W, 40);
    }
    lapTex.needsUpdate = true;
  }

  // ── HDMI hub on the conference table (LED: amber idle, blue carrying, green connected)
  function buildHdmi() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.14), new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.5 }));
    box.position.y = 0.015;
    hdmiLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: '#f2a93b' }));
    hdmiLed.position.set(0.08, 0.034, 0.05);
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 6, 20, Math.PI * 1.3), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.7 }));
    cord.rotation.x = -Math.PI / 2; cord.position.set(-0.12, 0.01, 0.04);
    g.add(box, hdmiLed, cord);
    g.position.set(-8.25, 0.765, -7.0);
    office.scene.add(g);
  }

  // ── Team call board (planning area): the team's funnel, live ────────────
  function drawBoard(st) {
    const f = funnel(st);
    const key = JSON.stringify([f, Object.values(st.buyers).map(b => b.status)]);
    if (key === lastKey.board) return;
    lastKey.board = key;
    const c = boardCanvas.getContext('2d');
    const W = boardCanvas.width, H = boardCanvas.height;
    c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#23443f'; c.font = '700 42px "Segoe UI", system-ui'; c.textAlign = 'left';
    c.fillText('TODAY’S CALLS · Sales team', 36, 62);
    const steps = [['Calls made', f.dials], ['Dead / “no”', f.dead], ['Real buyers', f.buyers], ['Agreed', f.deals]];
    const max = Math.max(50, f.dials);
    steps.forEach(([label, n], i) => {
      const y = 110 + i * 82;
      c.fillStyle = '#41524f'; c.font = '600 28px "Segoe UI", system-ui'; c.fillText(label, 36, y + 38);
      c.fillStyle = '#e8eee9'; c.fillRect(300, y, 640, 52);
      c.fillStyle = ['#7aa6a0', '#c9a27a', '#f6d36b', '#2f8f7a'][i]; c.fillRect(300, y, Math.max(6, 640 * n / max), 52);
      c.fillStyle = '#1f2b2a'; c.font = '700 30px "Segoe UI", system-ui'; c.fillText(String(n), 960, y + 38);
    });
    c.fillStyle = '#23443f'; c.font = '600 26px "Segoe UI", system-ui';
    c.fillText(`Pipeline agreed: RM ${f.value.toLocaleString('en-MY')}`, 36, 560);
    c.fillText('Alex last week: 60 calls → 1 deal', 700, 560);
    boardTex.needsUpdate = true;
  }

  // ── Meeting wall screen ─────────────────────────────────────────────────
  function drawSlides(st) {
    const phase = st.meeting.phase;
    const idx = { none: 0, pitch: 1, q1: 1, q2: 2, q3: 3, done: 3 }[phase] ?? 0;
    const plugged = st.laptop.location === 'meeting';
    const key = plugged ? JSON.stringify([idx, slideOutline(st)[idx]]) : 'off';
    if (key === lastKey.slide) return;
    lastKey.slide = key;
    if (hdmiLed) hdmiLed.material.color.set(plugged ? '#2fbf71' : st.laptop.location === 'carrying' ? '#4aa3df' : '#f2a93b');
    const c = slideCanvas.getContext('2d');
    const W = slideCanvas.width, H = slideCanvas.height;
    if (!plugged) {
      c.fillStyle = '#0b0d10'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#5b6672'; c.font = '600 46px "Segoe UI", system-ui'; c.textAlign = 'center';
      c.fillText('HDMI 1 · NO SIGNAL', W / 2, H / 2);
      c.textAlign = 'left';
    } else {
      const s = slideOutline(st)[idx];
      c.fillStyle = '#23443f'; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(0, H - 80, W, 80);
      c.fillStyle = '#d6c79f'; c.font = '600 30px "Segoe UI", system-ui'; c.textAlign = 'left';
      c.fillText(`CareerSim Corp · Sales · slide ${idx + 1}/4`, 60, H - 30);
      c.fillStyle = '#fff'; c.font = '700 64px "Segoe UI", system-ui'; c.fillText(s.title, 60, 120, W - 120);
      c.font = '400 40px "Segoe UI", system-ui';
      s.bullets.forEach((b, i) => c.fillText('•  ' + b, 80, 230 + i * 76, W - 160));
    }
    slideTex.needsUpdate = true;
  }

  // ── People ──────────────────────────────────────────────────────────────
  const walk = (id, path, rotationY) => office.moveNpc(id, path, { speed: walkSpeed, rotationY }).catch(() => false);
  function visitor(key, st, prevStatus) {
    const b = st.buyers[key];
    const id = 'visitor-' + key;
    const exists = !!office.getNpc(id);
    const seat = b.spot === 'standing' ? P.standing : P.chair;
    if (b.status === 'walking' && visitors[key] !== 'walking') {
      if (!exists) office.addNpc({ id, name: S.cast[key].name, role: S.cast[key].role, position: [P.entrance[0], 0, P.entrance[1]], rotationY: 180, color: VISITOR_COLOR[key],
        interaction: { id: 'npc-' + key, type: 'npc', label: S.cast[key].name, radius: 2.2, priority: 2 } });
      visitors[key] = 'walking';
      sound.door();
      walk(id, ROUTES.visitorIn(b.spot), 0).then(ok => { if (ok) visitors[key] = 'seated'; });
    } else if (['waiting', 'talking'].includes(b.status)) {
      if (!exists) office.addNpc({ id, name: S.cast[key].name, role: S.cast[key].role, position: [seat[0], 0, seat[1]], rotationY: 0, color: VISITOR_COLOR[key],
        interaction: { id: 'npc-' + key, type: 'npc', label: S.cast[key].name, radius: 2.2, priority: 2 } });
      if (visitors[key] !== 'seated' && visitors[key] !== 'walking') { office.placeNpc(id, seat, 0); visitors[key] = 'seated'; }
      if (prevStatus === 'walking' && visitors[key] === 'walking') { office.placeNpc(id, seat, 0); visitors[key] = 'seated'; }
    } else if (['won', 'left'].includes(b.status) && exists && visitors[key] !== 'leaving') {
      visitors[key] = 'leaving';
      if (b.status === 'won') ringBell();
      walk(id, ROUTES.visitorOut).then(() => { office.removeNpc(id); visitors[key] = 'out'; });
    }
  }

  function choreograph(id, st) {
    const npc = { elena: 'colleague-a', richard: 'manager' };
    switch (id) {
      case 'elena-hello': walk(npc.elena, ROUTES.elenaToDesk, -90).then(() => setTimeout(() => { if (!st.fired.includes('meeting-call')) walk(npc.elena, ROUTES.elenaHome, -100); }, 22000 / Math.max(1, timeScale))); break;
      case 'boss-walk': walk(npc.richard, ROUTES.richardToDesk, -90); break;
      case 'boss-checkin': if (!st.fired.includes('boss-walk')) walk(npc.richard, ROUTES.richardToDesk, -90); break;
      case 'meeting-call': walk(npc.elena, ROUTES.elenaToMeet, -90); walk(npc.richard, ROUTES.richardToMeet, -90); break;
      case 'late-1': walk(npc.richard, ROUTES.meetToDesk, -90); break;
      case 'late-2': walk(npc.richard, ROUTES.deskToMeet, -90); break;
    }
  }

  /** Make the world match the state. `prev` = state before the last action (null on load). */
  function sync(st, prev) {
    drawBoard(st); drawSlides(st); drawLaptopScreen(st);
    if (!prev || prev.laptop.location !== st.laptop.location) placeLaptop(st.laptop.location);
    if (!prev) restorePeople(st);
    else {
      for (const id of st.fired) if (!prev.fired.includes(id)) choreograph(id, st);
      if (prev.checkin?.status === 'open' && st.checkin?.status !== 'open' && !st.fired.includes('meeting-call')) walk('manager', ROUTES.richardHome, -60);
    }
    for (const key of ['meilin', 'marcus']) visitor(key, st, prev?.buyers[key].status);
    if (prev && Object.values(st.buyers).filter(b => b.status === 'won').length > Object.values(prev.buyers).filter(b => b.status === 'won').length && st.buyers.tan.status === 'won' && prev.buyers.tan.status !== 'won') ringBell();
  }

  function restorePeople(st) {
    const meet = st.fired.includes('meeting-call');
    const late = st.fired.includes('late-1') && !st.fired.includes('late-2');
    office.placeNpc('manager', meet ? (late ? P.richardDesk : P.richardMeet) : st.checkin?.status === 'open' ? P.richardDesk : P.richardHome, meet ? -90 : -60);
    office.placeNpc('colleague-a', meet ? P.elenaMeet : P.elenaHome, meet ? -90 : -100);
  }

  function ringBell() {
    sound.bell();
    if (!bellObj) return;
    const start = performance.now(), base = bellObj.position.y;
    const anim = now => {
      const t = (now - start) / 600;
      bellObj.position.y = base + Math.max(0, Math.sin(t * Math.PI)) * 0.03;
      bellObj.rotation.z = Math.sin(t * 20) * 0.08 * (1 - Math.min(t, 1));
      if (t < 1) requestAnimationFrame(anim); else { bellObj.position.y = base; bellObj.rotation.z = 0; }
    };
    requestAnimationFrame(anim);
  }

  const npcPosition = id => { const n = office.getNpc(id); return n ? [n.position.x, 0, n.position.z] : null; };

  return { setup, sync, npcPosition, ringBell };
}

// ── Sound: tiny Web Audio synth (no audio files). Muted state is remembered.
export function createSound() {
  let ctx = null;
  let muted = localStorage.getItem('careersim.sound') === 'off';
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
  function tone(freq, start, dur, type = 'sine', gain = 0.08) {
    if (muted) return;
    const a = ac();
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, a.currentTime + start);
    g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.05);
  }
  return {
    get muted() { return muted; },
    setMuted(v) { muted = v; localStorage.setItem('careersim.sound', v ? 'off' : 'on'); },
    ring() { for (let i = 0; i < 2; i++) { tone(440, i * 0.5, 0.4, 'sine', 0.05); tone(480, i * 0.5, 0.4, 'sine', 0.05); } },
    key() { tone(1209, 0, 0.08, 'sine', 0.03); tone(697, 0, 0.08, 'sine', 0.03); },
    dial() { for (let i = 0; i < 3; i++) { tone(440, 0.15 + i * 0.6, 0.35, 'sine', 0.035); tone(480, 0.15 + i * 0.6, 0.35, 'sine', 0.035); } },
    hangup() { tone(480, 0, 0.18, 'square', 0.02); tone(620, 0.2, 0.18, 'square', 0.02); },
    ping() { tone(880, 0, 0.12, 'sine', 0.05); tone(1320, 0.1, 0.16, 'sine', 0.04); },
    door() { tone(660, 0, 0.25, 'triangle', 0.04); tone(520, 0.22, 0.35, 'triangle', 0.04); },
    bell() { [1318, 2637, 3951].forEach((f, i) => tone(f, 0, 1.6 - i * 0.4, 'sine', 0.12 / (i + 1))); },
    success() { tone(660, 0, 0.15, 'triangle', 0.06); tone(880, 0.12, 0.25, 'triangle', 0.06); },
    coach() { tone(520, 0, 0.18, 'sine', 0.04); },
    click() { tone(1200, 0, 0.04, 'square', 0.015); },
  };
}
