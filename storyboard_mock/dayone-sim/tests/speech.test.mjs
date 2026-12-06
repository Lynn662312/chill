import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createSimulationApp } from '../server.ts';
import { createInitialMemory } from '../src/logic/simulationRules.ts';
import { voiceEngine } from '../src/audio/voiceEngine.ts';
import { localSpeechConfig } from '../config.ts';

test('live speech requires rotation confirmed in the same local file as the credential', () => {
  assert.equal(localSpeechConfig({}).ELEVENLABS_API_KEY, undefined);
  assert.equal(localSpeechConfig({ ELEVENLABS_API_KEY: 'retired-test-value' }).ELEVENLABS_API_KEY, undefined);
  assert.equal(localSpeechConfig({ ELEVENLABS_KEY_ROTATED: 'true' }).ELEVENLABS_API_KEY, undefined);
  assert.equal(localSpeechConfig({ ELEVENLABS_KEY_ROTATED: 'true', ELEVENLABS_API_KEY: 'rotated-test-value' }).ELEVENLABS_API_KEY, 'rotated-test-value');
});

// No request in this suite uses project credentials or a live voice service.
async function speechServer(t, configured = true) {
  const env = { ELEVENLABS_API_KEY: configured ? 'synthetic-voice-credential' : '' };
  const upstream = [];
  let failure = false;
  const speechFetch = async (url, init) => {
    assert.equal(new URL(url).origin, 'https://api.elevenlabs.io');
    assert.equal(init.headers['xi-api-key'], 'synthetic-voice-credential');
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(init.body);
    assert.equal(body.model_id, 'eleven_flash_v2_5');
    upstream.push({ url, ...body });
    if (failure) return new Response('private upstream error', { status: 403 });
    return new Response(Uint8Array.of(73,68,51,4,0,0,0,0,0,0), { headers: { 'content-type': 'audio/mpeg' } });
  };
  const app = await createSimulationApp({ env, speechFetch, serveFrontend: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie;
  const post = async (path, data) => {
    const response = await fetch(base + '/api/' + path, { method: 'POST', headers: {
      'content-type': 'application/json', ...(cookie ? { cookie } : {}),
    }, body: JSON.stringify(data) });
    assert.equal(response.status, 200);
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) {
      assert.match(setCookie, /HttpOnly/);
      assert.match(setCookie, /SameSite=Strict/);
      cookie = setCookie.split(';')[0];
    }
    return response.json();
  };
  const play = (id, own = true) => fetch(base + '/api/speech/' + id, { headers: own && cookie ? { cookie } : {} });
  return { post, play, upstream, setFailure() { failure = true; } };
}

test('approved office, phone and meeting lines use their verified voices via private same-origin audio', async t => {
  const { post, play, upstream } = await speechServer(t);
  const memory = createInitialMemory('sales');
  const office = await post('npc/respond', { characterId: 'manager', memory });
  const caller = memory.leads.find(l => l.kind === 'rejector');
  const phone = await post('npc/respond', { channel: 'phone', characterId: caller.id, memory, userMessage: 'Hello there' });
  const meeting = await post('meeting/question', { speaker: 'boss', memory });
  assert.equal(upstream.length, 0); // Captions arrive before synthesis.
  const speakers = ['EXAVITQu4vr4xnSDxMaL', 'N2lVS1w4EtoT3dr4eOWO', 'JBFqnCBsd6RMkjVDRZzb'];
  for (const [index, reply] of [office, phone, meeting].entries()) {
    assert.ok(reply.spokenResponse && reply.audioId);
    assert.doesNotMatch(JSON.stringify(reply), /synthetic-voice|elevenlabs\.io|xi-api-key/);
    assert.equal((await play(reply.audioId, false)).status, 404);
    const responses = await Promise.all([play(reply.audioId), play(reply.audioId)]);
    for (const res of responses) {
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type'), 'audio/mpeg');
      assert.match(res.headers.get('cache-control'), /private, no-store/);
      assert.deepEqual([...new Uint8Array(await res.arrayBuffer()).slice(0,3)], [73,68,51]);
    }
    assert.equal(upstream.length, index + 1);
    assert.ok(upstream[index].url.includes('/' + speakers[index] + '?'));
    assert.equal(upstream[index].text, reply.spokenResponse);
  }
  const noAnswer = await post('npc/respond', { channel: 'phone', characterId: memory.leads.find(l => l.kind === 'silent').id, memory });
  assert.equal(noAnswer.audioId, undefined);
  await post('evaluate', { memory });
  assert.equal((await play(phone.audioId)).status, 404);
});

test('the three Sales buyer numbers use the same voices as their named contacts', async t => {
  const { post, play, upstream } = await speechServer(t);
  const sales = createInitialMemory('sales');
  const analyst = createInitialMemory('analyst');
  for (const [lead, contact, channel, voiceId] of [
    ['lead_29', 'customer_handicraft', 'desk', 'pFZP5JQG7iQjIQuC4Bku'],
    ['lead_37', 'customer_cafe', 'desk', 'FGY2WhTYpPnrIDTdsKH5'],
    ['lead_44', 'customer_furniture', 'phone', 'pqHfZKP75CvOlQylNhV4'],
  ]) {
    for (const input of [
      { characterId: lead, channel: 'phone', memory: sales },
      { characterId: contact, channel, memory: analyst },
    ]) {
      const reply = await post('npc/respond', input);
      assert.equal((await play(reply.audioId)).status, 200);
      assert.equal(new URL(upstream.at(-1).url).pathname.split('/').at(-1), voiceId);
    }
  }
});

test('missing speech key or unavailable upstream preserves the original caption and the game response', async t => {
  const memory = createInitialMemory('analyst');
  const offline = await speechServer(t, false);
  const local = await offline.post('meeting/question', { speaker: 'boss', memory });
  assert.ok(local.spokenResponse);
  assert.equal(local.audioId, undefined);
  const active = await speechServer(t);
  active.setFailure();
  const reply = await active.post('meeting/question', { speaker: 'boss', memory });
  assert.equal(reply.spokenResponse, local.spokenResponse);
  const res = await active.play(reply.audioId);
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /synthetic-voice|private upstream/);
  assert.ok((await active.post('npc/respond', { characterId: 'manager', memory })).spokenResponse);
});

test('voice player handles MP3, native fallback, repeat and cancellation without completing an old call', async t => {
  const clips = [], utterances = [];
  class MockAudio {
    constructor() { clips.push(this); }
    play() { this.onplaying?.(); return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() {}
  }
  const globals = { Audio: MockAudio, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    window: { speechSynthesis: { cancel() {}, getVoices: () => [], speak: u => { utterances.push(u); u.onstart?.(); } } } };
  const previous = Object.fromEntries(Object.keys(globals).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  Object.assign(globalThis, globals);
  t.after(() => {
    voiceEngine.stopSpeaking();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  });
  let started = 0, ended = 0;
  voiceEngine.speakAsCharacter('boss', 'We can meet now.', { audioId:'office', onStart: () => started++, onEnd: () => ended++ });
  assert.equal(clips[0].src, '/api/speech/office');
  clips[0].onended();
  assert.equal(ended, 1);
  voiceEngine.repeatSpeech();
  assert.equal(clips[1].src, '/api/speech/office');
  const oldEnd = clips[1].onended;
  voiceEngine.speakAsCharacter('lead_29', 'My cake orders.', { audioId:'phone', isPhone:true, onEnd: () => ended++ });
  oldEnd();
  assert.equal(ended, 1);
  clips[2].onerror();
  assert.equal(utterances.length, 1);
  assert.equal(utterances[0].text, 'My cake orders.');
  utterances[0].onend();
  assert.equal(ended, 2);
  voiceEngine.speakAsCharacter('manager', 'Present your client_requests.', { onStart: () => started++ });
  assert.equal(utterances[1].text, 'Present your client requests.');
  assert.equal(started, 3);
  voiceEngine.stopSpeaking();
  voiceEngine.repeatSpeech();
  assert.equal(utterances.length, 2);
});

test('doctor simulation characters route to their tailored ElevenLabs voices via /api/doctor/respond and /api/doctor/speak', async t => {
  const { post, play, upstream } = await speechServer(t);
  const expected = [
    ['dr-tan', 'onwK4e9ZLuTAKqWW03F9'],
    ['dr-farah', 'Xb7hH8MSUJpSbSDYk0k2'],
    ['nurse-aina', 'hpp4J3VqNfWAUOO0d1Us'],
    ['nurse-ravi', 'cjVigY5qzO86Huf0OWal'],
    ['nurse-mei', 'XrExE9yKIg1WjnnlVkGX'],
    ['patient-lim', 'iP95p4xoKVk53GoZ742B'],
  ];
  for (const [speaker, voiceId] of expected) {
    const reply = await post('doctor/respond', { speaker, userMessage: 'Good morning, how is Mr. Lim doing?' });
    assert.ok(reply.spokenResponse && reply.audioId, `Missing reply or audioId for ${speaker}`);
    const audioRes = await play(reply.audioId);
    assert.equal(audioRes.status, 200);
    assert.equal(new URL(upstream.at(-1).url).pathname.split('/').at(-1), voiceId);
  }
  const cue = await post('doctor/speak', { speaker: 'dr-farah', text: 'All four lignocaine wheals are in. Vitals steady.' });
  assert.ok(cue.audioId);
  assert.equal((await play(cue.audioId)).status, 200);
  assert.equal(new URL(upstream.at(-1).url).pathname.split('/').at(-1), 'Xb7hH8MSUJpSbSDYk0k2');
});
