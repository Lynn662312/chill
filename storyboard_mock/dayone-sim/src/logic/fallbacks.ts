import type { CharacterId, NpcResponsePayload, SimulationMemory, EvaluationReport } from '../types/simulation.ts';
import { authoredSlideText, computeActivityMetrics, createZeroActivityReport, detectAgencyUnlockIntent,
  detectWalkInConvinced, normalizeEvaluationReport, simplifySpokenText } from './simulationRules.ts';

const reply = (spokenResponse: string, patch: Partial<NpcResponsePayload> = {}): NpcResponsePayload => ({
  spokenResponse: simplifySpokenText(spokenResponse), action: 'stay', emotion: 'neutral', ...patch,
});

// These outcomes never depend on a model. Step 1 answers; step 2 rejects after
// the student's introduction. No-pickups never connect to a remote character.
export function scriptedPhoneResponse(id: CharacterId, text: string, memory: SimulationMemory): NpcResponsePayload | null {
  const lead = memory.leads.find(l => l.id === id);
  if (!lead) return null;
  if (memory.role === 'sales' && lead.batch === 2 && !memory.agencyDirectoryUnlocked) {
    return reply('Call Apex Agency at 555-0100 and ask for the next list first.', { action: 'hang_up' });
  }
  if (lead.kind === 'silent') return reply('Nobody picked up. Try another number.', { action: 'hang_up', leadOutcome: 'no_answer' });
  if (lead.kind === 'rejector') return text.trim()
    ? reply(lead.quickExcuse || 'Thanks, but I am not buying today. Bye!', { action: 'hang_up', leadOutcome: 'rejected', emotion: 'impatient' })
    : reply('Hello, who is calling?', { leadOutcome: 'called' });
  return null;
}

export function fallbackNpc(id: CharacterId, text: string, memory: SimulationMemory, trigger = '', waited = 0): NpcResponsePayload {
  const scripted = scriptedPhoneResponse(id, text, memory);
  if (scripted) return scripted;
  if (id === 'agency') return detectAgencyUnlockIntent(text)
    ? reply('Sending you 25 more numbers now. Check your laptop!', { unlockDirectory: true, action: 'hang_up', emotion: 'pleased' })
    : reply('Apex Agency, Sarah speaking. Who is calling, and how can I help?');
  if (id === 'lead_29' || id === 'customer_handicraft') {
    if (memory.role === 'sales' && id === 'lead_29' && detectWalkInConvinced(text)) return reply("Okay lah, that sounds helpful. I'm walking over to your office now!",
      { scheduleWalkIn: 'bakery', leadOutcome: 'walk_in_booked', action: 'hang_up', emotion: 'pleased' });
    if (trigger === 'waiting_too_long' || waited >= 18) return reply("Excuse me ah, I'm still waiting here. My durian puffs are getting warm already!", { emotion: 'impatient', action: 'cross_arms' });
    if (memory.role === 'analyst') return reply("Alex already has my bakery request. I've got about 100 regulars and RM 2,200 for posters, ads and a cake website I can update on my phone.");
    return reply("I've got about 100 customers and RM 2,200 to spend. Can you help me with posters, ads and a simple website to sell my cakes?");
  }
  if (id === 'lead_37' || id === 'customer_cafe') {
    if (memory.role === 'sales' && id === 'lead_37' && detectWalkInConvinced(text)) return reply("Great, you kept it short. I'm jogging over to your office now!",
      { scheduleWalkIn: 'cafe', leadOutcome: 'walk_in_booked', action: 'hang_up', emotion: 'pleased' });
    if (trigger === 'waiting_too_long' || waited >= 16) return reply("Hey, I'm still here, you know. My cafe can't wait all day!", { emotion: 'impatient', action: 'cross_arms' });
    if (memory.role === 'analyst') return reply('About the cafe request I gave Alex, my till freezes when customers use the Wi-Fi. Can you sort that out and get the ordering app ready in six weeks for RM 5,000?');
    return reply('My Wi-Fi keeps dropping and the counter screen freezes. Fix the Wi-Fi, network gear and cafe app in six weeks, and my budget is RM 5,000.');
  }
  if (id === 'lead_44' || id === 'customer_furniture') return reply(
    'My three-meter sofas get stuck in condo lifts. I need a size check before payment and a delivery time picker. RM 5,000 if it works, or zero!',
    { leadOutcome: 'phone_deal', action: text.trim() ? 'hang_up' : 'stay' });
  if (id === 'boss') return /late/.test(trigger)
    ? reply('We are waiting in the meeting room. Bring your laptop and plug in the HDMI cable, please.', { emotion: 'impatient', action: 'cross_arms' })
    : reply(memory.role === 'sales' ? 'How are the calls going? Anyone keen to buy?' : 'How is your plan going? Which job would you start first?');
  if (id === 'mock_sales') return reply('I put the three shop requests in client_requests.txt. Read them and ask me about anything unclear.');
  return reply(memory.role === 'sales'
    ? 'Welcome! Your handbook has the laptop password. Start with the first 25 numbers, then call Apex Agency at 555-0100 for more.'
    : 'Welcome! Your handbook has the laptop password. Read client_requests.txt and write a simple plan for the three shops.', { emotion: 'encouraging' });
}

export function guardNpcOutcome(payload: NpcResponsePayload, id: CharacterId, text: string, memory: SimulationMemory): NpcResponsePayload {
  // Models phrase the answer; only the game may unlock lists or book visitors.
  const expected = fallbackNpc(id, text, memory);
  const { unlockDirectory, scheduleWalkIn, leadOutcome } = expected;
  return {
    spokenResponse: simplifySpokenText(payload.spokenResponse).match(/[^.!?]+(?:[.!?]+|$)/g)?.slice(0, 3).join(' ').trim() || expected.spokenResponse,
    action: expected.action === 'hang_up' ? 'hang_up' : payload.action === 'hang_up' ? 'stay' : payload.action,
    emotion: payload.emotion,
    ...(unlockDirectory ? { unlockDirectory } : {}),
    ...(scheduleWalkIn ? { scheduleWalkIn } : {}),
    ...(leadOutcome ? { leadOutcome } : {}),
  };
}

export function fallbackMeeting(memory: SimulationMemory, index = 0): NpcResponsePayload {
  const questions = memory.role === 'sales' ? [
    'How many numbers did you call, and how many real buyers did you find?',
    'Which buyer will you follow up with first, and why?',
    'What did you promise Tan, and what still needs checking with the team?',
  ] : [
    'Which shop would you help first, and what facts support that choice?',
    'How will you keep guest Wi-Fi from slowing down the cafe counter?',
    'What happens if a sofa is too big for the lift?',
  ];
  return reply(questions[Math.abs(Math.floor(index)) % questions.length], { action: 'gesture_explain' });
}

export function deterministicEvaluation(memory: SimulationMemory): EvaluationReport {
  const m = computeActivityMetrics(memory);
  if (!m.hasAnyActivity) return createZeroActivityReport(memory.role);
  const work = [memory.notes, memory.salesSummaryReport, ...memory.crmEntries.map(c => c.requirements + ' ' + c.budgetOrTimeline),
    memory.techSpec.clientProblem, memory.techSpec.proposedSolution, memory.techSpec.coreFeatures, memory.techSpec.technicalRequirements,
    ...authoredSlideText(memory.techSpec.slides), ...memory.meetingTranscript].join(' ');
  const facts = [/100\s*(customers|regulars)/i, /2[,.]?200/, /5[,.]?000/, /six weeks|6\s*weeks/i,
    /posters?/i, /ads|advert/i, /wi-?fi/i, /network|routers?/i, /lift|sofa/i, /delivery/i];
  const evidence = facts.filter(re => re.test(work)).length;
  const breakdown = {
    communication: Math.min(100, m.studentTurns * 5 + Math.min(55, m.meetingWords * 2)),
    listeningAndNotes: Math.min(100, (m.notesChars >= 12 ? 15 : 0) + Math.min(25, m.crmCount * 8) + evidence * 6),
    thinkingAndOrganization: Math.min(100, evidence * 6 + (m.specChars >= 25 ? 20 : 0) + (m.slidesEdited > 0 ? 15 : 0) + (memory.salesReportSubmitted ? 15 : 0)),
    composureUnderPressure: Math.min(100, Math.min(30, m.leadsCalled * 3) + (memory.clientRequestsRead ? 20 : 0)
      + (memory.agencyDirectoryUnlocked ? 15 : 0) + (m.meetingWords >= 8 ? 40 : 0)),
  };
  return normalizeEvaluationReport({
    overallScore: Math.round(Object.values(breakdown).reduce((sum, v) => sum + v, 0) / 4), breakdown,
    whatYouDidGreat: `${m.notesChars >= 12 ? 'You wrote notes during the shift.' : m.leadsCalled ? 'You tried calling the phone list.' : 'You started the work in this shift.'} ${m.meetingWords >= 8 ? 'You shared your findings in the meeting.' : 'You have a starting point for your next try.'}`,
    whatToImprove: 'Check each shop budget, deadline and main problem before promising a solution. Use those facts in your notes and meeting pitch.',
    careerFitRole: memory.role,
    careerFitExplanation: 'This score describes this session, not your future career. Try the other role and compare which tasks you enjoyed.',
  }, memory.role, memory);
}
