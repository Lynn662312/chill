import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialMemory, computeActivityMetrics, normalizeEvaluationReport, getActiveCharacterList } from './simulationRules.ts';
import { selectConversationTarget, distance3D, wallBlocks, type ConversationSpace } from './conversationRouting.ts';
import { trackMemoryChange, runSimulationEvents, SIMULATION_EVENTS } from './simulationEvents.ts';
import { deterministicEvaluation } from './fallbacks.ts';
import { SessionScope } from './sessionScope.ts';

test('3D distance, exact cutoff, inactive targets and nearest-only stable ties', () => {
  assert.equal(distance3D({x:0,y:0,z:0},{x:0,y:12,z:9}),15);
  const space: ConversationSpace = { userPos:{x:0,y:0,z:0}, wallOccluders:[], npcs:[
    {id:'boss',active:true,position:{x:0,y:12,z:9}}, {id:'manager',active:false,position:{x:1,y:0,z:0}},
  ] };
  assert.equal(selectConversationTarget(space),null);
  space.npcs.push({id:'customer_cafe',active:true,position:{x:3,y:0,z:0}}, {id:'customer_handicraft',active:true,position:{x:2,y:0,z:0}});
  assert.equal(selectConversationTarget(space)?.id,'customer_handicraft');
});

test('walls, partitions, closed doors and grazing corners block; open doors and lines above walls pass', () => {
  const from={x:0,y:1,z:0}, to={x:4,y:1,z:0};
  for (const kind of ['wall','partition','door'] as const) {
    const wall={id:'w',kind,min:{x:2,y:0,z:-1},max:{x:2.1,y:3,z:1}};
    assert.equal(wallBlocks(from,to,wall),true);
    assert.equal(wallBlocks({x:0,y:4,z:0},{x:4,y:4,z:0},wall),false);
    assert.equal(wallBlocks({x:0,y:1,z:1},{x:4,y:1,z:1},wall),true);
  }
  assert.equal(wallBlocks(from,to,{id:'d',kind:'door',open:true,min:{x:2,y:0,z:-1},max:{x:2.1,y:3,z:1}}),false);
});

test('events are data-driven, fire once, collect cards and keep idle timed events unscored', () => {
  assert.ok(SIMULATION_EVENTS.every(e => e.id && e.trigger && e.effects && e.skillTags && e.fallbackNpcLines.length && e.debrief));
  const original=createInitialMemory('analyst',1);
  const timed=runSimulationEvents({...original,elapsedSeconds:700});
  assert.equal(timed.eventFlags.jobCapacity,2); assert.equal(timed.eventFlags.scopeChangeRequested,true);
  assert.equal(timed.eventLog.length,2); assert.equal(runSimulationEvents(timed).eventLog.length,2);
  assert.equal(deterministicEvaluation(timed).overallScore,0);
  const worked=trackMemoryChange(timed,{...timed,clientRequestsRead:true,notes:'Bakery has 100 customers and wants posters.'});
  assert.ok(worked.learnCardIds.includes('evidence')); assert.ok(worked.actionLog.some(a=>a.actionId==='notes_written'));
  assert.equal(original.eventLog.length,0);
});

test('clean retry and role switch clear notes, calls, logs, learned cards, flags and reflections', () => {
  const old=createInitialMemory('sales',1);
  old.notes='Customer data'; old.leads[0].status='rejected'; old.eventFlags.old=true;
  old.reflection={enjoyed:'Calls',drained:'Typing',tryAgain:'Yes'};
  for (const role of ['sales','analyst'] as const) {
    const fresh=trackMemoryChange(old,createInitialMemory(role,2));
    assert.equal(fresh.notes,''); assert.equal(fresh.reflection,null);
    assert.equal(fresh.leads.every(l=>l.status==='uncontacted'),true);
    assert.deepEqual(fresh.actionLog,[]); assert.deepEqual(fresh.eventLog,[]);
    assert.deepEqual(fresh.eventFlags,{}); assert.deepEqual(fresh.learnCardIds,[]);
    assert.equal(computeActivityMetrics(fresh).hasAnyActivity,false);
  }
  assert.equal(getActiveCharacterList('sales').includes('mock_sales'),false);
  assert.equal(getActiveCharacterList('analyst').includes('mock_sales'),true);
});

test('retry cancels delayed arrivals and invalidates pending request and voice callbacks', async t => {
  const scope=new SessionScope(); let arrivals=0;
  const old=scope.token(); scope.later(()=>arrivals++,5);
  let aborted=false;
  t.mock.method(globalThis,'fetch',async (_url: RequestInfo | URL,init?: RequestInit)=>new Promise<Response>((_resolve,reject)=>{
    init?.signal?.addEventListener('abort',()=>{aborted=true;reject(new Error('aborted'));});
  }));
  const request=scope.fetch('/api/npc/respond',{});
  scope.reset(); await assert.rejects(request);
  await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(arrivals,0); assert.equal(aborted,true); assert.equal(scope.isCurrent(old),false);
});

test('pause retains timer remainders and cannot advance deadlines, arrivals or reminders', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let wall = 0;
  t.mock.method(performance, 'now', () => wall);
  const advance = (ms: number) => { wall += ms; t.mock.timers.tick(ms); };
  const scope = new SessionScope();
  let memory = { ...createInitialMemory('sales'), elapsedSeconds: 1199 };
  let arrivals = 0, reminders = 0;
  scope.later(() => { memory = trackMemoryChange(memory, { ...memory, elapsedSeconds: 1200 }); }, 1000);
  scope.later(() => arrivals++, 600);
  scope.later(() => reminders++, 1400);
  advance(400);
  scope.pause(); scope.pause();
  advance(20 * 60 * 1000);
  assert.equal(memory.elapsedSeconds, 1199);
  assert.equal(arrivals + reminders, 0);
  scope.resume();
  advance(199); assert.equal(arrivals, 0);
  advance(1); assert.equal(arrivals, 1);
  advance(399); assert.equal(memory.elapsedSeconds, 1199);
  advance(1); assert.equal(memory.elapsedSeconds, 1200);
  advance(400); assert.equal(reminders, 1);
  scope.reset(); advance(99999); assert.equal(reminders, 1);
});

test('late replies remain stale after pause/resume and reset, even when a transport ignores abort', async t => {
  const scope = new SessionScope();
  let resolveReply!: (response: Response) => void;
  let signal: AbortSignal | undefined;
  t.mock.method(globalThis, 'fetch', (_url: RequestInfo | URL, init?: RequestInit) => {
    signal = init?.signal ?? undefined;
    return new Promise<Response>(resolve => { resolveReply = resolve; });
  });
  const old = scope.token();
  const pending = scope.fetch('/api/npc/respond', {});
  scope.pause();
  assert.ok(signal?.aborted);
  await assert.rejects(scope.fetch('/api/meeting/question', {}), { name: 'AbortError' });
  scope.resume();
  resolveReply(new Response('{"reply":"old shift"}'));
  await pending;
  assert.equal(scope.isCurrent(old), false);
  const resumed = scope.token();
  scope.later(() => assert.fail('arrival leaked into restarted role'), 1);
  scope.reset();
  assert.equal(scope.isCurrent(resumed), false);
  assert.equal(scope.isPaused(), false);
});

test('scores always respect activity ceiling; reflection never changes scoring', () => {
  const memory=createInitialMemory('sales'); memory.notes='Budget RM 2200';
  const cap=computeActivityMetrics(memory).maxAllowedScore;
  const report=normalizeEvaluationReport({overallScore:999,breakdown:{communication:999,listeningAndNotes:999,thinkingAndOrganization:999,composureUnderPressure:999},whatYouDidGreat:'One sentence'},'sales',memory);
  assert.equal(report.overallScore,cap); assert.ok(Object.values(report.breakdown).every(v=>v<=cap));
  assert.equal((report.whatYouDidGreat.match(/[.!?]+/g)||[]).length,2);
  const before=deterministicEvaluation(memory);
  memory.reflection={enjoyed:'Nothing',drained:'All',tryAgain:'No'};
  assert.deepEqual(deterministicEvaluation(memory),before);
});
