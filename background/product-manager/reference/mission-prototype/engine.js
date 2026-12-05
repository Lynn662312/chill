export const VERSION = 'pm-1.0';
export const objectives = ['Meet your manager', 'Understand the problem', 'Choose a sprint focus', 'Define success', 'Share your decision'];
export const stations = [
  { id: 'manager', number: '01', name: 'Morning briefing', place: 'Meeting room', person: 'Aisha · Head of Product', x: -5.2, z: -3.7, color: '#e5a563' },
  { id: 'research', number: '02', name: 'Customer discovery', place: 'Research corner', person: 'Mei · Customer Experience', x: -5.3, z: 2.8, color: '#b9a1db' },
  { id: 'analytics', number: '03', name: 'Product analytics', place: 'Your workstation', person: 'Arun · Data Analyst', x: 0, z: 0.3, color: '#7cbab1' },
  { id: 'roadmap', number: '04', name: 'Sprint planning', place: 'Team whiteboard', person: 'Daniel · Engineering Lead', x: 4.7, z: -3.8, color: '#e1bb60' },
  { id: 'launch', number: '05', name: 'Decision & handoff', place: 'Collaboration table', person: 'Your product team', x: 5, z: 2.8, color: '#86a8ce' },
];
export const backlog = [
  { id: 'status', title: 'Clear payment confirmation', effort: 3, reach: 186, impact: 'High', detail: 'Make paid, pending and failed states clear; prevent repeat-payment prompts.' },
  { id: 'tracking', title: 'Delivery tracking refresh', effort: 5, reach: 95, impact: 'Medium', detail: 'A clearer timeline for orders already on their way.' },
  { id: 'loyalty', title: 'Rewards & loyalty banner', effort: 3, reach: 420, impact: 'Low', detail: 'More visibility for the rewards program; no evidence it resolves payment confusion.' },
];
export function initialState() { return { version: VERSION, stage: 0, evidence: [], priority: null, metric: null, guardrail: null, handoff: [], reflection: '', events: [] }; }
export function transition(state, action) {
  const next = structuredClone(state);
  let feedback = '';
  if (action.type === 'brief' && state.stage === 0) next.stage = 1;
  else if (action.type === 'evidence' && state.stage >= 1 && ['customer', 'funnel', 'capacity'].includes(action.id)) {
    if (!next.evidence.includes(action.id)) next.evidence.push(action.id);
    if (next.evidence.length === 3 && next.stage === 1) next.stage = 2;
  } else if (action.type === 'prioritize' && state.stage === 2) {
    if (action.id !== 'status') feedback = 'That idea can stay in the backlog. This sprint’s goal is payment confidence: which option directly addresses the 186 affected customers within 3 points?';
    else { next.priority = action.id; next.stage = 3; }
  } else if (action.type === 'define' && state.stage === 3) {
    if (action.metric !== 'tickets' || action.guardrail !== 'duplicate') feedback = 'Measure the problem you are solving. Track payment-status support contacts, and watch duplicate payments as a guardrail. Traffic alone cannot show whether customers understand their payment.';
    else { next.metric = action.metric; next.guardrail = action.guardrail; next.stage = 4; }
  } else if (action.type === 'handoff' && state.stage === 4) {
    const required = ['problem', 'scope', 'measure', 'rollout'];
    if (!required.every(id => action.items?.includes(id))) feedback = 'Your team needs the problem, the agreed scope, a success measure and an owner with a rollback plan. Include all four before sharing.';
    else { next.handoff = required; next.stage = 5; }
  } else if (action.type === 'reflect' && state.stage === 5 && ['Loved it', 'Curious', 'Not for me yet'].includes(action.value)) next.reflection = action.value;
  else return { state, feedback: 'Start with your current objective. Your teammates will help you get there.' };
  next.events.push({ action: action.type, id: action.id ?? null, accepted: !feedback, at: new Date().toISOString() });
  return { state: next, feedback };
}
export function score(s) {
  return { accuracy: (s.priority ? 20 : 0) + (s.metric ? 15 : 0), reasoning: s.evidence.length === 3 ? 25 : s.evidence.length * 8, communication: s.handoff.length * 5, process: (s.stage > 0 ? 5 : 0) + (s.guardrail ? 5 : 0) + (s.stage === 5 ? 10 : 0) };
}
export function restore(raw) {
  try {
    const s = JSON.parse(raw);
    if (s?.version !== VERSION || !Array.isArray(s.events) || s.events.length > 10000) return initialState();
    // Replay authored events so corrupt or stale stored fields cannot skip prerequisites.
    let restored = initialState();
    for (const event of s.events) {
      if (!event.accepted) continue;
      const action = { type: event.action, id: event.id };
      if (action.type === 'define') Object.assign(action, { metric: 'tickets', guardrail: 'duplicate' });
      if (action.type === 'handoff') action.items = ['problem', 'scope', 'measure', 'rollout'];
      if (action.type === 'reflect') continue;
      restored = transition(restored, action).state;
    }
    restored.events = s.events.filter(e => e && typeof e.action === 'string');
    if (restored.stage === 5 && ['Loved it', 'Curious', 'Not for me yet'].includes(s.reflection)) restored.reflection = s.reflection;
    return restored;
  } catch { return initialState(); }
}
