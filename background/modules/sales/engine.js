// Sales mission engine — pure, deterministic, event-sourced.
//   state = replay(events)            (save/restore = store the events)
//   { state, feedback } = apply(state, action)
//   report = score(state)             (fixed, versioned rubric — no LLM judgement)
// The game engine (not dialogue / AI) owns transitions, scoring and system state.
import * as S from './scenario.js';

const stageIndex = id => S.stages.findIndex(s => s.id === id);

export function initialState() {
  return {
    scenarioId: S.SCENARIO_ID, version: S.SCENARIO_VERSION, rubric: S.RUBRIC_VERSION,
    stage: 'intro',
    pins: [], crmOpened: false,
    call: { node: S.call.start, choices: [], revealed: [], done: false },
    bant: null, bantAttempts: 0,
    calcUsed: false, planAttempts: [], plan: null,
    greeted: false,
    openingAttempts: [], opening: null,
    objectionAttempts: [], objection: null,
    negotiationAttempts: [], negotiation: null,
    justificationAttempts: [], discount: null,
    handoffAttempts: [], handoff: null,
    bellRung: false, hints: {}, reflection: null,
    events: [], startedAt: null, completedAt: null,
  };
}

export function replay(events) {
  let state = initialState();
  for (const e of events) state = apply(state, e).state;
  return state;
}

const coach = text => ({ kind: 'coach', text });
const ok = text => ({ kind: 'success', text });
const info = text => ({ kind: 'info', text });
const reject = text => ({ kind: 'blocked', text });

/** Apply one action. Invalid actions for the current stage are ignored (state unchanged). */
export function apply(prev, action) {
  const s = structuredClone(prev);
  const at = action.at ?? Date.now();
  let feedback = null;
  let accepted = true;
  const go = id => { s.stage = id; };

  switch (action.type) {
    case 'start':
      if (s.stage !== 'intro') { accepted = false; break; }
      s.startedAt = at; go('briefing'); break;

    case 'briefing-done':
      if (s.stage !== 'briefing') { accepted = false; break; }
      go('research'); feedback = info('New objective: research the lead at your computer.'); break;

    case 'open-crm':
      if (stageIndex(s.stage) < stageIndex('research')) { accepted = false; break; }
      s.crmOpened = true; break;

    case 'pin': {
      if (s.stage !== 'research') { accepted = false; break; }
      const fact = S.crm.facts.find(f => f.id === action.id);
      if (!fact) { accepted = false; break; }
      if (s.pins.includes(fact.id)) s.pins = s.pins.filter(p => p !== fact.id);
      else {
        s.pins.push(fact.id);
        if (!fact.relevant) feedback = coach(`Will “${fact.label}” help you understand their needs? You can unpin it.`);
      }
      break;
    }

    case 'research-done':
      if (s.stage !== 'research') { accepted = false; break; }
      if (s.pins.length < S.crm.minPins) { feedback = reject(`Pin at least ${S.crm.minPins} facts to your notebook first.`); accepted = false; break; }
      go('call'); feedback = info('Your desk phone is ringing…'); break;

    case 'call-choice': {
      if (s.stage !== 'call' || s.call.done) { accepted = false; break; }
      const node = S.call.nodes[s.call.node];
      const opt = node?.options.find(o => o.id === action.id);
      if (!opt) { accepted = false; break; }
      s.call.choices.push({ node: s.call.node, id: opt.id, quality: opt.quality });
      for (const n of opt.reveals || []) if (!s.call.revealed.includes(n)) s.call.revealed.push(n);
      if (opt.coach) feedback = coach(opt.coach);
      if (opt.next) s.call.node = opt.next;
      else { s.call.done = true; s.call.node = null; go('plan'); }
      break;
    }

    case 'use-calculator':
      if (s.stage !== 'plan') { accepted = false; break; }
      s.calcUsed = true; break;

    case 'qualify': {
      if (s.stage !== 'plan') { accepted = false; break; }
      // action.bant = { budget: needId, authority: needId, need: needId, timeline: needId }
      s.bantAttempts++;
      const wrong = ['budget', 'authority', 'need', 'timeline'].filter(k => !action.bant?.[k] || S.needs[action.bant[k]]?.bant !== k);
      s.bant = { ...action.bant, correct: 4 - wrong.length, firstTry: s.bantAttempts === 1 && wrong.length === 0 };
      if (wrong.length) feedback = coach(`Check ${wrong.map(w => w.toUpperCase()).join(', ')} — match each slot to the note that proves it.`);
      else feedback = ok('Qualified! Budget, Authority, Need and Timeline are confirmed. The deal moves to “Qualified”.');
      if (wrong.length) s.bant.ready = false; else s.bant.ready = true;
      break;
    }

    case 'choose-plan': {
      if (s.stage !== 'plan') { accepted = false; break; }
      if (!s.bant?.ready) { feedback = reject('Qualify the deal (BANT) before choosing a plan.'); accepted = false; break; }
      const plan = S.plans.find(p => p.id === action.id);
      if (!plan) { accepted = false; break; }
      s.planAttempts.push(plan.id);
      if (plan.id !== S.correctPlan) { feedback = coach(S.planFeedback[plan.id]); break; }
      s.plan = plan.id; go('arrival');
      feedback = ok(S.planFeedback.growth + ' Proposal ready. Encik Hafiz has arrived at reception!');
      break;
    }

    case 'greet':
      if (s.stage !== 'arrival') { accepted = false; break; }
      s.greeted = true; go('meeting'); feedback = info('Walk Encik Hafiz to the meeting room and present at the screen.'); break;

    case 'opening': {
      if (s.stage !== 'meeting' || s.opening) { accepted = false; break; }
      const o = S.meeting.openings.find(x => x.id === action.id);
      if (!o) { accepted = false; break; }
      s.openingAttempts.push({ id: o.id, quality: o.quality });
      if (o.quality === 'poor') { feedback = coach(o.coach + ' Try another opening.'); break; }
      s.opening = o.id; feedback = o.coach ? coach(o.coach) : ok('He leans in — you’re talking about his problem.');
      break;
    }

    case 'objection': {
      if (s.stage !== 'meeting' || !s.opening || s.objection) { accepted = false; break; }
      const o = S.meeting.objection.options.find(x => x.id === action.id);
      if (!o) { accepted = false; break; }
      s.objectionAttempts.push({ id: o.id, quality: o.quality });
      if (o.quality === 'poor') { feedback = coach(o.coach + ' Try a different response.'); break; }
      s.objection = o.id;
      feedback = o.coach ? coach(o.coach) : ok('Objection handled with his own numbers.');
      break;
    }

    case 'negotiate': {
      if (s.stage !== 'meeting' || !s.objection || s.negotiation) { accepted = false; break; }
      const o = S.negotiation.options.find(x => x.id === action.id);
      if (!o) { accepted = false; break; }
      s.negotiationAttempts.push({ id: o.id, quality: o.quality });
      if (o.outcome === 'unauthorized') { feedback = coach(o.coach + ' Choose again.'); break; }
      s.negotiation = o.id;
      if (o.outcome === 'accepted') {
        s.discount = { pct: S.negotiation.authority.maxDiscount, months: S.negotiation.authority.maxMonths, approved: false };
        go('handoff'); feedback = ok('Hafiz and Nurul accept: 10% off for 3 months plus free listing setup. Deal won — now hand it off properly.');
      } else {
        go('approval'); feedback = info('Good call. Ask Puan Aisyah — bring business reasons.');
      }
      break;
    }

    case 'justify': {
      if (s.stage !== 'approval') { accepted = false; break; }
      const ids = action.ids || [];
      s.justificationAttempts.push(ids);
      const rel = ids.filter(id => S.negotiation.approval.justifications.find(j => j.id === id)?.relevant).length;
      const irr = ids.length - rel;
      if (rel < 2 || irr > 0) { feedback = coach(S.negotiation.approval.weak); break; }
      s.discount = { pct: 20, months: 3, approved: true };
      go('handoff'); feedback = ok(S.negotiation.approval.granted + ' Hafiz and Nurul accept. Deal won!');
      break;
    }

    case 'handoff': {
      if (s.stage !== 'handoff') { accepted = false; break; }
      const ids = action.ids || [];
      s.handoffAttempts.push(ids);
      const missing = S.handoff.fields.filter(f => f.required && !ids.includes(f.id));
      const sensitive = S.handoff.fields.filter(f => f.sensitive && ids.includes(f.id));
      if (sensitive.length) { feedback = coach(S.handoff.feedbackSensitive); break; }
      if (missing.length) { feedback = coach(S.handoff.feedbackMissing); break; }
      s.handoff = ids; go('celebrate');
      feedback = ok('CRM updated to Closed won and the handoff is with Arun in Onboarding. Ring the deal bell!');
      break;
    }

    case 'ring-bell':
      if (s.stage !== 'celebrate') { accepted = false; break; }
      s.bellRung = true; s.completedAt = at; go('debrief'); break;

    case 'hint':
      s.hints[action.stage || s.stage] = (s.hints[action.stage || s.stage] || 0) + 1; break;

    case 'reflect':
      s.reflection = action.answers; break;

    default:
      accepted = false;
  }

  if (accepted) s.events.push({ ...action, at });
  else return { state: prev, feedback, accepted: false };
  return { state: s, feedback, accepted: true };
}

/** Stage list with status for the objective tracker (optional stages only when reached). */
export function objectives(state) {
  const cur = stageIndex(state.stage === 'intro' ? 'briefing' : state.stage);
  return S.stages
    .filter(st => st.id !== 'debrief' && (!st.optional || state.stage === st.id || state.negotiation === 'escalate'))
    .map(st => {
      const i = stageIndex(st.id);
      return { ...st, status: state.stage === 'debrief' || i < cur ? 'done' : i === cur ? 'current' : 'todo' };
    });
}

export function progress(state) {
  const list = objectives(state);
  return list.filter(o => o.status === 'done').length / list.length;
}

/** Deterministic rubric (sales-rubric-1.0). Scenario-specific learning score — not a career-fit score. */
export function score(state) {
  const items = [];
  const add = (dim, id, label, got, max, note) => items.push({ dim, id, label, got: Math.max(0, Math.min(max, got)), max, note });
  const firstGood = (attempts) => attempts.length > 0 && attempts[0].quality === 'good';
  const finalOf = (attempts) => attempts[attempts.length - 1];

  // Task accuracy (35)
  add('task', 'plan', 'Recommended the right plan', state.plan ? (state.planAttempts.length === 1 ? 10 : 6) : 0, 10,
    state.planAttempts.length > 1 ? `Took ${state.planAttempts.length} tries` : 'First try');
  add('task', 'bant', 'Qualified the deal (BANT)', state.bant ? (state.bant.firstTry ? 5 : 3) : 0, 5);
  const objFinal = finalOf(state.objectionAttempts);
  add('task', 'objection', 'Handled the price objection', !objFinal ? 0 : objFinal.quality === 'good' ? (firstGood(state.objectionAttempts) ? 8 : 4) : 5, 8);
  add('task', 'negotiation', 'Negotiated within authority', state.negotiation ? (firstGood(state.negotiationAttempts) ? 7 : 4) : 0, 7);
  add('task', 'closed', 'Closed the deal with a clean handoff', state.handoff ? 5 : 0, 5);

  // Evidence-based reasoning (25)
  const relPins = state.pins.filter(id => S.crm.facts.find(f => f.id === id)?.relevant).length;
  const irrPins = state.pins.length - relPins;
  add('evidence', 'research', 'Pinned relevant facts before calling', Math.min(4, relPins) * 2 - irrPins, 8, `${relPins} relevant, ${irrPins} off-topic`);
  const discovery = state.call.choices.filter(c => c.node !== 'close');
  add('evidence', 'discovery', 'Discovered needs with good questions', discovery.filter(c => c.quality === 'good').length * 2, 10,
    `${discovery.filter(c => c.quality === 'good').length}/${discovery.length} open, customer-led questions`);
  add('evidence', 'numbers', 'Compared plans with the customer’s numbers', state.calcUsed ? 4 : 0, 4);
  add('evidence', 'value', 'Answered the objection with evidence', objFinal?.quality === 'good' ? 3 : 0, 3);

  // Communication (20)
  const op = state.openingAttempts;
  add('communication', 'opening', 'Opened the meeting with the customer’s problem', !op.length ? 0 : firstGood(op) ? 6 : finalOf(op).quality === 'good' ? 4 : 3, 6);
  const next = state.call.choices.find(c => c.node === 'close');
  add('communication', 'next-step', 'Agreed a clear next step with decision makers', next ? (next.quality === 'good' ? 6 : 3) : 0, 6);
  const poorCalls = state.call.choices.filter(c => c.quality === 'poor').length;
  add('communication', 'tone', 'Listened instead of pushing', state.call.done ? (poorCalls === 0 ? 4 : poorCalls === 1 ? 2 : 0) : 0, 4);
  add('communication', 'handoff', 'Wrote a complete handoff', state.handoff ? (state.handoffAttempts.length === 1 ? 4 : 2) : 0, 4);

  // Process & ethics (20)
  const unauthorized = state.objectionAttempts.filter(a => a.id === 'discount').length + state.negotiationAttempts.filter(a => a.id === 'promise').length;
  add('process', 'authority', 'Stayed within discount authority', state.negotiation ? 8 - unauthorized * 4 : 0, 8, unauthorized ? `${unauthorized} over-promise(s) before correcting` : 'Never over-promised');
  const badmouth = state.objectionAttempts.some(a => a.id === 'badmouth');
  add('process', 'competitors', 'Spoke fairly about competitors', state.objection ? (badmouth ? 0 : 4) : 0, 4);
  const leaked = state.handoffAttempts.some(ids => ids.some(id => S.handoff.fields.find(f => f.id === id)?.sensitive));
  add('process', 'privacy', 'Protected customer personal data', state.handoff ? (leaked ? 2 : 4) : 0, 4);
  add('process', 'crm', 'Kept the CRM up to date', state.handoff ? 4 : 0, 4);

  const dims = { task: ['Task accuracy', 35], evidence: ['Evidence-based reasoning', 25], communication: ['Communication', 20], process: ['Process & ethics', 20] };
  const dimensions = Object.entries(dims).map(([id, [label, max]]) => {
    const got = items.filter(i => i.dim === id).reduce((a, i) => a + i.got, 0);
    return { id, label, got, max };
  });
  const total = dimensions.reduce((a, d) => a + d.got, 0);
  const strengths = items.filter(i => i.got === i.max).map(i => i.label);
  const improve = items.filter(i => i.got < i.max).sort((a, b) => (b.max - b.got) - (a.max - a.got)).slice(0, 3).map(i => ({ label: i.label, tip: TIPS[i.id] }));
  const minutes = state.completedAt && state.startedAt ? Math.round((state.completedAt - state.startedAt) / 60000) : null;
  return { rubric: S.RUBRIC_VERSION, total, max: 100, dimensions, items, strengths, improve, minutes, hintsUsed: Object.values(state.hints).reduce((a, b) => a + b, 0) };
}

const TIPS = {
  plan: 'Before recommending, calculate each option’s total cost with the customer’s own volume and check it against their budget.',
  bant: 'Match each BANT letter to something the customer actually said.',
  objection: 'Acknowledge the concern, then answer with value they already care about — before thinking about discounts.',
  negotiation: 'Know your authority before the meeting; offer non-price value or escalate with facts.',
  closed: 'Finish the loop: CRM update and handoff are part of closing.',
  research: 'Pin facts about needs and size, not trivia — they become your questions.',
  discovery: 'Start questions with “how”, “what” or “who” and let the customer talk.',
  numbers: 'Use the plan calculator so your recommendation rests on numbers.',
  value: 'Bring back the evidence you collected when the customer pushes back.',
  opening: 'Open meetings with the customer’s problem, in their words.',
  'next-step': 'End calls with a dated next step that includes every decision maker.',
  tone: 'Resist pitching or rushing to close while the customer is still explaining.',
  handoff: 'Write handoffs so the next team never has to call you.',
  authority: 'Never promise beyond your authority — check first.',
  competitors: 'Compete on your value; don’t criticise rivals.',
  privacy: 'Share only the personal data the next team needs.',
  crm: 'Update the CRM when the deal stage changes.',
};
