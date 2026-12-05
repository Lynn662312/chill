import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_REQUESTS_TXT,
  MEETING_DEADLINE_SECONDS,
  computeActivityMetrics,
  createInitialMemory,
  detectAgencyUnlockIntent,
  detectWalkInConvinced,
  evaluateTaskProgress,
  getActiveCharacterList,
  getMeetingSlideDeck,
  getVisibleLeads,
  normalizeEvaluationReport,
  resolvePlayerWalkPosition,
  simplifySpokenText,
} from './simulationRules';

test('50 phone numbers split into 25 dead Batch 1 + 25 Batch 2 containing 22 dead and 3 exact buyers', () => {
  const mem = createInitialMemory('sales');
  assert.equal(mem.leads.length, 50);
  assert.equal(mem.meetingDeadlineSeconds, 1200);
  assert.equal(MEETING_DEADLINE_SECONDS, 1200);

  const batch1 = mem.leads.filter((l) => l.batch === 1);
  const batch2 = mem.leads.filter((l) => l.batch === 2);
  assert.equal(batch1.length, 25);
  assert.equal(batch2.length, 25);

  // Batch 1 has ZERO applicable buyers (all silent or rejector)
  assert.equal(batch1.every((l) => l.kind === 'silent' || l.kind === 'rejector'), true);

  // Before agency unlock, only Batch 1 (25) is visible
  assert.equal(getVisibleLeads(mem).length, 25);

  // After agency unlock, all 50 are visible
  mem.agencyDirectoryUnlocked = true;
  assert.equal(getVisibleLeads(mem).length, 50);

  // Across all 50: 47 dead ends, 1 bakery, 1 cafe, 1 furniture
  const dead = mem.leads.filter((l) => l.kind === 'silent' || l.kind === 'rejector');
  const bakery = mem.leads.filter((l) => l.kind === 'bakery');
  const cafe = mem.leads.filter((l) => l.kind === 'cafe');
  const furniture = mem.leads.filter((l) => l.kind === 'furniture');
  assert.equal(dead.length, 47);
  assert.equal(bakery.length, 1);
  assert.equal(cafe.length, 1);
  assert.equal(furniture.length, 1);
  assert.equal(bakery[0].batch, 2);
  assert.equal(cafe[0].batch, 2);
  assert.equal(furniture[0].batch, 2);
});

test('conditional character roster spawns exact actors per role and client_requests.txt covers all 3 clients', () => {
  const salesActors = getActiveCharacterList('sales');
  assert.deepEqual(salesActors.sort(), [
    'boss',
    'customer_cafe',
    'customer_handicraft',
    'manager',
  ]);

  const analystActors = getActiveCharacterList('analyst');
  assert.deepEqual(analystActors.sort(), [
    'boss',
    'customer_cafe',
    'customer_handicraft',
    'manager',
    'mock_sales',
  ]);
  // Sales mode never spawns Sales Alex: the player is the salesperson.
  assert.equal(salesActors.includes('mock_sales'), false);

  assert.equal(CLIENT_REQUESTS_TXT.includes('SWEET CRUMB BAKERY'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('100'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('posters'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('ROAST & RUSH CAFE'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('Wi-Fi'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('network'), true);
  assert.equal(CLIENT_REQUESTS_TXT.includes('RM 5,000'), true);
});

test('doing nothing strictly scores 0 out of 100 and never inflates', () => {
  const mem = createInitialMemory('sales');
  const metrics = computeActivityMetrics(mem);
  assert.equal(metrics.hasAnyActivity, false);
  assert.equal(metrics.maxAllowedScore, 0);

  const report = normalizeEvaluationReport(
    {
      overallScore: 72,
      breakdown: {
        communication: 80,
        listeningAndNotes: 70,
        thinkingAndOrganization: 65,
        composureUnderPressure: 75,
      },
      whatYouDidGreat: 'Sentence one. Sentence two. Sentence three.',
      whatToImprove: 'Improve one. Improve two. Improve three.',
      careerFitRole: 'sales',
      careerFitExplanation: 'Fit one. Fit two. Fit three.',
    },
    'sales',
    mem
  );

  assert.equal(report.overallScore, 0);
  assert.equal(report.breakdown.communication, 0);
});

test('active session respects activity ceiling, laptop carry state, and 2-sentence feedback clamping', () => {
  const mem = createInitialMemory('analyst');
  mem.clientRequestsRead = true;
  mem.laptopState = 'meeting_table';
  mem.notes = 'Bakery has 100 customers and needs posters, ads, and a website to sell cakes.\nCafe needs shop Wi-Fi, network gear, and cafe app setup.\nFurniture needs condo lift size check for RM 5,000 deal.';
  mem.dialogueLog.push({
    id: 'd1',
    speaker: 'student',
    speakerLabel: 'You',
    channel: 'meeting',
    text: 'Here is our plan for Bakery, Cafe, and the RM 5,000 Furniture site.',
    timestamp: Date.now(),
  });
  mem.meetingTranscript.push('Here is our plan for Bakery, Cafe, and the RM 5,000 Furniture site.');

  const metrics = computeActivityMetrics(mem);
  assert.equal(metrics.hasAnyActivity, true);
  assert.ok(metrics.maxAllowedScore > 40);

  const deck = getMeetingSlideDeck(mem);
  assert.ok(deck.length >= 2);
  assert.equal(deck[0].bullets[0].includes('Bakery'), true);

  const report = normalizeEvaluationReport(
    {
      overallScore: 98,
      whatYouDidGreat: 'One! Two! Three!',
      whatToImprove: 'First. Second. Third.',
      careerFitRole: 'analyst',
      careerFitExplanation: 'Good fit. Really good. Extra sentence.',
    },
    'analyst',
    mem
  );

  assert.equal(report.overallScore <= metrics.maxAllowedScore, true);
  assert.equal((report.whatYouDidGreat.match(/[.!?]+/g) || []).length, 2);
  assert.equal((report.whatToImprove.match(/[.!?]+/g) || []).length, 2);
  assert.equal((report.careerFitExplanation.match(/[.!?]+/g) || []).length, 2);
});

test('WASD walk collision, agency batch-2 unlock, walk-in persuasion, and task checklist work', () => {
  const blocked = resolvePlayerWalkPosition(-2.0, -3.0, -3.0, -5.0);
  assert.equal(blocked.inMeetingRoom, false);

  const doorway = resolvePlayerWalkPosition(-2.5, -3.1, -3.5, -3.1);
  assert.equal(doorway.inMeetingRoom, true);

  assert.equal(detectAgencyUnlockIntent('Hi, calling from CareerSim, can you send 25 more numbers please?'), true);
  assert.equal(detectAgencyUnlockIntent('hello'), false);

  assert.equal(detectWalkInConvinced('Hi Auntie, we can make an easy online cake shop for your bakery, come visit our office!'), true);

  const mem = createInitialMemory('sales');
  mem.pcUnlocked.desk = true;
  mem.agencyDirectoryUnlocked = true;
  mem.walkInsBooked.bakery = true;
  const tasks = evaluateTaskProgress(mem);
  assert.equal(tasks.find((t) => t.id === 'call_agency')?.completed, true);
  assert.equal(tasks.find((t) => t.id === 'convince_walkins')?.completed, true);
});

test('simplifySpokenText removes academic and corporate jargon from all spoken lines', () => {
  const stiff =
    'However, we must optimize your e-commerce workflow and utilize POS analytics to prioritize requirements!';
  const simple = simplifySpokenText(stiff);
  assert.equal(simple.includes('optimize'), false);
  assert.equal(simple.includes('e-commerce'), false);
  assert.equal(simple.includes('workflow'), false);
  assert.equal(simple.includes('utilize'), false);
  assert.equal(simple.includes('POS'), false);
  assert.equal(simple.includes('analytics'), false);
  assert.equal(simple.includes('requirements'), false);
  assert.equal(simple.includes('online shop'), true);
  assert.equal(simple.includes('counter screen'), true);
  assert.equal(simple.includes('needs'), true);
});


test('captions keep underscores inside file names but drop markdown emphasis', () => {
  assert.equal(simplifySpokenText('Read client_requests.txt on your laptop.'), 'Read client_requests.txt on your laptop.');
  assert.equal(simplifySpokenText('Open _client_requests.txt_ now'), 'Open client_requests.txt now');
  assert.equal(simplifySpokenText('This is __really__ **important**'), 'This is really important');
  assert.doesNotMatch(simplifySpokenText('Check client_requests.txt and notes.txt'), /clientrequests/);
});

test('every rejector has its own excuse, and trade-specific lines go to the matching shop', () => {
  const rejectors = createInitialMemory('sales').leads.filter((l) => l.kind === 'rejector');
  assert.equal(rejectors.length, 19);
  const excuses = rejectors.map((l) => l.quickExcuse);
  assert.equal(new Set(excuses).size, excuses.length, 'no two rejectors say the same line');
  for (const lead of rejectors) {
    if (/fishball/i.test(lead.quickExcuse ?? '')) assert.match(lead.business, /Fishball/);
    if (/tyre/i.test(lead.quickExcuse ?? '')) assert.match(lead.business, /Tyre/);
    assert.doesNotMatch(lead.quickExcuse ?? '', /\b(miss|bro)\b/i, 'no guessing the caller’s gender');
  }
});
