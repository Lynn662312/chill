// Server-only. No imports from this module are allowed under src/.
import { GoogleGenAI } from '@google/genai';
import Ajv from 'ajv';
import { generateStructuredJson as generateOpenAI } from './openai.ts';

export interface StructuredRequest {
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
export function parseStructuredJson(text: string, schema: Record<string, unknown>): Record<string, unknown> {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed: unknown = JSON.parse(clean);
  if (!ajv.validate(schema, parsed)) throw new Error('AI response did not match the JSON contract.');
  return parsed as Record<string, unknown>;
}

type GeminiClient = Pick<GoogleGenAI, 'models'>;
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
