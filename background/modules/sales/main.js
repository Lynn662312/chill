// Sales module entry: boots the shared office, restores saved progress,
// routes office interactions to the current stage and keeps HUD + 3D in sync.
//   Engine (engine.js)  — rules, transitions, rubric (pure, tested)
//   World  (world.js)   — 3D props, NPC casting, boards, sounds
//   UI     (ui.js/flows.js) — panels and HUD
import { createOfficeEnvironment } from '../../src/index.js';
import * as S from './scenario.js';
import { initialState, replay, apply, objectives, progress } from './engine.js';
import { createSalesWorld, createSound } from './world.js';
import { createUi, h } from './ui.js';
import { createFlows } from './flows.js';
import './sales.css';

const SAVE_KEY = 'careersim.sales.v1';
const params = new URLSearchParams(location.search);
if (params.has('fresh')) localStorage.removeItem(SAVE_KEY);

// ── State + persistence (event-sourced: we save the action log only) ─────────
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw?.scenario === S.SCENARIO_ID && raw.version === S.SCENARIO_VERSION && Array.isArray(raw.events)) return replay(raw.events);
  } catch { /* corrupt save → start fresh */ }
  return initialState();
}
let state = load();
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ scenario: S.SCENARIO_ID, version: S.SCENARIO_VERSION, events: state.events }));

// ── Boot the shared environment ──────────────────────────────────────────────
const container = document.getElementById('office');
const office = createOfficeEnvironment(container, {
  ui: { controlsGuide: false, toolbar: false },
  quality: params.get('quality') || 'auto',
  debug: params.has('debug'),
});
window.office = office;

const sound = createSound();
const world = createSalesWorld(office, { sound });
let cameraMode = 'follow';
office.on('camera', e => { cameraMode = e.mode; ui.setOverview(e.mode === 'overview'); });

const ui = createUi(document.getElementById('sales-ui'), {
  soundMuted: sound.muted,
  onGoTo: (target) => { if (cameraMode === 'overview') office.setCameraMode('follow'); office.walkTo(target, { interact: true }); focusCanvas(); },
  onHint: () => hint(),
  onToggleSound: () => { sound.setMuted(!sound.muted); ui.setSoundLabel(sound.muted); },
  onOverview: () => office.setCameraMode(cameraMode === 'overview' ? 'follow' : 'overview'),
  onReset: () => office.resetPlayer(),
});
const focusCanvas = () => office.renderer.domElement.focus({ preventScroll: true });
ui.onPanelChange(open => { office.setInputEnabled(!open); if (!open) focusCanvas(); });

// ── Actions → engine → save → feedback → world ──────────────────────────────
const XP = s => objectives(s).filter(o => o.status === 'done').length * 100
  + [...s.call.choices, ...s.openingAttempts, ...s.objectionAttempts, ...s.negotiationAttempts].filter(c => c.quality === 'good').length * 25;

function act(action, { quiet = false } = {}) {
  const prev = state;
  const r = apply(state, action);
  if (r.accepted) { state = r.state; save(); }
  if (r.feedback && !quiet) {
    ui.feedback(r.feedback);
    if (r.feedback.kind === 'coach' || r.feedback.kind === 'blocked') sound.coach();
  }
  if (state.stage !== prev.stage) onStageChange(prev.stage, state.stage);
  const gained = XP(state) - XP(prev);
  if (gained > 0) ui.xpPop(gained);
  refresh();
  return { ...r, state };
}

function onStageChange(from, to) {
  if (to !== 'debrief' && from !== 'intro') sound.success();
  if (from === 'arrival' && to === 'meeting') world.customerToMeetingRoom();
  if (to === 'celebrate') world.drawSlide('won', state);
  if (to === 'debrief') { world.ringBell(); confetti(); setTimeout(() => flows.debrief(), 1800); }
  if (from === 'intro') ui.feedback({ kind: 'info', text: 'Walk to Puan Aisyah’s glass office — follow the large glowing marker, or press “Walk there”.' }, 8000);
}

const TARGETS = [...new Set(S.stages.map(s => s.target).filter(Boolean))];
function refresh() {
  ui.renderMission(state, objectives(state), progress(state), XP(state));
  ui.setNotebook(state, learned(state));
  world.sync(state);
  const target = S.stages.find(s => s.id === state.stage)?.target;
  for (const id of TARGETS) if (office.getInteraction(id)) office.setInteractionState(id, id === target ? 'active' : 'default');
}

function learned(s) {
  return [
    stagePast(s, 'research') && S.briefing.learn, stagePast(s, 'call') && S.crm.learn, s.call.done && S.call.learn,
    s.plan && S.planLearn, s.objection && S.meeting.learn, s.discount && S.negotiation.learn, s.handoff && S.handoff.learn,
  ].filter(Boolean);
}
const order = ['intro', ...S.stages.map(s => s.id)];
const stagePast = (s, id) => order.indexOf(s.stage) >= order.indexOf(id);

function hint() {
  if (state.stage === 'intro' || state.stage === 'debrief' || ui.isOpen()) return;
  act({ type: 'hint', stage: state.stage }, { quiet: true });
  ui.feedback({ kind: 'coach', text: S.hints[state.stage] || 'Follow the objective at the top-left.' }, 10000);
}

function restart() { localStorage.removeItem(SAVE_KEY); location.replace(location.pathname); }

const flows = createFlows({ ui, act, getState: () => state, world, sound, onReplay: restart });

// ── Interaction routing: same hotspot, different meaning per stage ───────────
const say = (speaker, ...lines) => ui.dialogue({ speaker, lines });
const OFFSTAGE = {
  manager: () => say('manager', `Keep going! Right now: ${currentObjective()}`),
  'npc-receptionist': () => say('receptionist', state.handoff ? 'Congratulations on Kopi Kita! The bell is calling you.' : 'Hi! I’ll let you know as soon as your visitor arrives.'),
  'npc-colleague-a': () => { act({ type: 'hint', stage: state.stage }, { quiet: true }); say('colleague-a', S.hints[state.stage] || 'You’re doing great.'); },
  'npc-colleague-b': () => say('colleague-b', state.handoff ? 'Got your handoff — clear and complete. I’ll call Hafiz tomorrow to start setup.' : 'Hi, I’m Arun from Onboarding. When you close a deal, send me a handoff from the CRM — just what I need to set the seller up.'),
  'npc-colleague-c': () => say('colleague-c', 'Hi, Siti from Marketing! I run the 11.11 campaign. Sellers who go live before it get a big boost — useful if a customer cares about timing.'),
  'customer-hafiz': () => say('customer', state.stage === 'approval' ? 'Take your time — Nurul and I will wait here.' : 'Thank you for today!'),
  'telephone-1': () => ui.feedback({ kind: 'info', text: 'No calls right now.' }),
  'telephone-reception': () => ui.feedback({ kind: 'info', text: 'That’s Mei’s phone at reception.' }),
  'telephone-manager': () => ui.feedback({ kind: 'info', text: 'That’s Puan Aisyah’s phone — better not.' }),
  'planning-board': () => ui.feedback({ kind: 'info', text: `The team pipeline. Kopi Kita is in “${world.dealStage(state)}”.` }),
  'presentation-screen': () => ui.feedback({ kind: 'info', text: stagePast(state, 'meeting') ? 'The meeting is over — nice work.' : 'The meeting room is booked for your 3 pm with Kopi Kita.' }),
  'meeting-table': () => OFFSTAGE['presentation-screen'](),
  'deal-bell': () => ui.feedback({ kind: 'info', text: 'Tradition: you ring the bell when you close a deal. Not yet!' }),
  reception: () => OFFSTAGE['npc-receptionist'](),
  'documents-desk': () => playbook(),
  'documents-manager': () => ui.openPanel({ title: 'Discount policy', eyebrow: 'Sales team rules', size: 'sm',
    body: h('div', {}, h('ul', {}, h('li', {}, `Account executives may offer up to ${S.negotiation.authority.maxDiscount}% off the monthly fee for the first ${S.negotiation.authority.maxMonths} months.`),
      h('li', {}, 'Anything beyond that needs the Sales Manager’s approval before it is offered.'), h('li', {}, 'Never promise features, delivery times or prices we cannot deliver.'))) }),
  'documents-meeting': () => ui.openPanel({ title: 'Meeting agenda', eyebrow: 'Thursday 3 pm · Kopi Kita Roasters', size: 'sm',
    body: h('ol', {}, h('li', {}, 'Recap what we heard'), h('li', {}, 'Proposed plan and costs'), h('li', {}, 'Questions & concerns'), h('li', {}, 'Agree next steps')) }),
};

function playbook() {
  ui.openPanel({ title: 'Sales playbook', eyebrow: 'Your desk', size: 'md', className: 'sx-playbook',
    body: h('div', { class: 'sx-help-grid' },
      h('section', {}, h('h3', {}, '1 · Research'), h('p', {}, 'Read the CRM before you call. Look for needs and size, not trivia.')),
      h('section', {}, h('h3', {}, '2 · Discover'), h('p', {}, 'Ask open questions (how, what, who). Listen more than you talk.')),
      h('section', {}, h('h3', {}, '3 · Qualify — BANT'), h('p', {}, 'Budget · Authority · Need · Timeline. Each must be backed by something the customer said.')),
      h('section', {}, h('h3', {}, '4 · Recommend'), h('p', {}, 'Use the customer’s own numbers. Recommend the fit, not the biggest plan.')),
      h('section', {}, h('h3', {}, '5 · Handle objections'), h('p', {}, 'Acknowledge, then answer with value they care about. Never criticise competitors.')),
      h('section', {}, h('h3', {}, '6 · Close & hand off'), h('p', {}, 'Stay within your authority. Update the CRM and hand off only what the next team needs.'))) });
}

const currentObjective = () => S.stages.find(s => s.id === state.stage)?.objective || '';

function route(id) {
  if (ui.isOpen()) return;
  const st = state.stage;
  if (st === 'intro') { flows.intro(); return; }
  if (st === 'debrief') { flows.debrief(); return; }
  const on = (stage, fn) => st === stage && (fn(), true);
  const handled =
    (id === 'manager' && (on('briefing', flows.briefing) || on('approval', flows.approval))) ||
    (id === 'computer-1' && (on('research', () => flows.crm('research')) || on('handoff', () => flows.crm('handoff')) || (flows.crm('view'), true))) ||
    (id === 'telephone-1' && on('call', flows.phone)) ||
    (id === 'planning-board' && on('plan', flows.board)) ||
    (['reception', 'npc-receptionist', 'customer-hafiz'].includes(id) && on('arrival', flows.reception)) ||
    (['presentation-screen', 'meeting-table', 'customer-hafiz'].includes(id) && on('meeting', flows.meeting)) ||
    (id === 'deal-bell' && on('celebrate', () => act({ type: 'ring-bell' })));
  if (handled) return;
  if (OFFSTAGE[id]) { OFFSTAGE[id](); return; }
  if (/^workstation-1$/.test(id)) ui.feedback({ kind: 'info', text: 'Your desk. Use the computer for the CRM and the phone for calls.' });
  else if (/^workstation-/.test(id)) ui.feedback({ kind: 'info', text: 'A colleague’s desk.' });
  else if (/^computer-/.test(id)) ui.feedback({ kind: 'info', text: 'Not your computer — yours is at the desk by the meeting room.' });
}
office.on('interact', e => route(e.id));

// ── Little celebration (respects reduced motion) ─────────────────────────────
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = h('div', { class: 'sx-confetti', 'aria-hidden': 'true' });
  const colors = ['#f6d36b', '#2f8f7a', '#e07a5f', '#81b29a', '#3d5a80'];
  for (let i = 0; i < 80; i++) layer.append(h('i', { style: { left: Math.random() * 100 + '%', background: colors[i % 5], animationDelay: Math.random() * 0.6 + 's', transform: `rotate(${Math.random() * 360}deg)` } }));
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3500);
}

// ── Start ────────────────────────────────────────────────────────────────────
office.ready.then(async () => {
  await world.setup();
  if (stagePast(state, 'arrival') && !stagePast(state, 'handoff')) office.teleport('meetingRoom');
  refresh();
  const tick = t => { world.tick(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  document.body.classList.add('is-ready');
  if (state.stage === 'intro') flows.intro();
  else if (state.stage === 'debrief') flows.debrief();
  else flows.resume(restart);
});

// Test/debug hook (used by tools/sales-playthrough.mjs).
window.sales = { act, route, getState: () => state, objectives: () => objectives(state), ui, world, restart };
