// Server-only adapter for the three simulation endpoints. Uses Node's built-in fetch.
import { setTimeout as delay } from 'node:timers/promises';

export async function generateStructuredJson(params: {
  signal?: AbortSignal;
  contents: string;
  systemInstruction: string;
  schemaName: string;
  responseSchema: Record<string, unknown>;
}, env: NodeJS.ProcessEnv = process.env, requestFetch: typeof fetch = fetch): Promise<string> {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error('OPENAI_API_KEY is missing.');
  const body = JSON.stringify({
    model: env.OPENAI_MODEL?.trim() || 'gpt-5.4-mini',
    store: false,
    instructions: params.systemInstruction,
    input: params.contents,
    text: { format: { type: 'json_schema', name: params.schemaName, strict: true, schema: params.responseSchema } },
  });
  for (let attempt = 0; ; attempt++) {
    params.signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(8000);
    const response = await requestFetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body, signal: params.signal ? AbortSignal.any([params.signal, timeout]) : timeout,
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (attempt === 0 && [429, 502, 503, 504].includes(response.status)) {
        await delay(400, undefined, { signal: params.signal });
        continue;
      }
      throw Object.assign(new Error('OpenAI returned HTTP ' + response.status), { status: response.status });
    }
    const result = await response.json() as {
      status: string;
      output?: { type: string; content?: { type: string; text?: string }[] }[];
    };
    const text = result.output?.filter(item => item.type === 'message')
      .flatMap(item => item.content ?? []).filter(part => part.type === 'output_text')
      .map(part => part.text).join('');
    if (result.status !== 'completed' || !text) throw new Error('OpenAI returned no completed response.');
    return text;
  }
}
