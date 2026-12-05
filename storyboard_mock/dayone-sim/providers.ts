// Server-only. No imports from this module are allowed under src/.
import { GoogleGenAI } from '@google/genai';
import Ajv, { type ValidateFunction } from 'ajv';
import { generateStructuredJson as generateOpenAI } from './openai.ts';

export interface StructuredRequest {
  signal?: AbortSignal;
  contents: string;
  systemInstruction: string;
  schemaName: string;
  responseSchema: Record<string, unknown>;
}

export interface AIProvider {
  name: 'gemini' | 'openai';
  generate(request: StructuredRequest): Promise<Record<string, unknown>>;
}

const ajv = new Ajv({ strict: false, allErrors: false });
const validators = new WeakMap<object, ValidateFunction>();
export function parseStructuredJson(text: string, schema: Record<string, unknown>): Record<string, unknown> {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed: unknown = JSON.parse(clean);
  let validate = validators.get(schema);
  if (!validate) {
    validate = ajv.compile(schema);
    validators.set(schema, validate);
    ajv.removeSchema(schema); // Grading choices vary by shift. Keep only a weak reference to its schema.
  }
  if (!validate(parsed)) throw new Error('AI response did not match the JSON contract.');
  return parsed as Record<string, unknown>;
}

type GeminiClient = Pick<GoogleGenAI, 'models'>;
// Only fixed diagnostic labels cross the API. Provider messages can contain request details.
export function providerFailureReason(error: unknown) {
  let cause = error;
  for (let i = 0; i < 5 && cause && typeof cause === 'object'; i++) {
    const e = cause as { code?: string; status?: number; name?: string; message?: string; cause?: unknown };
    if (['EACCES', 'EPERM'].includes(e.code ?? '')) return 'network_access_denied';
    if (['ENETUNREACH', 'ECONNRESET', 'ENOTFOUND', 'ECONNREFUSED'].includes(e.code ?? '')) return 'network_unavailable';
    if (e.status === 429) return 'rate_limited';
    if (e.status === 401 || e.status === 403) return 'access_denied';
    if (e.status === 404) return 'model_unavailable';
    if (e.name === 'TimeoutError' || e.name === 'AbortError' || e.message === 'AI timeout') return 'timeout';
    cause = e.cause;
  }
  return 'provider_unavailable';
}
export function createAIProvider(
  env: NodeJS.ProcessEnv = process.env,
  dependencies: { gemini?: (key: string) => GeminiClient; fetch?: typeof fetch } = {},
): AIProvider {
  const name = env.AI_PROVIDER?.trim().toLowerCase() || 'gemini';
  if (name !== 'gemini' && name !== 'openai') throw new Error('Unsupported AI_PROVIDER.');
  return {
    name,
    async generate(request) {
      if (name === 'openai') {
        return parseStructuredJson(await generateOpenAI(request, env, dependencies.fetch), request.responseSchema);
      }
      const key = env.GEMINI_API_KEY?.trim();
      const model = env.GEMINI_MODEL?.trim();
      if (!key || !model) throw new Error('Gemini key and model must be configured on the server.');
      const client = dependencies.gemini?.(key) ?? new GoogleGenAI({ apiKey: key, vertexai: false });
      const result = await client.models.generateContent({
        model,
        contents: request.contents,
        config: {
          abortSignal: request.signal,
          systemInstruction: request.systemInstruction,
          responseMimeType: 'application/json',
          responseJsonSchema: request.responseSchema,
          // Gemini rejects deadlines below 10 seconds. Keep this below the API's 18s fallback deadline.
          httpOptions: { timeout: 12000, retryOptions: { attempts: 1 } },
        },
      });
      if (!result.text) throw new Error('Gemini returned no text.');
      return parseStructuredJson(result.text, request.responseSchema);
    },
  };
}
