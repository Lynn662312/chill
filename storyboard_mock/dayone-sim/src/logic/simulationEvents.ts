import type { SimulationEvent, SimulationMemory, ActionLogEntry } from '../types/simulation.ts';

export const LEARN_CARDS = {
  listening: { title: 'Ask before you promise', subject: 'Business Communication', text: 'Write down the budget, need, deadline and who decides. Check anything you have not heard directly.', resource: 'Active listening', url: 'https://en.wikipedia.org/wiki/Active_listening' },
  funnel: { title: 'Most calls end in a no', subject: 'Business Statistics', text: 'This fictional list has 50 numbers and three buyers: 3 divided by 50 is 6%. Track the steps so a quiet hour does not feel personal.', resource: 'Purchase funnel', url: 'https://en.wikipedia.org/wiki/Purchase_funnel' },
  sources: { title: 'Ask for a better list', subject: 'Principles of Marketing', text: 'A better source of contacts can be more useful than repeating the same calls.', resource: 'Sales process', url: 'https://en.wikipedia.org/wiki/Sales_process' },
  crm: { title: 'Make the next step clear', subject: 'Information Systems', text: 'Keep the facts and the next step together so a teammate can follow up.', resource: 'Customer relationship management', url: 'https://en.wikipedia.org/wiki/Customer_relationship_management' },
  evidence: { title: 'Separate facts from guesses', subject: 'Systems Analysis', text: 'Read the request, name the problem and check your assumptions before choosing a solution.', resource: 'Systems analysis', url: 'https://en.wikipedia.org/wiki/Systems_analysis' },
  scope: { title: 'Choose what fits', subject: 'Project Management', text: 'When the team can take only two jobs, explain which job waits and why. Keep extra wishes separate from the first delivery.', resource: 'Scope management', url: 'https://en.wikipedia.org/wiki/Scope_(project_management)' },
  pitch: { title: 'Explain your choice', subject: 'Business Communication', text: 'Use a concrete fact, explain your decision and name the next step. A clear pitch helps others check your thinking.', resource: 'Business communication', url: 'https://en.wikipedia.org/wiki/Business_communication' },
} as const;

export const SIMULATION_EVENTS: SimulationEvent[] = [
  { id: 'S-01', role: 'sales', trigger: { kind: 'action', actionId: 'phone_rejected' }, effects: [], skillTags: ['persistence'], learnCardId: 'funnel', fallbackNpcLines: ['That call was a no. Log it and try the next number.'], debrief: { text: 'Worked through a rejected call.', tone: 'good' } },
  { id: 'S-02', role: 'sales', trigger: { kind: 'state', key: 'agencyDirectoryUnlocked', op: '==', value: true }, effects: [], skillTags: ['lead-sourcing'], learnCardId: 'sources', fallbackNpcLines: ['Sarah sent the second list. Look for the three buyers.'], debrief: { text: 'Asked Apex Agency for a better list.', tone: 'good' } },
  { id: 'S-03', role: 'sales', trigger: { kind: 'action', actionId: 'walk_in_booked' }, effects: [], skillTags: ['listening', 'customer-care'], learnCardId: 'listening', fallbackNpcLines: ['A buyer is coming over. Greet them and check what they need.'], debrief: { text: 'Convinced a buyer to visit the office.', tone: 'good' } },
  { id: 'S-04', role: 'sales', trigger: { kind: 'action', actionId: 'crm_updated' }, effects: [], skillTags: ['record-keeping'], learnCardId: 'crm', fallbackNpcLines: ['Keep the budget and next step in the same note.'], debrief: { text: 'Recorded customer details in the CRM.', tone: 'good' } },
  { id: 'S-05', role: 'sales', trigger: { kind: 'state', key: 'furnitureDealHeard', op: '==', value: true }, effects: [], skillTags: ['expectation-setting'], learnCardId: 'listening', fallbackNpcLines: ['Tan offered RM 5,000 or zero. Check with the team before promising a date.'], debrief: { text: 'Heard Tan’s conditional phone deal.', tone: 'notice' } },
  { id: 'P-01', role: 'analyst', trigger: { kind: 'state', key: 'clientRequestsRead', op: '==', value: true }, effects: [], skillTags: ['requirements-reading'], learnCardId: 'evidence', fallbackNpcLines: ['You have the requests. Mark what you know and what you still need to ask.'], debrief: { text: 'Read the three client requests.', tone: 'good' } },
  { id: 'P-02', role: 'analyst', trigger: { kind: 'action', actionId: 'plan_updated' }, effects: [], skillTags: ['problem-solving'], learnCardId: 'evidence', fallbackNpcLines: ['Tie each part of your plan to a shop problem.'], debrief: { text: 'Started turning the requests into a product plan.', tone: 'good' } },
  { id: 'P-03', role: 'analyst', trigger: { kind: 'time', atSeconds: 480 }, effects: [{ key: 'jobCapacity', value: 2 }], skillTags: ['prioritisation'], learnCardId: 'scope', fallbackNpcLines: ['Elena: The team can take only two jobs this month. Write which one waits and why.'], debrief: { text: 'Faced a capacity cut to two jobs.', tone: 'notice' } },
  { id: 'P-04', role: 'analyst', trigger: { kind: 'time', atSeconds: 660 }, effects: [{ key: 'scopeChangeRequested', value: true }], skillTags: ['scope-management'], learnCardId: 'scope', fallbackNpcLines: ['Alex: Marcus also wants loyalty rewards and videos for the same budget. Explain what can wait until later.'], debrief: { text: 'Received Marcus’s extra wishes with no extra budget.', tone: 'notice' } },
  { id: 'B-01', role: 'both', trigger: { kind: 'action', actionId: 'notes_written' }, effects: [], skillTags: ['note-taking'], learnCardId: 'listening', fallbackNpcLines: ['Keep the customer facts separate from your guesses.'], debrief: { text: 'Wrote working notes.', tone: 'good' } },
  { id: 'B-02', role: 'both', trigger: { kind: 'action', actionId: 'pitch_given' }, effects: [], skillTags: ['presentation'], learnCardId: 'pitch', fallbackNpcLines: ['Explain your choice using what you learned today.'], debrief: { text: 'Presented findings to the meeting panel.', tone: 'good' } },
];

export function runSimulationEvents(memory: SimulationMemory, actions: ActionLogEntry[] = []): SimulationMemory {
  const next = { ...memory, eventLog: [...memory.eventLog], learnCardIds: [...memory.learnCardIds], eventFlags: { ...memory.eventFlags } };
  for (const event of SIMULATION_EVENTS) {
    if ((event.role !== 'both' && event.role !== memory.role) || next.eventLog.some(e => e.eventId === event.id)) continue;
    const t = event.trigger;
    const value = t.kind === 'state' ? t.key.split('.').reduce((v, key) => v?.[key], memory as any) : null;
    const due = t.kind === 'time' ? memory.elapsedSeconds >= t.atSeconds : t.kind === 'action'
      ? actions.some(a => a.actionId === t.actionId) : t.op === '==' ? value === t.value : value >= t.value;
    if (!due) continue;
    for (const effect of event.effects) next.eventFlags[effect.key] = effect.value;
    if (event.learnCardId && !next.learnCardIds.includes(event.learnCardId)) next.learnCardIds.push(event.learnCardId);
    next.eventLog.push({ eventId: event.id, at: memory.elapsedSeconds, ...event.debrief, skillTags: [...event.skillTags], npcLine: event.fallbackNpcLines[0] });
  }
  return next;
}

// All existing UI tools keep writing the same memory model. This observer records
// meaningful transitions, never every timer tick or every keystroke.
export function trackMemoryChange(prev: SimulationMemory, next: SimulationMemory): SimulationMemory {
  if (prev.startedAt !== next.startedAt || prev.role !== next.role) return next;
  const actions: ActionLogEntry[] = [];
  const add = (actionId: string, detail?: string) => actions.push({ id: `action-${prev.actionLog.length + actions.length + 1}`, at: next.elapsedSeconds, actionId, detail });
  if (!prev.handbookOpened && next.handbookOpened) add('handbook_opened');
  for (const pc of ['desk','colleague'] as const) if (!prev.pcUnlocked[pc] && next.pcUnlocked[pc]) add('pc_unlocked', pc);
  if (prev.notes.trim().length < 12 && next.notes.trim().length >= 12) add('notes_written');
  if (!prev.clientRequestsRead && next.clientRequestsRead) add('requests_read');
  if (!prev.agencyDirectoryUnlocked && next.agencyDirectoryUnlocked) add('directory_unlocked');
  if (prev.laptopState !== next.laptopState) add('laptop_moved', next.laptopState);
  if (JSON.stringify(prev.crmEntries) !== JSON.stringify(next.crmEntries)) add('crm_updated');
  if (JSON.stringify(prev.techSpec) !== JSON.stringify(next.techSpec) && !prev.actionLog.some(a => a.actionId === 'plan_updated')) add('plan_updated');
  if (!prev.salesReportSubmitted && next.salesReportSubmitted) add('sales_report_submitted');
  if (next.meetingTranscript.length > prev.meetingTranscript.length) add('pitch_given');
  if (next.dialogueLog.length > prev.dialogueLog.length) {
    for (const entry of next.dialogueLog.slice(prev.dialogueLog.length)) if (entry.speaker === 'student') add('said', `${entry.channel}: ${entry.text.slice(0, 180)}`);
  }
  for (const lead of next.leads) {
    const before = prev.leads.find(l => l.id === lead.id)?.status;
    if (lead.status === before) continue;
    add(lead.status === 'rejected' ? 'phone_rejected' : lead.status === 'walk_in_booked' ? 'walk_in_booked' : 'lead_updated', `${lead.id}: ${lead.status}`);
  }
  return runSimulationEvents({ ...next, actionLog: [...prev.actionLog, ...actions] }, actions);
}

export function momentsThatMattered(memory: SimulationMemory) {
  return [...memory.eventLog].sort((a, b) => Number(b.tone === 'warn') - Number(a.tone === 'warn') || b.at - a.at).slice(0, 5).sort((a, b) => a.at - b.at);
}
