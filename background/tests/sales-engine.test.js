import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, apply, replay, score, objectives } from '../modules/sales/engine.js';
import * as S from '../modules/sales/scenario.js';

let t = 1_000_000;
function run(actions, state = initialState()) {
  const log = [];
  for (const a of actions) { const r = apply(state, { ...a, at: (t += 30_000) }); state = r.state; log.push(r); }
  return { state, log };
}
const BANT = { budget: 'budget', authority: 'authority', need: 'orders', timeline: 'timeline' };
const perfect = [
  { type: 'start' }, { type: 'briefing-done' }, { type: 'open-crm' },
  { type: 'pin', id: 'channels' }, { type: 'pin', id: 'volume' }, { type: 'pin', id: 'reach' }, { type: 'pin', id: 'followers' },
  { type: 'research-done' },
  ...['open-good', 'growth-good', 'budget-good', 'auth-good', 'time-good', 'next-good'].map(id => ({ type: 'call-choice', id })),
  { type: 'use-calculator' }, { type: 'qualify', bant: BANT }, { type: 'choose-plan', id: 'growth' },
  { type: 'greet' }, { type: 'opening', id: 'problem' }, { type: 'objection', id: 'value' }, { type: 'negotiate', id: 'within' },
  { type: 'handoff', ids: ['plan', 'terms', 'needs', 'contacts', 'golive'] }, { type: 'ring-bell' },
];

test('a perfect run scores 100 and reaches the debrief', () => {
  const { state } = run(perfect);
  assert.equal(state.stage, 'debrief');
  const r = score(state);
  assert.equal(r.total, 100, JSON.stringify(r.items.filter(i => i.got < i.max)));
  assert.deepEqual(r.dimensions.map(d => d.max), [35, 25, 20, 20]);
  assert.equal(r.improve.length, 0);
});

test('rubric weights add up to 100', () => {
  const r = score(run(perfect).state);
  assert.equal(r.items.reduce((a, i) => a + i.max, 0), 100);
});

test('stage gating: actions out of order are rejected', () => {
  let s = initialState();
  assert.equal(apply(s, { type: 'choose-plan', id: 'growth' }).accepted, false);
  s = run([{ type: 'start' }, { type: 'briefing-done' }]).state;
  const r = apply(s, { type: 'research-done' });
  assert.equal(r.accepted, false, 'needs 3 pins');
  assert.equal(r.feedback.kind, 'blocked');
});

test('wrong plan gives specific feedback and a safe retry', () => {
  const upto = perfect.slice(0, perfect.findIndex(a => a.type === 'choose-plan'));
  const { state, log } = run([...upto, { type: 'choose-plan', id: 'pro' }]);
  assert.equal(state.stage, 'plan');
  assert.match(log.at(-1).feedback.text, /RM499/);
  const next = apply(state, { type: 'choose-plan', id: 'growth' });
  assert.equal(next.state.stage, 'arrival');
});

test('over-promising is coached, retried and costs process points', () => {
  const i = perfect.findIndex(a => a.type === 'negotiate');
  const actions = [...perfect.slice(0, i), { type: 'negotiate', id: 'promise' }, ...perfect.slice(i)];
  const { state } = run(actions);
  const r = score(state);
  assert.equal(state.stage, 'debrief');
  assert.equal(r.items.find(x => x.id === 'authority').got, 4);
  assert.ok(r.total < 100);
  assert.ok(r.improve.some(x => x.label.includes('authority')));
});

test('escalation path: weak reasons are refused, business reasons approved', () => {
  const i = perfect.findIndex(a => a.type === 'negotiate');
  let { state } = run([...perfect.slice(0, i), { type: 'negotiate', id: 'escalate' }]);
  assert.equal(state.stage, 'approval');
  assert.ok(objectives(state).some(o => o.id === 'approval' && o.status === 'current'));
  state = apply(state, { type: 'justify', ids: ['friendly', 'quota'] }).state;
  assert.equal(state.stage, 'approval');
  state = apply(state, { type: 'justify', ids: ['volume', 'timeline', 'fit'] }).state;
  assert.equal(state.stage, 'handoff');
  assert.deepEqual(state.discount, { pct: 20, months: 3, approved: true });
});

test('handoff blocks personal data and missing fields', () => {
  const i = perfect.findIndex(a => a.type === 'handoff');
  let { state } = run(perfect.slice(0, i));
  let r = apply(state, { type: 'handoff', ids: ['plan', 'terms', 'needs', 'contacts', 'golive', 'ic'] });
  assert.equal(r.state.stage, 'handoff');
  assert.match(r.feedback.text, /personal/i);
  r = apply(r.state, { type: 'handoff', ids: ['plan'] });
  assert.equal(r.state.stage, 'handoff');
  r = apply(r.state, { type: 'handoff', ids: ['plan', 'terms', 'needs', 'contacts', 'golive'] });
  assert.equal(r.state.stage, 'celebrate');
  assert.equal(score(r.state).items.find(x => x.id === 'privacy').got, 2);
});

test('replaying the event log reproduces the same state and score', () => {
  const { state } = run([...perfect.slice(0, 12), { type: 'call-choice', id: 'x-invalid' }, ...perfect.slice(12)]);
  const again = replay(state.events);
  assert.deepEqual(again, state);
  assert.deepEqual(score(again), score(state));
});

test('plan maths in the scenario favour Growth for this customer', () => {
  const gmv = S.customerNumbers.orders * S.customerNumbers.aov;
  const cost = p => p.fixed + p.commission * gmv;
  const [starter, growth, pro] = S.plans.map(cost);
  assert.ok(growth < starter && growth < pro);
  assert.ok(S.plans.find(p => p.id === 'growth').fixed <= 200);
});

test('every call path ends the call and reveals all five needs', () => {
  // walk all combinations of choices through the node graph
  function walk(nodeId, revealed) {
    if (!nodeId) return [revealed];
    return S.call.nodes[nodeId].options.flatMap(o => walk(o.next, new Set([...revealed, ...(o.reveals || [])])));
  }
  for (const r of walk(S.call.start, new Set())) assert.equal(r.size, Object.keys(S.needs).length);
});
