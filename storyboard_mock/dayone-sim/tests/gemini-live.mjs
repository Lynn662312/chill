// Explicit opt-in. Only synthetic shift data is sent to the configured Gemini project.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { createInitialMemory } from '../src/logic/simulationRules.ts';

const app = await createSimulationApp({ serveFrontend: false });
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const health = await (await fetch(base + '/api/health')).json();
  assert.equal(health.provider, 'gemini', 'Select Gemini in the server project configuration.');
  assert.ok(health.hasApiKey && health.hasModel, 'Set GEMINI_API_KEY and GEMINI_MODEL in the server project.');
  const start = performance.now();
  const response = await fetch(base + '/api/npc/respond', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      channel: 'desk', memory: createInitialMemory('analyst'), userMessage: 'What does your bakery need help with today?',
      space: { userPos: { x: 0, y: 1.5, z: 0 }, wallOccluders: [], npcs: [
        { id: 'customer_handicraft', active: true, position: { x: 3, y: 1.5, z: 0 } },
      ] },
    }),
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.routing, 'selected');
  assert.equal(result.targetId, 'customer_handicraft');
  assert.equal(result.fallback, false, 'The API used a scripted reply. Check Gemini model access, quota and connectivity.');
  assert.ok(result.spokenResponse?.trim() && result.action && result.emotion);
  console.log('PASS live Gemini returned structured Analyst visitor dialogue in ' + Math.round(performance.now() - start) + ' ms (fallback=false).');
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
