import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIProvider, parseStructuredJson } from '../providers.ts';
import { npcResponseSchema } from '../prompts.ts';
import { serverEnvPath, providerHealth } from '../config.ts';
import { fileURLToPath } from 'node:url';

const value = { spokenResponse: 'Hello there.', action: 'stay', emotion: 'neutral', unlockDirectory: false, leadOutcome: null, scheduleWalkIn: null };
const request = { contents: 'Hello', systemInstruction: 'Reply in plain words.', schemaName: 'npc_reply', responseSchema: npcResponseSchema };

test('Gemini official SDK sends the configured key, model and JSON schema server-side', async t => {
  let called = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    called = true;
    assert.match(String(url), /generativelanguage\.googleapis\.com.*models\/gemini-test:generateContent/);
    const headers = new Headers(options.headers);
    assert.equal(headers.get('x-goog-api-key'), 'fake-gemini-test');
    const body = JSON.parse(options.body);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.deepEqual(body.generationConfig.responseJsonSchema, npcResponseSchema);
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(value) }] }, finishReason: 'STOP' }] });
  });
  const provider = createAIProvider({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fake-gemini-test', GEMINI_MODEL: 'gemini-test' });
  assert.deepEqual(await provider.generate(request), value);
  assert.equal(called, true);
});

test('Gemini deadline satisfies its 10-second minimum and fits inside the route fallback deadline', async () => {
  const signal = new AbortController().signal;
  const provider = createAIProvider({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fake', GEMINI_MODEL: 'gemini-test' }, {
    gemini: () => ({ models: { generateContent: async ({ config }) => {
      assert.equal(config.abortSignal, signal);
      assert.ok(config.httpOptions.timeout >= 10000);
      assert.ok(config.httpOptions.timeout < 18000);
      assert.equal(config.httpOptions.retryOptions.attempts, 1);
      return { text: JSON.stringify(value) };
    } } }),
  });
  assert.deepEqual(await provider.generate({ ...request, signal }), value);
});

test('OpenAI cancels its upstream request and skips retries after the browser leaves', async () => {
  const controller = new AbortController();
  let attempts = 0;
  const provider = createAIProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-key' }, {
    fetch: async (_url, init) => {
      attempts++;
      controller.abort();
      assert.equal(init.signal.aborted, true);
      return new Response('', { status: 503 });
    },
  });
  await assert.rejects(provider.generate({ ...request, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(attempts, 1);
});

test('OpenAI reuses Responses API adapter and configured model', async () => {
  const provider = createAIProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'fake-openai', OPENAI_MODEL: 'openai-test' }, {
    fetch: async (url, init) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(init.body);
      assert.equal(body.model, 'openai-test'); assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
    },
  });
  assert.deepEqual(await provider.generate(request), value);
});

test('missing keys, missing Gemini model and invalid provider fail without network calls', async () => {
  for (const env of [{ AI_PROVIDER: 'gemini' }, { AI_PROVIDER: 'openai' }, { AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fake' }]) {
    await assert.rejects(createAIProvider(env).generate(request));
  }
  assert.throws(() => createAIProvider({ AI_PROVIDER: 'invalid' }), /Unsupported/);
});

test('provider switching never uses the other provider key', () => {
  const env = { GEMINI_API_KEY: 'fake-g', OPENAI_API_KEY: 'fake-o', AI_PROVIDER: 'gemini' };
  assert.equal(createAIProvider(env).name, 'gemini');
  env.AI_PROVIDER = 'openai'; assert.equal(createAIProvider(env).name, 'openai');
  env.OPENAI_API_KEY = ''; assert.equal(providerHealth(env).hasApiKey, false);
  assert.equal(providerHealth(env).keyAvailability.gemini, true);
});

test('structured JSON parsing accepts fenced JSON and rejects wrong types, extra fields and invalid actions', () => {
  assert.deepEqual(parseStructuredJson('```json\n' + JSON.stringify(value) + '\n```', npcResponseSchema), value);
  for (const raw of ['not JSON', 'null', '[]', JSON.stringify({ ...value, action: 'teleport' }), JSON.stringify({ ...value, spokenResponse: 2 }), JSON.stringify({ ...value, privateKey: 'fake' })]) {
    assert.throws(() => parseStructuredJson(raw, npcResponseSchema));
  }
  for (const text of ['', '   ', 'x'.repeat(1201)]) {
    assert.throws(() => parseStructuredJson(JSON.stringify({ ...value, spokenResponse: text }), npcResponseSchema));
  }
});

test('server .env path is anchored to the server project regardless of cwd', () => {
  assert.equal(serverEnvPath, fileURLToPath(new URL('../.env', import.meta.url)));
  assert.ok(!serverEnvPath.endsWith('ai/.env'));
});

test('OpenAI transient failure retries once then succeeds; refusal and incomplete JSON fail', async () => {
  let attempts = 0;
  const provider = createAIProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'fake' }, { fetch: async () => {
    attempts++;
    return attempts === 1 ? new Response('', { status: 503 }) : Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
  } });
  assert.deepEqual(await provider.generate(request), value); assert.equal(attempts, 2);
  await assert.rejects(createAIProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'fake' }, { fetch: async () => Response.json({ status: 'incomplete', output: [] }) }).generate(request));
});
