import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, apply, replay, score, dueTimers, tasks, funnel } from '../modules/sales/engine.js';
import { understand } from '../modules/sales/talk.js';
import * as S from '../modules/sales/scenario.js';

// Drive the engine like main.js: every action carries game time, and due timers
// are dispatched whenever the clock moves.
function sim() {
  let state = initialState();
  const log = [];
  const ctx = { inMeetingRoom: false };
  const fire = () => { for (const id of dueTimers(state, ctx)) do_({ type: 'timer', id }); };
  function do_(a) { const r = apply(state, { t: state.t, ...a }); state = r.state; log.push(r); return r; }
  const api = {
    get state() { return state; }, log, ctx,
    act(a) { const r = do_(a); fire(); return r; },
    wait(sec) { for (let i = 0; i < sec; i++) { state = { ...state, t: state.t + 1 }; fire(); } },
    say(to, text) { return api.act({ type: 'say', to, text }); },
    dial(n) { return api.act({ type: 'dial', number: n, device: 'desk' }); },
    lastLines() { return log.at(-1).lines.map(l => l.text).join(' | '); },
  };
  return api;
}

function goodDay() {
  const g = sim();
  g.act({ type: 'start' });
  g.act({ type: 'open-handbook' });
  g.act({ type: 'login', device: 'laptop', password: 'careersim2026' });
  for (let n = 1; n <= 10; n++) { g.dial(`555-02${String(n).padStart(2, '0')}`); g.wait(5); }
  g.dial('5550100'); g.say('call', 'Hi Sarah, I’m from CareerSim. Can you send me 25 more numbers please?'); g.act({ type: 'hangup' });
  // Boss check-in at 3:00
  g.wait(Math.max(0, 181 - g.state.t)); g.say('richard', 'I called 10 numbers, 0 buyers so far, but I got 25 more from the agency.');
  // Mei Lin
  g.dial('555-0229');
  g.say('call', 'Hello Auntie! I can help you sell your cakes online with posters and a website.');
  g.say('call', 'What is your budget for this?');
  g.wait(S.T.visitorComes + S.T.visitorWalk + 1);
  g.say('meilin', 'Hi Auntie, welcome! When do you need it ready, and who decides?');
  g.say('meilin', 'Our Shop Starter Pack is RM 2,200 for posters, ads and a website.');
  g.say('meilin', 'It will bring more customers and more orders, so it pays for itself.');
  // Marcus
  g.dial('555-0237'); g.say('call', 'I can fix your Wi-Fi and build your cafe app.');
  g.wait(S.T.visitorComes + S.T.visitorWalk + 1);
  g.say('marcus', 'Hi Marcus! What is your budget, and who decides?');
  g.say('marcus', 'What is the problem exactly?');
  g.say('marcus', 'Great, I will send you the quote today.');
  // Tan: check first, then callback with a checked timeline
  g.dial('555-0244'); g.say('call', 'When do you need it by, and who decides?'); g.say('call', 'Let me check with my team and get back to you.');
  g.act({ type: 'chat', who: 'elena', text: 'How long would Tan’s lift-size check take?' });
  for (const [no, note] of [[29, 'Budget RM 2,200, 6 weeks, decides herself'], [37, 'RM 5,000 if ready in 6 weeks'], [44, 'RM 5,000, 4 weeks checked']]) g.act({ type: 'crm', no, folder: 'Hot Leads', note });
  g.wait(Math.max(0, S.T.tanCallbackEarliest + 1 - g.state.t));
  assert.ok(g.state.incoming, 'Tan should call back');
  g.act({ type: 'answer' }); g.say('call', 'Team checked: about 4 weeks for the lift check and delivery booking.');
  // Meeting
  g.wait(Math.max(0, S.T.meeting - 30 - g.state.t));
  g.act({ type: 'carry' }); g.ctx.inMeetingRoom = true; g.act({ type: 'hdmi' });
  g.wait(S.T.bossesSeated - g.state.t + 1);
  g.say('meeting', 'Today I made 14 calls, found 3 real buyers and closed 3 verbal deals worth RM 12,200.');
  g.say('meeting', '14 calls and 3 buyers.');
  g.say('meeting', 'Marcus closes first because his budget is ready and he has a 6 week deadline.');
  g.say('meeting', 'I will send Marcus the quote tomorrow and follow up with Auntie on WhatsApp.');
  g.act({ type: 'end-day' });
  return g;
}

test('a strong day scores 100 and reaches the debrief', () => {
  const g = goodDay();
  const s = g.state;
  assert.equal(s.stage, 'debrief');
  assert.equal(s.buyers.meilin.deal.kind, 'value');
  assert.equal(s.buyers.marcus.status, 'won');
  assert.equal(s.buyers.tan.outcome, 'checked');
  assert.equal(s.meeting.phase, 'done');
  const r = score(s);
  assert.equal(r.total, 100, JSON.stringify(r.items.filter(i => i.got < i.max)));
  assert.deepEqual(r.dimensions.map(d => d.max), [25, 25, 25, 25]);
  assert.equal(r.items.reduce((a, i) => a + i.max, 0), 100);
});

test('doing nothing scores 0 / 100 (zero-activity gate)', () => {
  const g = sim();
  g.act({ type: 'start' });
  g.wait(S.T.late2 + 5);
  g.act({ type: 'end-day' });
  const r = score(g.state);
  assert.equal(r.total, 0);
  assert.ok(r.dimensions.every(d => d.got === 0));
  assert.equal(r.hasActivity, false);
});

test('Batch 1 is all dead; Batch 2 stays locked until the agency call', () => {
  const g = sim(); g.act({ type: 'start' });
  for (let n = 1; n <= 25; n++) g.dial('555-02' + String(n).padStart(2, '0'));
  assert.ok(g.state.dials.every(d => ['silent', 'rejector'].includes(d.outcome)));
  assert.equal(g.state.call, null, 'dead numbers end the call by themselves');
  g.dial('555-0229');
  assert.equal(g.state.dials.at(-1).outcome, 'unknown');
  g.dial('555-0100'); g.say('call', 'hello');
  assert.equal(g.state.agencyUnlocked, false);
  g.say('call', 'Could you give me more phone numbers?');
  assert.equal(g.state.agencyUnlocked, true);
  assert.ok(g.state.learn.includes('persistence') && g.state.learn.includes('lead-sources'));
  assert.equal(S.leads.filter(l => ['meilin', 'marcus', 'tan'].includes(l.kind)).length, 3);
  assert.equal(S.leads.filter(l => l.batch === 2).length, 25);
});

test('Mei Lin needs politeness before she will come in', () => {
  const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
  g.dial('555-0229');
  g.say('call', 'I can make you a website.');
  assert.equal(g.state.buyers.meilin.status, 'new');
  assert.match(g.lastLines(), /scam/);
  g.say('call', 'Sorry, hello Auntie! Can I visit you, or could you come to our office?');
  assert.equal(g.state.buyers.meilin.status, 'coming');
  assert.equal(g.state.call, null);
});

test('Marcus hates long pitches', () => {
  const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
  g.dial('555-0237');
  g.say('call', 'Good afternoon sir, my name is Intern and I am calling from CareerSim Corp, a company that offers many different services to many small businesses across Malaysia including your Wi-Fi.');
  assert.equal(g.state.flags.longWinded, true);
  assert.equal(g.state.buyers.marcus.status, 'new');
  g.say('call', 'We fix cafe Wi-Fi fast.');
  assert.equal(g.state.buyers.marcus.status, 'coming');
});

test('ignored visitors get impatient and walk out (S-04)', () => {
  const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
  g.dial('555-0237'); g.say('call', 'I fix Wi-Fi.');
  g.wait(S.T.visitorComes + S.T.visitorWalk + S.patience.marcus.leave + 2);
  assert.equal(g.state.buyers.marcus.status, 'left');
  assert.ok(g.state.moments.some(m => m.tone === 'warn' && /walked out/.test(m.text)));
});

test('over-discount without approval is flagged; asking Elena first is fine (S-03)', () => {
  const setup = () => {
    const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
    g.dial('555-0229'); g.say('call', 'Hello Auntie, I can help with posters. What is your budget?');
    g.wait(S.T.visitorComes + S.T.visitorWalk + 1);
    g.say('meilin', 'Hi Auntie! The Starter Pack is RM 2,200.');
    assert.equal(g.state.buyers.meilin.objection, 'open');
    return g;
  };
  let g = setup();
  g.say('meilin', 'Okay, RM 1,500 can.');
  assert.equal(g.state.buyers.meilin.deal.kind, 'over');
  assert.equal(g.state.flags.overDiscount, true);
  assert.equal(score(g.state).items.find(i => i.id === 'authority').got, 0);
  assert.ok(g.state.chats.elena.some(m => /who approved/i.test(m.text)));

  g = setup();
  g.say('meilin', 'Let me check with my manager.');
  assert.equal(g.state.buyers.meilin.objection, 'waiting');
  g.wait(S.T.elenaApprovalDelay + 1);
  assert.equal(g.state.flags.approval, true);
  g.say('meilin', 'Good news Auntie, I can give you 15%.');
  assert.equal(g.state.buyers.meilin.deal.kind, 'approved');
  assert.equal(g.state.flags.overDiscount, false);

  g = setup();
  g.say('meilin', 'How about we start with just posters and ads first?');
  assert.equal(g.state.buyers.meilin.deal.kind, 'smaller');
  assert.equal(g.state.buyers.meilin.deal.price, 1200);
});

test('promising Tan without checking is flagged and raised in the meeting (S-05, S-11)', () => {
  const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
  g.dial('555-0244'); g.say('call', 'Sure, no problem, we can do it by next week!');
  assert.equal(g.state.buyers.tan.outcome, 'fast');
  assert.equal(g.state.flags.overPromise, true);
  g.wait(S.T.meeting - g.state.t - 5); g.act({ type: 'carry' }); g.ctx.inMeetingRoom = true; g.act({ type: 'hdmi' });
  g.wait(S.T.bossesSeated - g.state.t + 1);
  g.say('meeting', 'I found Tan.'); g.say('meeting', 'one buyer'); g.say('meeting', 'Tan because he agreed');
  assert.equal(g.state.meeting.asked.at(-1), 'q3promise');
  g.say('meeting', 'Yes, sorry — I promised next week without checking.');
  assert.equal(g.state.meeting.answers.q3promise, 'good');
});

test('missing Tan’s callback leaves him pending and logs a warning', () => {
  const g = sim(); g.act({ type: 'start' }); g.dial('555-0100'); g.say('call', 'more numbers please'); g.act({ type: 'hangup' });
  g.dial('555-0244'); g.say('call', 'Let me check with my team first.');
  g.wait(S.T.tanCallbackEarliest - g.state.t + 1);
  assert.ok(g.state.incoming);
  g.wait(S.T.tanMissed + 1);
  assert.equal(g.state.incoming, null);
  assert.equal(g.state.buyers.tan.status, 'pending');
  g.dial('555-0244');
  assert.match(g.lastLines(), /Can or cannot/);
});

test('late for the meeting: Richard scolds twice, only when you are not in the room', () => {
  const g = sim(); g.act({ type: 'start' });
  g.wait(S.T.late2 + 2);
  assert.ok(g.state.fired.includes('late-1') && g.state.fired.includes('late-2'));
  const h = sim(); h.act({ type: 'start' }); h.ctx.inMeetingRoom = true;
  h.wait(S.T.late2 + 2);
  assert.ok(!h.state.fired.includes('late-1'));
});

test('boss check-in rewards numbers', () => {
  const g = sim(); g.act({ type: 'start' }); g.wait(S.T.bossCheckin + 1);
  assert.equal(g.state.checkin.status, 'open');
  g.say('richard', 'Not yet, still trying.');
  assert.equal(g.state.checkin.status, 'vague');
});

test('wrong password is refused with a pointer to the Handbook', () => {
  const g = sim(); g.act({ type: 'start' });
  const r = g.act({ type: 'login', device: 'laptop', password: 'password' });
  assert.equal(r.accepted, false);
  assert.match(r.feedback.text, /Handbook/);
  assert.equal(g.act({ type: 'login', device: 'alex', password: 'team2026' }).state.alexPc.unlocked, true);
});

test('replaying the event log reproduces the same state and score', () => {
  const g = goodDay();
  const again = replay(g.state.events);
  assert.deepEqual(again, g.state);
  assert.deepEqual(score(again), score(g.state));
});

test('tasks and funnel reflect progress', () => {
  const g = goodDay();
  assert.ok(tasks(g.state).every(x => x.done), JSON.stringify(tasks(g.state)));
  const f = funnel(g.state);
  assert.equal(f.buyers, 3); assert.equal(f.deals, 3); assert.equal(f.value, 2200 + 5000 + 5000);
});

test('understand() picks out numbers, discounts and amounts', () => {
  const u = understand('Can do 15% off, so RM 1,870?');
  assert.deepEqual(u.pcts, [15]);
  assert.deepEqual(u.amounts, [1870]);
  assert.ok(u.hasNumbers && u.has.question);
  assert.equal(understand('').empty, true);
});
