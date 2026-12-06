// Explicit opt-in. Only synthetic shift data is sent to the selected text provider.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { createInitialMemory } from '../src/logic/simulationRules.ts';
import { deterministicEvaluation } from '../src/logic/fallbacks.ts';

const provider = process.argv[2];
assert.ok(['openai', 'gemini'].includes(provider), 'Specify openai or gemini.');
const app = await createSimulationApp({ serveFrontend: false, env: { ...process.env, AI_PROVIDER: provider, ELEVENLABS_API_KEY: '' },
  speechFetch: () => { throw new Error('Text provider smoke must never request audio.'); } });
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const health = await (await fetch(base + '/api/health')).json();
  assert.equal(health.provider, provider);
  assert.ok(health.hasApiKey && health.hasModel, 'Configure the selected provider in the server project.');
  console.log('PASS /api/health selected ' + provider + ' with a configured key and model.');
  async function live(route, input) {
    const start = performance.now();
    const response = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.fallback, false, route + ' used scripted fallback (' + (result.fallbackReason ?? 'unknown') + ').');
    console.log('PASS live ' + route + ' in ' + Math.round(performance.now() - start) + ' ms (fallback=false).');
    return result;
  }
  const memory = createInitialMemory('analyst');
  const result = await live('/api/npc/respond', {
      channel: 'desk', memory, userMessage: 'What does your bakery need help with today?',
      space: { userPos: { x: 0, y: 1.5, z: 0 }, wallOccluders: [], npcs: [
        { id: 'customer_handicraft', active: true, position: { x: 3, y: 1.5, z: 0 } },
      ] },
  });
  assert.equal(result.routing, 'selected');
  assert.equal(result.targetId, 'customer_handicraft');
  assert.ok(result.spokenResponse?.trim() && result.action && result.emotion);
  memory.clientRequestsRead = true;
  memory.notes = 'The bakery wants help with online cake orders and posters. Confirm the budget before choosing a plan.';
  const pitch = 'I would confirm the bakery budget first.';
  memory.meetingTranscript = [pitch];
  memory.dialogueLog = [
    { id: '1', speaker: 'customer_handicraft', speakerLabel: 'Bakery owner', channel: 'desk', text: result.spokenResponse, timestamp: 1 },
    { id: '2', speaker: 'student', speakerLabel: 'Student', channel: 'meeting', text: pitch, timestamp: 2 },
  ];
  const question = await live('/api/meeting/question', { speaker: 'boss', studentPitchText: pitch, memory });
  assert.ok(question.spokenResponse?.trim() && question.action && question.emotion);
  const grade = await live('/api/evaluate', { memory });
  const expected = deterministicEvaluation(memory);
  assert.equal(grade.overallScore, expected.overallScore);
  assert.deepEqual(grade.breakdown, expected.breakdown);
  for (const field of ['whatYouDidGreat', 'whatToImprove', 'careerFitExplanation']) assert.equal(grade[field].match(/[.!?]+/g)?.length, 2);
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
