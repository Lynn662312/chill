import type { CharacterId, EvaluationReport, SimulationMemory } from './src/types/simulation.ts';
import { authoredSlideText, CLIENT_REQUESTS_TXT, computeActivityMetrics, evaluateTaskProgress, getActiveCharacterList, getMeetingSlideDeck } from './src/logic/simulationRules.ts';
import { SIMULATION_EVENTS } from './src/logic/simulationEvents.ts';

// These are the student's interactions in this role. NPC-to-NPC turns have a separate recipient.
export function gradingHistory(memory: SimulationMemory) {
  const office = new Set<CharacterId>(getActiveCharacterList(memory.role));
  const phone = new Set<CharacterId>(memory.leads.map(l => l.id));
  phone.add('customer_furniture');
  phone.add('agency');
  return memory.dialogueLog.filter(entry => {
    if (entry.speaker !== 'student' && entry.conversationWith && entry.conversationWith !== entry.speaker) return false;
    const id = entry.speaker === 'student' ? entry.conversationWith : entry.speaker;
    if (!id) return true; // Older student transcripts did not record a recipient.
    if (entry.channel === 'meeting') return id === 'boss' || id === 'manager';
    return (entry.channel === 'desk' ? office : phone).has(id);
  });
}

export function gradingContext(m: SimulationMemory) {
  const roleEvents = SIMULATION_EVENTS.filter(e => e.role === m.role || e.role === 'both');
  const effectKeys = roleEvents.flatMap(e => e.effects.map(effect => effect.key));
  return {
    role: m.role, startedAt: m.startedAt, elapsedSeconds: m.elapsedSeconds, meetingDeadlineSeconds: m.meetingDeadlineSeconds,
    tasks: evaluateTaskProgress(m), evidence: computeActivityMetrics(m), notes: m.notes,
    handbookOpened: m.handbookOpened, pcUnlocked: { desk: m.pcUnlocked.desk, colleague: m.pcUnlocked.colleague },
    laptopState: m.laptopState, visitedBy: Object.fromEntries(getActiveCharacterList(m.role).map(id => [id, m.visitedBy[id]])),
    work: m.role === 'sales' ? {
      directoryUnlocked: m.agencyDirectoryUnlocked, leads: m.leads.map(({ id, batch, kind, status }) => ({ id, batch, kind, status })),
      walkInsBooked: { bakery: m.walkInsBooked.bakery, cafe: m.walkInsBooked.cafe }, furnitureDealHeard: m.furnitureDealHeard,
      crmEntries: m.crmEntries.map(({ clientName, source, requirements, budgetOrTimeline, potential, folder }) =>
        ({ clientName, source, requirements, budgetOrTimeline, potential, folder })),
      summary: m.salesSummaryReport, submitted: m.salesReportSubmitted,
    } : {
      clientRequestsRead: m.clientRequestsRead, requestFile: m.clientRequestsRead ? CLIENT_REQUESTS_TXT : undefined,
      calls: m.leads.filter(l => l.status !== 'uncontacted').map(({ id, status }) => ({ id, status })),
      clientProblem: m.techSpec.clientProblem, proposedSolution: m.techSpec.proposedSolution,
      coreFeatures: m.techSpec.coreFeatures, technicalRequirements: m.techSpec.technicalRequirements,
      slides: m.techSpec.slides.map(({ title, bullets }) => ({ title, bullets })), furnitureDealHeard: m.furnitureDealHeard,
    },
    meeting: {
      started: m.meetingStarted, activeSlideIndex: m.activeSlideIndex, exchangeCount: m.meetingExchangeCount, transcript: m.meetingTranscript,
      displaySlides: getMeetingSlideDeck(m).map(({ title, bullets }) => ({ title, bullets })), studentSlideEdits: authoredSlideText(m.techSpec.slides),
    },
    conversation: m.dialogueLog.map(({ speaker, conversationWith, channel, timestamp, text }) => ({ speaker, conversationWith, channel, timestamp, text })),
    // The action journal duplicates snippets of dialogue. Its copy has no recipient metadata.
    actions: m.actionLog.filter(a => a.actionId !== 'said').map(({ at, actionId, detail }) => ({ at, actionId, detail })),
    events: m.eventLog.filter(e => roleEvents.some(def => def.id === e.eventId)).map(({ eventId, at, text, skillTags }) => ({ eventId, at, text, skillTags })),
    effects: Object.fromEntries(effectKeys.filter(key => Object.hasOwn(m.eventFlags, key)).map(key => [key, m.eventFlags[key]])),
    learnCards: m.learnCardIds, dismissedLearnCards: m.dismissedLearnCardIds,
  };
}

// Only offer claims supported by the engine. The provider can choose emphasis but cannot add score facts.
export function feedbackOptions(m: SimulationMemory, grade: EvaluationReport) {
  const metrics = computeActivityMetrics(m);
  const strengths = [grade.whatYouDidGreat];
  if (metrics.notesChars >= 12) strengths.push('You kept notes during the shift. You can use them to prepare your next conversation.');
  if (metrics.meetingWords >= 8) strengths.push('You explained your work at the meeting. The team heard your own account of the shift.');
  if (m.role === 'sales' && m.crmEntries.length) strengths.push('You added an entry to the customer list. A teammate can use it to follow up.');
  if (m.role === 'analyst' && m.clientRequestsRead) strengths.push('You read the client requests. That gave you a place to check what each shop asked for.');
  const improvement = m.role === 'sales'
    ? 'Ask a buyer what they need first. Record the next step after the call.'
    : 'Choose one shop problem to solve first. Explain how you would check whether the fix worked.';
  const fit = m.role === 'sales'
    ? 'Sales work involves asking questions and following up. Think about which conversation you would like to try again.'
    : 'Analysts turn client requests into plans. Think about whether you enjoyed choosing what to build first.';
  return { whatYouDidGreat: strengths, whatToImprove: [grade.whatToImprove, improvement], careerFitExplanation: [grade.careerFitExplanation, fit] };
}

export function feedbackSchema(options: ReturnType<typeof feedbackOptions>) {
  return { type: 'object', additionalProperties: false, required: Object.keys(options),
    properties: Object.fromEntries(Object.entries(options).map(([field, choices]) => [field, { type: 'string', enum: choices }])) };
}
