import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { createInitialMemory, computeActivityMetrics } from '../src/logic/simulationRules.ts';
import { deterministicEvaluation } from '../src/logic/fallbacks.ts';
import { trackMemoryChange } from '../src/logic/simulationEvents.ts';

const point = (x, y = 1.5, z = 0) => ({ x, y, z });
const office = (id, x = 3) => ({
  userPos: point(0), npcs: [{ id, active: true, position: point(x) }], wallOccluders: [],
});

async function service(t, options = {}) {
  const app = await createSimulationApp({ serveFrontend: false, env: {}, ...options });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, post: async (route, body) => {
    const response = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, json: await response.json() };
  } };
}

test('health reports provider and boolean key availability without secrets or backend URLs', async t => {
  const env = { AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'secret-gemini', OPENAI_API_KEY: 'secret-openai', AI_BACKEND_URL: 'http://user:password@example.test' };
  const { base } = await service(t, { env });
  const health = await (await fetch(base + '/api/health')).json();
  assert.equal(health.provider, 'gemini'); assert.equal(health.hasApiKey, true);
  assert.deepEqual(health.keyAvailability, { gemini: true, openai: true });
  assert.equal(health.characterService.connected, false);
  assert.doesNotMatch(JSON.stringify(health), /secret-|password|example\.test/);
  env.AI_PROVIDER = 'openai'; env.OPENAI_API_KEY = '';
  const next = await (await fetch(base + '/api/health')).json();
  assert.equal(next.provider, 'openai'); assert.equal(next.hasApiKey, false);
  env.AI_PROVIDER = 'secret-mistyped-in-provider';
  const invalid = await (await fetch(base + '/api/health')).json();
  assert.equal(invalid.validProvider, false); assert.equal(invalid.provider, 'invalid');
  assert.doesNotMatch(JSON.stringify(invalid), /secret-/);
  for (const route of ['/api/ai/health', '/api/unknown']) assert.equal((await fetch(base + route)).status, 404);
});

test('leaving an office turn, meeting or report cancels its pending provider request', { timeout: 15000 }, async t => {
  const memory = createInitialMemory('analyst');
  memory.notes = 'Check how the bakery records its online cake orders.';
  for (const [route, input] of [
    ['/api/npc/respond', { characterId: 'manager' }],
    ['/api/meeting/question', { speaker: 'boss' }],
    ['/api/evaluate', {}],
  ]) {
    const received = Promise.withResolvers();
    const aborted = Promise.withResolvers();
    const { base } = await service(t, { provider: {
      name: 'gemini',
      generate({ signal }) {
        received.resolve();
        return new Promise((_resolve, reject) => signal.addEventListener('abort', () => {
          aborted.resolve(signal.reason);
          reject(signal.reason);
        }, { once: true }));
      },
    } });
    const controller = new AbortController();
    const sent = fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, memory }), signal: controller.signal });
    await received.promise;
    controller.abort();
    await assert.rejects(sent, { name: 'AbortError' });
    assert.equal((await aborted.promise).name, 'AbortError');
  }
});

test('provider failures yield 200 scripted NPC, meeting and deterministic evaluation fallbacks', async t => {
  const { post } = await service(t, { provider: { name: 'gemini', generate: async () => { throw new Error('secret-key must not leak'); } } });
  const memory = createInitialMemory('sales');
  const npc = await post('/api/npc/respond', { characterId: 'manager', memory });
  assert.equal(npc.status, 200); assert.equal(npc.json.fallback, true); assert.ok(npc.json.spokenResponse);
  const meeting = await post('/api/meeting/question', { speaker: 'boss', memory });
  assert.equal(meeting.status, 200); assert.equal(meeting.json.fallback, true); assert.match(meeting.json.spokenResponse, /\?/);
  memory.notes = 'Bakery has 100 customers, RM 2,200 for posters and ads. Cafe needs Wi-Fi in six weeks for RM 5,000.';
  const first = await post('/api/evaluate', { memory });
  const second = await post('/api/evaluate', { memory });
  assert.equal(first.status, 200); assert.equal(first.json.fallback, true);
  assert.deepEqual(first.json, second.json);
  assert.equal(first.json.overallScore, deterministicEvaluation(memory).overallScore);
  assert.ok(first.json.overallScore <= computeActivityMetrics(memory).maxAllowedScore);
  assert.doesNotMatch(JSON.stringify([npc, meeting, first]), /secret-key/);
});

test('zero activity for both roles makes no provider call, even after automatic events', async t => {
  let calls = 0;
  const { post } = await service(t, { provider: { name: 'openai', generate: async () => { calls++; throw new Error(); } } });
  for (const role of ['sales', 'analyst']) {
    const memory = createInitialMemory(role);
    memory.elapsedSeconds = 1400;
    memory.dialogueLog.push({ id:'hello', speaker:'manager', speakerLabel:'Elena', channel:'desk', text:'Welcome!', timestamp:1 });
    memory.eventFlags.jobCapacity = 2;
    memory.reflection = { enjoyed: 'I learned to check a cafe budget of RM 5,000.' };
    memory.notes = '12345678901';
    memory.dialogueLog.push({ id:'blank', speaker:'student', speakerLabel:'Student', channel:'desk', text:'   ', timestamp:2 });
    const report = await post('/api/evaluate', { memory });
    assert.equal(report.status, 200); assert.equal(report.json.overallScore, 0);
    assert.ok(Object.values(report.json.breakdown).every(v => v === 0));
  }
  assert.equal(calls, 0);
});

test('empty generated dialogue uses a playable fallback for both office and meeting turns', async t => {
  const {post} = await service(t, {provider: {name:'gemini', generate: async () => ({ spokenResponse:'  ', action:'stay', emotion:'neutral' })}});
  const memory = createInitialMemory('analyst');
  for (const [route, input] of [['/api/npc/respond', {characterId:'manager'}], ['/api/meeting/question', {speaker:'boss'}]]) {
    const {json, status} = await post(route, {memory, ...input});
    assert.equal(status, 200);
    assert.equal(json.fallback, true);
    assert.ok(json.spokenResponse.trim());
  }
});

test('grading sees the entire player transcript and role work without private NPC turns or reflection', async t => {
  const requests = [];
  const { post } = await service(t, { provider: { name: 'gemini', generate: async request => {
    const input = JSON.parse(request.contents);
    requests.push(input);
    assert.doesNotMatch(request.systemInstruction + request.contents, /PRIVATE_SENTINEL/);
    return Object.fromEntries(Object.entries(input.feedbackOptions).map(([key, choices]) => [key, choices.at(-1)]));
  } } });
  for (const role of ['sales','analyst']) {
    const m = createInitialMemory(role);
    m.notes = 'The bakery needs to check its budget.';
    const entry = (i, speaker, channel, text, conversationWith) => ({ id: String(i), timestamp: i, speakerLabel: speaker, speaker, channel, text, conversationWith });
    m.dialogueLog = [
      entry(0, 'student','desk','first conversation', 'manager'),
      ...Array.from({ length: 20 }, (_, i) => entry(i+1, 'boss','desk','check-in ' + i)),
      entry(21, 'student','phone','my buyer follow-up','lead_44'),
      entry(22, 'student','meeting','my meeting pitch','boss'),
      entry(23, 'manager','desk','PRIVATE_SENTINEL colleague aside','boss'),
      entry(24, 'lead_1','desk','PRIVATE_SENTINEL unspawned'),
    ];
    m.reflection = { enjoyed: 'PRIVATE_SENTINEL reflection', drained: '', tryAgain: '' };
    m.actionLog.push({ id: 'a', actionId: 'notes_written', at: 1 }, { id: 'b', actionId: 'said', at: 2, detail: 'PRIVATE_SENTINEL obsolete snippet' });
    m.meetingTranscript = ['my full pitch'];
    if (role === 'sales') {
      m.techSpec.proposedSolution = 'PRIVATE_SENTINEL wrong-role plan';
      m.salesSummaryReport = 'Bakery next step';
    } else {
      m.salesSummaryReport = 'PRIVATE_SENTINEL wrong-role summary';
      m.techSpec.coreFeatures = 'Bakery mobile ordering';
    }
    const result = (await post('/api/evaluate', { memory: m })).json;
    assert.equal(result.fallback, false);
    assert.equal(result.overallScore, deterministicEvaluation(m).overallScore);
    const ctx = requests.at(-1).session;
    assert.equal(ctx.conversation.length, 23);
    assert.equal(ctx.conversation[0].text, 'first conversation');
    assert.equal(ctx.conversation.at(-2).text, 'my buyer follow-up');
    assert.equal(ctx.conversation.at(-1).text, 'my meeting pitch');
    assert.deepEqual(ctx.meeting.transcript, m.meetingTranscript);
    assert.ok(ctx.tasks.length && ctx.evidence.hasAnyActivity);
    assert.equal(ctx.actions[0].actionId, 'notes_written');
    assert.equal(role === 'sales' ? ctx.work.summary : ctx.work.coreFeatures, role === 'sales' ? 'Bakery next step' : 'Bakery mobile ordering');
    for (const key of Object.keys(requests.at(-1).feedbackOptions)) assert.equal(result[key].match(/[.!?]+/g).length, 2);
  }
});

test('invented praise, role and score cannot enter the report', async t => {
  const { post } = await service(t, { provider: { name: 'openai', generate: async () => ({
    overallScore: 100, careerFitRole: 'analyst', whatYouDidGreat: 'You signed fifty buyers. You earned full marks.',
    whatToImprove: 'Nothing else. Perfect.', careerFitExplanation: 'You are a perfect fit. Guaranteed.',
  }) } });
  const memory = createInitialMemory('sales');
  memory.notes = 'I need to ask about the bakery budget.';
  const { json } = await post('/api/evaluate', { memory });
  const { fallback, fallbackReason, ...grade } = json;
  assert.equal(fallback, true);
  assert.deepEqual(grade, deterministicEvaluation(memory));
});

test('network-denied diagnostic is actionable and contains no upstream text', async t => {
  const { post } = await service(t, { provider: { name: 'gemini', generate: async () => {
    throw new Error('private provider body', { cause: Object.assign(new Error('private address'), { code: 'EACCES' }) });
  } } });
  const { json } = await post('/api/npc/respond', { characterId: 'boss', memory: createInitialMemory('sales') });
  assert.equal(json.fallbackReason, 'network_access_denied');
  assert.doesNotMatch(JSON.stringify(json), /private provider|private address/);
});

test('server selects nearest active unblocked NPC; all blocked or at 15 metres returns walk closer without AI', async t => {
  let calls = 0;
  const { post } = await service(t, { provider: { name: 'openai', generate: async () => { calls++; throw new Error(); } } });
  const memory = createInitialMemory('sales');
  const position = x => ({ x, y: 1.5, z: 0 });
  const space = { userPos: position(0), npcs: [
    { id:'boss', position:position(3), active:true }, { id:'manager', position:position(2), active:true },
    { id:'mock_sales', position:position(1), active:true }, // absent from Sales roster
    { id:'customer_cafe', position:position(0.5), active:true }, // this Sales visitor has not been booked
  ], wallOccluders:[] };
  const request = { characterId:'boss', userMessage:'Hello', memory, space };
  const response = await post('/api/npc/respond', request);
  assert.equal(response.json.targetId, 'manager'); assert.equal(response.json.routing, 'selected');
  space.wallOccluders = [{ id:'partition', kind:'partition', min:{x:1,y:0,z:-2}, max:{x:1.1,y:3,z:2} }];
  assert.equal((await post('/api/npc/respond', request)).json.routing, 'walk_closer');
  space.wallOccluders = []; space.npcs = [{id:'manager', position:position(15), active:true}];
  assert.equal((await post('/api/npc/respond', request)).json.routing, 'walk_closer');
  assert.equal(calls, 1);
});

test('Sales office speech checks real 3D distance, visibility and door state before calling any provider', async t => {
  let calls = 0;
  const { post } = await service(t, { provider: { name: 'gemini', async generate() {
    calls++;
    return { spokenResponse: 'I hear you.', action: 'stay', emotion: 'neutral' };
  } } });
  const memory = createInitialMemory('sales');
  const space = office('manager', 12);
  space.userPos = point(0, 0);
  space.npcs[0].position = point(12, 9); // Exactly 15 m in 3D.
  space.npcs.push({ id:'boss', active:true, hidden:true, position:point(1) },
    { id:'customer_cafe', active:false, position:point(0.5) });
  // An old phone selection cannot turn an office utterance into a remote call.
  const request = { characterId:'lead_29', channel:'desk', userMessage:'Are you there?', memory, space };
  const talk = () => post('/api/npc/respond', request);
  const refused = async promise => {
    const { status, json } = await promise;
    assert.equal(status, 200); assert.equal(json.routing, 'walk_closer');
    assert.match(json.spokenResponse, /walk closer/i); assert.equal(json.targetId, undefined);
  };
  await refused(talk());
  space.npcs[0].position = point(16, 0); await refused(talk());
  await refused(post('/api/npc/respond', { characterId:'manager', channel:'desk', memory, userMessage:'Where are you?' }));
  space.npcs[0].position = point(14.999, 0);
  const barrier = { id:'opening', min:point(5,-1,-1), max:point(5.1,3,1), kind:'wall' };
  space.wallOccluders = [barrier];
  await refused(talk());
  barrier.kind = 'partition'; await refused(talk());
  barrier.kind = 'door'; barrier.open = false; await refused(talk());
  assert.equal(calls, 0);
  barrier.open = true; delete request.characterId;
  const heard = await talk();
  assert.equal(heard.json.targetId, 'manager'); assert.equal(heard.json.fallback, false);
  assert.equal(calls, 1);
});

test('phone context is isolated from nearby NPCs, other calls and private workspace data', async t => {
  const prompts = [];
  const { post } = await service(t, { provider: { name:'gemini', generate:async request => { prompts.push(request.systemInstruction); throw new Error(); } } });
  const memory = createInitialMemory('sales'); memory.agencyDirectoryUnlocked = true;
  memory.notes = 'PRIVATE_NOTE_SENTINEL';
  memory.dialogueLog = [
    { id:'1', speaker:'student', speakerLabel:'Student', channel:'phone', text:'TAN_PRIVATE_SENTINEL', timestamp:1, conversationWith:'lead_44' },
    { id:'2', speaker:'student', speakerLabel:'Student', channel:'desk', text:'OFFICE_PRIVATE_SENTINEL', timestamp:2, conversationWith:'boss' },
    { id:'3', speaker:'student', speakerLabel:'Student', channel:'phone', text:'BAKERY_SHARED_SENTINEL', timestamp:3, conversationWith:'lead_29' },
    { id:'4', speaker:'customer_handicraft', speakerLabel:'Mei Lin', channel:'desk', text:'BAKERY_DESK_SENTINEL', timestamp:4 },
  ];
  const request = { characterId:'lead_29', channel:'phone', userMessage:'Hello', memory,
    space:{ userPos:{x:0,y:0,z:0}, npcs:[{id:'boss',active:true,position:{x:0,y:0,z:0}}], wallOccluders:[] } };
  const phone = await post('/api/npc/respond', request);
  assert.equal(phone.json.targetId, 'lead_29'); assert.equal(phone.json.routing, 'phone');
  assert.match(prompts[0], /BAKERY_SHARED_SENTINEL/);
  assert.doesNotMatch(prompts[0], /TAN_PRIVATE_SENTINEL|OFFICE_PRIVATE_SENTINEL|PRIVATE_NOTE_SENTINEL|BAKERY_DESK_SENTINEL/);
  await post('/api/npc/respond', { characterId:'boss', channel:'desk', userMessage:'Hi', memory, space:office('boss') });
  assert.match(prompts[1], /OFFICE_PRIVATE_SENTINEL/);
  assert.doesNotMatch(prompts[1], /TAN_PRIVATE_SENTINEL|BAKERY_SHARED_SENTINEL|PRIVATE_NOTE_SENTINEL/);
  memory.walkInsBooked.bakery = true;
  await post('/api/npc/respond', { channel:'desk', userMessage:'Welcome back', memory, space:office('customer_handicraft') });
  assert.match(prompts[2], /BAKERY_DESK_SENTINEL/);
  assert.doesNotMatch(prompts[2], /TAN_PRIVATE_SENTINEL|BAKERY_SHARED_SENTINEL|OFFICE_PRIVATE_SENTINEL/);
});

test('both Analyst visitors discuss their existing requests in person, including during a provider outage', async t => {
  const prompts = [];
  const { post } = await service(t, { provider: { name:'gemini', async generate(request) {
    prompts.push(request.systemInstruction);
    throw new Error('offline');
  } } });
  const memory = createInitialMemory('analyst');
  for (const [id, remote, budget] of [['customer_handicraft','lead_29',/2,?200/], ['customer_cafe','lead_37',/5,?000/]]) {
    const { json } = await post('/api/npc/respond', { channel:'desk', memory, space:office(id),
      triggerEvent:'analyst_client_followup_visit', userMessage:'What should I check before I plan this?' });
    assert.equal(json.targetId, id); assert.equal(json.routing, 'selected'); assert.equal(json.fallback, true);
    const prompt = prompts.at(-1);
    assert.match(prompt, /follow-up visit/i); assert.match(prompt, /client_requests\.txt/i);
    assert.match(prompt, /Alex/); assert.match(prompt, /Malaysian English/); assert.match(prompt, budget);
    assert.doesNotMatch(prompt, /convinced you|persuaded you|agreed to walk in/i);
    assert.match(json.spokenResponse, budget); assert.match(json.spokenResponse, /Alex/);
    assert.equal(json.scheduleWalkIn, undefined);
    const call = await post('/api/npc/respond', {characterId:remote, channel:'phone', memory,
      userMessage:'We can help with posters and Wi-Fi. Please come to our office.'});
    assert.equal(call.json.scheduleWalkIn, undefined);
  }
});

test('score ceilings, slide edits and reflection use only student work in either provider outcome', async t => {
  const { post } = await service(t, { provider:{ name:'openai', async generate() {
    return { overallScore:100, breakdown:{ communication:100, listeningAndNotes:100, thinkingAndOrganization:100, composureUnderPressure:100 } };
  } } });
  const offline = await service(t);
  for (const role of ['sales', 'analyst']) {
    const memory = createInitialMemory(role);
    memory.notes = '123456789012';
    assert.equal(computeActivityMetrics(memory).hasAnyActivity, true);
    memory.techSpec.slides[0].bullets[1] = 'Confirm what the shop wants first.';
    assert.equal(computeActivityMetrics(memory).slidesEdited, 1);
    const expected = deterministicEvaluation(memory);
    // The default RM5,000 bullet and other starter slides provide no student evidence.
    assert.equal(expected.breakdown.listeningAndNotes, 15);
    const cap = computeActivityMetrics(memory).maxAllowedScore;
    for (const reflection of [null, { enjoyed:'My notes say 100 customers, Wi-Fi and RM 5,000.' }]) {
      memory.reflection = reflection;
      for (const send of [post, offline.post]) {
        const {json, status} = await send('/api/evaluate', {memory});
        assert.equal(status, 200); assert.equal(json.overallScore, expected.overallScore);
        assert.deepEqual(json.breakdown, expected.breakdown);
        assert.ok([json.overallScore, ...Object.values(json.breakdown)].every(score => score <= cap));
      }
    }
  }
});

test('all 50 phone paths have exact counts and two-step rejections without a provider', async t => {
  let calls = 0;
  const { post } = await service(t, { provider: { name:'gemini', generate:async () => { calls++; throw new Error(); } } });
  const memory = createInitialMemory('sales'); memory.agencyDirectoryUnlocked = true;
  assert.equal(memory.leads.filter(l => l.kind === 'silent').length, 28);
  assert.equal(memory.leads.filter(l => l.kind === 'rejector').length, 19);
  for (const lead of memory.leads.filter(l => ['silent','rejector'].includes(l.kind))) {
    const body = { characterId:lead.id, channel:'phone', memory, userMessage:'' };
    const pickup = await post('/api/npc/respond', body);
    assert.equal(pickup.status, 200);
    if (lead.kind === 'silent') {
      assert.equal(pickup.json.leadOutcome, 'no_answer'); assert.equal(pickup.json.action, 'hang_up');
    } else {
      assert.equal(pickup.json.action, 'stay'); assert.equal(pickup.json.leadOutcome, 'called');
      const rejected = await post('/api/npc/respond', { ...body, userMessage:'Hello from CareerSim.' });
      assert.equal(rejected.json.leadOutcome, 'rejected'); assert.equal(rejected.json.action, 'hang_up');
    }
  }
  assert.equal(calls, 0);
});

test('invalid API input returns 400 and cannot mutate lead kind or generate an invented /ai contract', async t => {
  const { post } = await service(t);
  for (const route of ['/api/npc/respond','/api/meeting/question','/api/evaluate']) assert.equal((await post(route, { memory:{} })).status, 400);
  assert.equal((await post('/api/ai/chat', {})).status, 404);
  const memory = createInitialMemory('sales'); memory.leads[0].kind = 'bakery';
  const result = await post('/api/npc/respond', { characterId:'lead_1', memory, userMessage:'Hello' });
  assert.equal(result.json.leadOutcome, 'rejected');
  const locked = await post('/api/npc/respond', { characterId:'lead_29', memory, userMessage:'Please come to our office for help' });
  assert.equal(locked.json.scheduleWalkIn, undefined);
});

for (const role of ['sales', 'analyst']) test(`${role === 'sales' ? 'Sales' : 'Product Analyst'} full scripted API playthrough reaches a scored debrief and clean retry`, async t => {
  const { post } = await service(t);
  let memory = createInitialMemory(role, 1);
  const update = patch => { memory = trackMemoryChange(memory, { ...memory, ...patch }); };
  async function talk(id, text, channel = 'phone') {
    update({ dialogueLog: [...memory.dialogueLog, { id:`d-${memory.dialogueLog.length}`, speaker:'student', speakerLabel:'Student', channel, text, conversationWith:id, timestamp:1 }] });
    const response = await post('/api/npc/respond', { characterId:id, userMessage:text, channel, memory,
      ...(channel === 'desk' ? { space:office(id) } : {}) });
    assert.equal(response.status,200);
    const reply=response.json;
    update({
      agencyDirectoryUnlocked: memory.agencyDirectoryUnlocked || Boolean(reply.unlockDirectory),
      walkInsBooked: { bakery: memory.walkInsBooked.bakery || reply.scheduleWalkIn==='bakery', cafe: memory.walkInsBooked.cafe || reply.scheduleWalkIn==='cafe' },
      furnitureDealHeard: memory.furnitureDealHeard || reply.leadOutcome==='phone_deal',
      leads: memory.leads.map(l => l.id===id && reply.leadOutcome ? {...l,status:reply.leadOutcome} : l),
    });
    return reply;
  }
  update({ handbookOpened:true, pcUnlocked:{desk:true,colleague:false} });
  if (role==='sales') {
    assert.equal((await talk('lead_1','')).action,'stay');
    assert.equal((await talk('lead_1','Hello from CareerSim')).leadOutcome,'rejected');
    assert.equal((await talk('lead_3','')).leadOutcome,'no_answer');
    await talk('agency','Hi from CareerSim, please send 25 more numbers.');
    assert.equal(memory.agencyDirectoryUnlocked,true);
    await talk('lead_29','Hello Auntie, we can help with bakery posters and a simple website. Please visit our office.');
    await talk('lead_37','We can fix your cafe Wi-Fi and network gear quickly. Please come to our office.');
    await talk('lead_44','');
    assert.deepEqual(memory.walkInsBooked,{bakery:true,cafe:true}); assert.equal(memory.furnitureDealHeard,true);
    update({crmEntries: [{id:'crm-bakery',clientName:'Bakery Auntie Mei Lin',source:'Cold Call',requirements:'100 customers need posters, ads and a selling website',budgetOrTimeline:'RM 2,200',potential:'High',folder:'Hot Leads'}],salesReportSubmitted:true,salesSummaryReport:'Three buyers. Check the cafe deadline and Tan lift sizes before promising delivery.'});
  } else {
    update({clientRequestsRead:true});
    await talk('mock_sales','Which facts should I check before making a plan?','desk');
    update({elapsedSeconds:700,techSpec:{...memory.techSpec,clientProblem:'Bakery orders are on paper; cafe Wi-Fi drops; sofas do not fit lifts.',proposedSolution:'Posters and online cake orders; separate guest Wi-Fi; lift size and delivery booking.',coreFeatures:'Start with two jobs and place loyalty rewards in phase two.',technicalRequirements:'Check room and lift sizes before payment. Keep staff and guest Wi-Fi separate.'}});
    assert.equal(memory.eventFlags.jobCapacity,2);
  }
  update({notes:'Bakery has 100 customers and RM 2,200 for posters, ads and a website. Cafe needs Wi-Fi and network gear in six weeks for RM 5,000. Furniture needs a lift size check and delivery slots.'});
  update({laptopState:'carrying'}); update({laptopState:'meeting_table',elapsedSeconds:1200});
  const pitch='Bakery has 100 customers and RM 2,200. Cafe needs separate guest Wi-Fi and network gear within six weeks for RM 5,000. Check furniture lift sizes before payment and agree a delivery date with the team.';
  update({meetingStarted:true,meetingTranscript:[pitch],meetingExchangeCount:1});
  const question=await post('/api/meeting/question',{speaker:'boss',studentPitchText:pitch,memory,currentSlideIndex:0});
  assert.equal(question.status,200); assert.equal(question.json.fallback,true);
  const report=await post('/api/evaluate',{memory});
  assert.equal(report.status,200); assert.ok(report.json.overallScore>0); assert.ok(report.json.overallScore<=computeActivityMetrics(memory).maxAllowedScore);
  assert.ok(memory.eventLog.some(e=>e.eventId==='B-02')); assert.ok(memory.learnCardIds.includes('pitch'));
  const retry=createInitialMemory(role,2);
  assert.equal((await post('/api/evaluate',{memory:retry})).json.overallScore,0);
});

test('POST /api/stt validates audio payload and returns friendly 503 when STT keys are unset', async t => {
  const { post } = await service(t, { env: {} });
  const empty = await post('/api/stt', {});
  assert.equal(empty.status, 400);
  const sampleBase64 = Buffer.from('fake-webm-audio-data').toString('base64');
  const unconfigured = await post('/api/stt', { audioBase64: sampleBase64, mimeType: 'audio/webm' });
  assert.equal(unconfigured.status, 503);
  assert.match(unconfigured.json.error, /not configured/i);
});
