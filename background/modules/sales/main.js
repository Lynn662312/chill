// Sales module entry: boots the shared office, runs the day clock, routes
// office interactions and speech to the engine, and keeps HUD + 3D in sync.
//   engine.js  — rules, timers, conversations, rubric (pure, tested)
//   talk.js    — understands what the player says (deterministic)
//   world.js   — people walking, laptop/HDMI, boards and screens
//   devices.js — Handbook, laptop, desk phone, Android phone, notes
//   flows.js   — title screen, help, End Day, debrief
//   voice.js   — text-to-speech + microphone
import { createOfficeEnvironment } from '../../src/index.js';
import * as S from './scenario.js';
import { initialState, replay, apply, dueTimers, clock } from './engine.js';
import { createSalesWorld, createSound, inMeetingRoom } from './world.js';
import { createUi, h } from './ui.js';
import { createDevices } from './devices.js';
import { createFlows } from './flows.js';
import { createVoice } from './voice.js';
import './sales.css';

const SAVE_KEY = 'careersim.sales.v2';
const params = new URLSearchParams(location.search);
if (params.has('fresh')) localStorage.removeItem(SAVE_KEY);
const SPEED = Math.min(60, Math.max(0.25, Number(params.get('speed')) || 1)); // ?speed=10 for demos/tests

// ── State + persistence (event-sourced: the action log + the clock) ─────────
let state = initialState(), now = 0;
try {
  const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (raw?.scenario === S.SCENARIO_ID && raw.version === S.SCENARIO_VERSION && Array.isArray(raw.events)) { state = replay(raw.events); now = Math.max(state.t, raw.clock || 0); }
} catch { /* corrupt save → fresh day */ }
let restarting = false; // once Retry is pressed, never write the old day back while the page unloads
const save = () => !restarting && localStorage.setItem(SAVE_KEY, JSON.stringify({ scenario: S.SCENARIO_ID, version: S.SCENARIO_VERSION, events: state.events, clock: now }));

const settings = {
  typeOnCalls: localStorage.getItem('careersim.typeOnCalls') === 'on',
  setTypeOnCalls(v) { this.typeOnCalls = v; localStorage.setItem('careersim.typeOnCalls', v ? 'on' : 'off'); refreshTalk(); },
};

// ── Boot ─────────────────────────────────────────────────────────────────
const office = createOfficeEnvironment(document.getElementById('office'), {
  ui: { controlsGuide: false, toolbar: false }, spawn: 'desk',
  quality: params.get('quality') || 'auto', debug: params.has('debug'),
});
window.office = office;
const sound = createSound();
const voice = createVoice({ isMuted: () => sound.muted });
const world = createSalesWorld(office, { sound, timeScale: SPEED });
let cameraMode = 'follow', explicitTarget = null, listening = false;

const ui = createUi(document.getElementById('sales-ui'), {
  onSay: text => say(text),
  onMic: () => mic(),
  onHangup: () => { act({ type: 'hangup' }); sound.hangup(); },
  onNotes: () => guard(() => devices.notes()),
  onPhone: () => guard(() => devices.phone()),
  onHandbook: () => guard(() => devices.handbook()),
  onEndDay: () => state.stage === 'day' && flows.endDay(),
  onHelp: () => flows.help(),
  onView: () => office.setCameraMode(cameraMode === 'overview' ? 'follow' : 'overview'),
  onSound: () => { sound.setMuted(!sound.muted); if (sound.muted) voice.stop(); ui.setSound(!sound.muted); },
  onRepeat: line => line && voice.speak(line),
  onFocusWorld: () => focusCanvas(),
});
ui.setSound(!sound.muted);
office.on('camera', e => { cameraMode = e.mode; ui.setOverview(e.mode === 'overview'); });
const focusCanvas = () => office.renderer.domElement.focus({ preventScroll: true });
ui.onPanelChange(open => { office.setInputEnabled(!open); ui.setHudVisible(!(ui.isOpen('intro') || ui.isOpen('debrief'))); if (!open) focusCanvas(); refreshTalk(); });
const guard = fn => { if (state.stage === 'day') fn(); };

const devices = createDevices({ ui, act, getState: () => state, sound, onCarry: () => ui.feedback({ kind: 'info', text: 'You’re carrying your laptop. Walk to the left glass meeting room and use the HDMI cable on the table.' }, 7000) });
const flows = createFlows({ ui, act, getState: () => state, onRestart: restart, voice, settings });

const carryChip = h('div', { class: 'sx-carry', hidden: true },
  '💼 Carrying your laptop', h('button', { type: 'button', class: 'sx-btn sx-btn-sm sx-btn-ghost', onclick: () => devices.laptop() }, 'Open'));
document.getElementById('sales-ui').append(carryChip);

// ── Actions → engine → save → feedback → world ──────────────────────────
function act(action, { quiet = false } = {}) {
  const prev = state;
  const r = apply(state, { ...action, t: now });
  if (r.accepted) { state = r.state; save(); }
  if (r.feedback && !quiet) ui.feedback(r.feedback);
  if (r.feedback?.kind === 'blocked' && !quiet) sound.coach();
  present(r.lines);
  if (r.accepted) {
    for (const id of state.learn) if (!prev.learn.includes(id) && S.learnCards[id] && id !== 'funnel') ui.learnToast(S.learnCards[id]);
    world.sync(state, prev);
    onChange(prev);
  }
  return { ...r, state };
}

function onChange(prev) {
  ui.setBadge(Object.values(state.unread).reduce((a, b) => a + b, 0));
  carryChip.hidden = state.laptop.location !== 'carrying';
  if (prev.call && !state.call) { if (listening) listener?.stop(); }
  if (!prev.fired.includes('meeting-call') && state.fired.includes('meeting-call')) ui.feedback({ kind: 'warn', text: 'Boss Richard and Manager Elena are walking to the left glass meeting room. Bring your laptop!' }, 9000);
  if (prev.meeting.phase !== 'pitch' && state.meeting.phase === 'pitch') { ui.feedback({ kind: 'info', title: 'The meeting has started', text: 'Pitch your results out loud — use the 🎤 or type below. Numbers help!' }, 10000); ui.focusSay(); }
  if (prev.stage !== 'debrief' && state.stage === 'debrief') { voice.stop(); setTimeout(() => flows.debrief(), 400); }
  devices.update();
  refreshTalk();
}

// Lines: captions one after another (+ voice); chat messages become toasts.
const queue = [];
let speaking = false, nextTimer = 0;
function present(lines = []) {
  // When you speak, anything still waiting in the queue is old news: show the reply now.
  if (lines.some(l => l.speaker === 'you') && (queue.length || speaking)) { queue.length = 0; clearTimeout(nextTimer); voice.stop(); speaking = false; }
  for (const line of lines) {
    if (line.channel === 'chat') { sound.ping(); ui.chatToast(line.speaker, line.text, () => devices.phone('chats')); continue; }
    queue.push(line);
  }
  queue.splice(0, Math.max(0, queue.length - 3)); // never fall far behind the day
  if (!speaking) next();
}
function next() {
  const line = queue.shift();
  if (!line) { speaking = false; return; }
  speaking = true;
  ui.showLine(line);
  voice.speak(line);
  nextTimer = setTimeout(next, Math.min(9000, Math.max(1800, line.text.length * 52)));
}

// ── Talking: who hears you? ─────────────────────────────────────────────
const NPC_OF = { elena: 'colleague-a', richard: 'manager', alex: 'colleague-b', reception: 'receptionist', meilin: 'visitor-meilin', marcus: 'visitor-marcus' };
const dist = id => { const a = office.getPlayerPosition(), b = world.npcPosition(NPC_OF[id]); return b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Infinity; };
const present_ = k => !['meilin', 'marcus'].includes(k) || ['waiting', 'talking'].includes(state.buyers[k].status);
function talkTarget() {
  if (state.call) return { to: 'call', label: S.cast[state.call.with]?.name || 'the caller' };
  const inRoom = inMeetingRoom(office.getPlayerPosition());
  if (['pitch', 'q1', 'q2', 'q3'].includes(state.meeting.phase) && inRoom) return { to: 'meeting', label: 'Boss Richard & Manager Elena' };
  if (state.checkin?.status === 'open' && dist('richard') < 6) return { to: 'richard', label: 'Boss Richard' };
  if (explicitTarget && present_(explicitTarget) && dist(explicitTarget) < 4.5) return { to: explicitTarget, label: S.cast[explicitTarget].name };
  const near = Object.keys(NPC_OF).filter(present_).map(k => [k, dist(k)]).filter(([, d]) => d < 3.5).sort((a, b) => a[1] - b[1])[0];
  return near ? { to: near[0], label: S.cast[near[0]].name } : null;
}
function voiceOnly() { return !!state.call && voice.canListen && !settings.typeOnCalls; }
function refreshTalk() {
  const tgt = state.stage === 'day' ? talkTarget() : null;
  ui.setTalk({ target: tgt?.label, voiceOnly: voiceOnly(), onCall: !!state.call, callWith: state.call ? S.cast[state.call.with]?.name : '', listening });
}
function say(text) {
  if (state.stage !== 'day') return;
  const tgt = talkTarget();
  if (!tgt) { ui.feedback({ kind: 'info', text: 'Nobody is close enough to hear you. Walk up to someone, or use your phone (P) or the desk phone.' }); return; }
  ui.showLine({ speaker: 'you', text, channel: state.call ? 'call' : 'voice' });
  const r = act({ type: 'say', to: tgt.to, text });
  if (!r.accepted && !r.feedback) ui.feedback({ kind: 'info', text: `${tgt.label} isn’t listening right now.` });
}

// Microphone (push-to-talk)
const listener = voice.createListener({
  onInterim: text => ui.setDraft(text),
  onFinal: text => { ui.setDraft(''); say(text); },
  onState: (on, err) => { listening = on; refreshTalk(); if (err && err !== 'no-speech' && err !== 'aborted') ui.feedback({ kind: 'warn', text: err === 'not-allowed' ? 'Microphone blocked. Allow it in the browser, or turn on typing in Help.' : 'Couldn’t hear you — try again.' }); },
});
function mic() {
  if (!listener) { ui.feedback({ kind: 'info', text: 'This browser can’t use the microphone here — type instead.' }); return; }
  listener.toggle();
}

// ── Office interactions ──────────────────────────────────────────────────
function route(id) {
  if (ui.isOpen() || state.stage !== 'day') return;
  const L = state.laptop.location;
  const talkTo = who => { explicitTarget = who; refreshTalk(); ui.focusSay(); ui.feedback({ kind: 'info', text: `Talking to ${S.cast[who].name} — type, or press 🎤 and speak.` }, 3500); };
  switch (id) {
    case 'computer-1':
      if (L === 'desk') devices.laptop();
      else if (L === 'carrying') { act({ type: 'place-desk' }); ui.feedback({ kind: 'info', text: 'Laptop back on your desk.' }); }
      else ui.feedback({ kind: 'info', text: 'Your laptop is plugged in at the meeting room.' });
      break;
    case 'computer-alex': devices.alexPc(); break;
    case 'telephone-1': devices.deskPhone(); break;
    case 'documents-desk': devices.handbook(); break;
    case 'documents-meeting':
      if (L === 'carrying') { const r = act({ type: 'hdmi' }); if (r.accepted) { sound.click(); ui.feedback({ kind: 'success', text: 'Click! HDMI connected — your slides are on the wall screen.' }); } }
      else if (L === 'meeting') ui.confirm({ title: 'Unplug HDMI?', body: h('p', {}, 'Your slides will go off the wall screen and you’ll carry the laptop again.'), ok: 'Unplug', onOk: () => act({ type: 'unplug' }) });
      else ui.feedback({ kind: 'info', text: 'HDMI 1 · NO SIGNAL. Bring your laptop first: open it at your desk → “Carry laptop”.' });
      break;
    case 'presentation-screen': case 'meeting-table':
      ui.feedback({ kind: 'info', text: L === 'meeting' ? 'Your slides are on the wall screen.' : 'The wall screen says HDMI 1 · NO SIGNAL.' }); break;
    case 'planning-board': ui.feedback({ kind: 'info', text: 'The team call board. Your calls show up here live.' }); break;
    case 'documents-manager': ui.feedback({ kind: 'info', text: 'Boss Richard’s papers. Better not.' }); break;
    case 'npc-colleague-a': talkTo('elena'); break;
    case 'manager': talkTo('richard'); break;
    case 'npc-colleague-b': talkTo('alex'); break;
    case 'npc-receptionist': case 'reception': talkTo('reception'); break;
    case 'npc-meilin': talkTo('meilin'); break;
    case 'npc-marcus': talkTo('marcus'); break;
    case 'telephone-reception': case 'telephone-manager': ui.feedback({ kind: 'info', text: 'Not your phone. Yours is on your desk (or press P).' }); break;
    default:
      if (/^workstation-/.test(id)) ui.feedback({ kind: 'info', text: id === 'workstation-1' ? 'Your desk: laptop, desk phone and Handbook.' : 'A teammate’s desk.' });
      else if (/^computer-/.test(id)) ui.feedback({ kind: 'info', text: 'Not your computer.' });
  }
}
office.on('interact', e => route(e.id));

// ── The day clock ────────────────────────────────────────────────────────
const PAUSE_KINDS = ['intro', 'resume', 'help', 'confirm', 'debrief'];
let lastRing = 0, lastSave = 0, lastTalk = 0;
function running() { return state.stage === 'day' && !document.hidden && !PAUSE_KINDS.some(k => ui.isOpen(k)); }
function advance(seconds) {
  now += seconds;
  const due = dueTimers({ ...state, t: now }, { inMeetingRoom: inMeetingRoom(office.getPlayerPosition()) });
  for (const id of due) act({ type: 'timer', id });
}
setInterval(() => {
  if (!running()) return;
  advance(0.25 * SPEED);
  const left = S.T.meeting - now;
  ui.setClock(left > 0 ? `Meeting in ${clock(left)}` : state.meeting.started ? 'Meeting · in progress' : `Meeting started ${clock(-left)} ago`, left < 120);
  if (state.incoming) {
    ui.setRinging(true);
    if (performance.now() - lastRing > 3000) { lastRing = performance.now(); sound.ring(); }
    if (!ui.isOpen('incoming') && (!ui.isOpen() || ui.isOpen('phone'))) devices.phone();
  } else ui.setRinging(false);
  if (performance.now() - lastSave > 3000) { lastSave = performance.now(); save(); }
  if (performance.now() - lastTalk > 500) { lastTalk = performance.now(); refreshTalk(); devices.update(); }
}, 250);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

function restart() { restarting = true; localStorage.removeItem(SAVE_KEY); location.replace(location.pathname + (SPEED !== 1 ? `?speed=${SPEED}` : '')); }

// ── Start ────────────────────────────────────────────────────────────────
office.ready.then(async () => {
  await world.setup();
  world.sync(state, null);
  if (state.laptop.location === 'carrying') office.teleport('desk');
  onChange(state);
  document.body.classList.add('is-ready');
  if (state.stage === 'intro') flows.intro();
  else if (state.stage === 'debrief') flows.debrief();
  else flows.resume();
});

// Test/debug hook (used by tools/sales-playthrough.mjs).
window.sales = {
  act, route, say, getState: () => state, getClock: () => now, ui, office, restart,
  advance(seconds) { for (let i = 0; i < seconds; i++) advance(1); },
  talkTarget: () => talkTarget(),
};
