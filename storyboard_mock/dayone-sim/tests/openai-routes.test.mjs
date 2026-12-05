import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { createInitialMemory } from '../src/logic/simulationRules.ts';

test('the deployed API uses OpenAI for dialogue, meeting questions and active shifts', async t => {
  const keys = ['NODE_ENV','AI_PROVIDER','OPENAI_API_KEY','OPENAI_MODEL'];
  const previous = keys.map(k => process.env[k]);
  t.after(() => keys.forEach((k,i) => {
    if (previous[i] === undefined) delete process.env[k];
    else process.env[k]=previous[i];
  }));
  process.env.NODE_ENV='production';
  process.env.AI_PROVIDER='openai';
  process.env.OPENAI_API_KEY='local-test-key';
  process.env.OPENAI_MODEL='test-model';
  const requests=[];
  const http=globalThis.fetch;
  t.mock.method(globalThis,'fetch',async (url, options) => {
    assert.equal(String(url),'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization,'Bearer local-test-key');
    const body=JSON.parse(options.body);
    requests.push(body);
    assert.equal(body.model,'test-model');
    assert.equal(body.store,false);
    assert.equal(body.text.format.type,'json_schema');
    assert.equal(body.text.format.strict,true);
    const schema=body.text.format.schema;
    assert.equal(schema.additionalProperties,false);
    assert.deepEqual(Object.keys(schema.properties).sort(),[...schema.required].sort());
    const reply=body.text.format.name==='npc_reply' ?
      {spokenResponse:'Tell me what changed.',action:'stay',emotion:'neutral',unlockDirectory:false,leadOutcome:null,scheduleWalkIn:null} :
      {overallScore:100,breakdown:{communication:20,listeningAndNotes:20,thinkingAndOrganization:20,composureUnderPressure:20},
        whatYouDidGreat:'You wrote a note. You recorded a budget.',whatToImprove:'Ask for a date. Confirm the scope.',
        careerFitRole:'sales',careerFitExplanation:'You listen carefully. You can follow up.'};
    return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(reply)}]}]});
  });
  const app=await createSimulationApp();
  const server=app.listen(0,'127.0.0.1');
  t.after(() => new Promise(resolve=>server.close(resolve)));
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const post=async (route,body) => http(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const memory=createInitialMemory('sales');
  const health = await (await http(base+'/api/health')).json();
  assert.equal(health.ok, true);
  assert.equal(health.hasApiKey, true);
  assert.equal(health.provider, 'openai');
  assert.equal((await (await post('/api/evaluate',{memory})).json()).overallScore,0);
  assert.equal(requests.length,0);
  const space={userPos:{x:0,y:1.5,z:0},npcs:[{id:'manager',position:{x:4,y:1.5,z:0},active:true}],wallOccluders:[]};
  const npc=await (await post('/api/npc/respond',{characterId:'manager',userMessage:'Where do I start?',memory,space})).json();
  assert.equal(npc.spokenResponse,'Tell me what changed.');
  assert.ok(!('scheduleWalkIn' in npc));
  const question=await (await post('/api/meeting/question',{speaker:'boss',studentPitchText:'Here is my plan.',memory})).json();
  assert.equal(question.action,'stay');
  memory.notes='TimberKing has a budget of RM 5000. Check the lift size before delivery.';
  const report=await (await post('/api/evaluate',{memory})).json();
  assert.ok(report.overallScore>0 && report.overallScore<100);
  assert.deepEqual(requests.map(r=>r.text.format.name),['npc_reply','npc_reply','shift_evaluation']);
  delete process.env.OPENAI_API_KEY;
  assert.equal((await (await http(base+'/api/health')).json()).hasApiKey,false);
  const error=await post('/api/npc/respond',{characterId:'manager',memory});
  assert.equal(error.status,200);
  assert.equal((await error.json()).fallback,true);
  assert.equal(requests.length,3);
});
