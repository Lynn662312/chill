// Run only after the owner has rotated the key and enabled it in the server's local .env.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { localSpeechConfig } from '../config.ts';
import { createInitialMemory } from '../src/logic/simulationRules.ts';

assert.ok(localSpeechConfig().ELEVENLABS_API_KEY, 'Live speech requires a newly rotated ELEVENLABS_API_KEY and ELEVENLABS_KEY_ROTATED=true in the server project .env.');
// Scripted text keeps this check independent of text-provider credit or availability.
const app = await createSimulationApp({ serveFrontend: false, env: {} });
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const memory = createInitialMemory('sales');
  const caller = memory.leads.find(lead => lead.kind === 'rejector');
  let cookie;
  for (const [channel, route, input] of [
    ['office', 'npc/respond', { characterId: 'manager' }],
    ['phone', 'npc/respond', { channel: 'phone', characterId: caller.id, userMessage: 'Hello, is now a good time?' }],
    ['meeting', 'meeting/question', { speaker: 'boss', studentPitchText: 'I checked the customer budget.' }],
  ]) {
    const response = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) },
      body: JSON.stringify({ memory, ...input }), signal: AbortSignal.timeout(20000) });
    assert.equal(response.status, 200);
    const reply = await response.json();
    assert.ok(reply.spokenResponse?.trim() && reply.audioId, channel + ' must have a caption and an approved audio receipt.');
    cookie ??= response.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    const audio = await fetch(base + 'speech/' + reply.audioId, { headers: { cookie }, signal: AbortSignal.timeout(18000) });
    assert.equal(audio.status, 200, channel + ' did not receive live audio.');
    assert.equal(audio.headers.get('content-type')?.split(';')[0], 'audio/mpeg');
    const bytes = new Uint8Array(await audio.arrayBuffer());
    assert.ok(bytes.length > 128 && ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)
      || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)), channel + ' response is not MP3 audio.');
    console.log('PASS live ElevenLabs ' + channel + ' MP3 and independent caption.');
  }
} finally {
  const closed = new Promise(resolve => server.close(resolve));
  server.closeAllConnections();
  await closed;
}
