import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { ThreeLayerPrompt } from "./types.ts";

const ENV_PATH = new URL("../.env", import.meta.url);

export function loadAiEnv() {
  let file: NodeJS.Dict<string> = {};
  try {
    file = parseEnv(readFileSync(ENV_PATH, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const pick = (name: string, fallback = "") => (process.env[name] ?? file[name] ?? fallback).trim();
  const allowOllama = pick("AI_ALLOW_OLLAMA", process.env.RENDER === "true" ? "0" : "1") === "1";
  return {
    ELEVENLABS_API_KEY: pick("ELEVENLABS_API_KEY"),
    OPENAI_API_KEY: pick("OPENAI_API_KEY"),
    OPENAI_BASE_URL: pick("OPENAI_BASE_URL", "https://api.openai.com/v1").replace(/\/+$/, ""),
    OPENAI_MODEL: pick("OPENAI_MODEL", "gpt-4o-mini"),
    OPENAI_PROMPT_CACHE: pick("OPENAI_PROMPT_CACHE", "auto"),
    OLLAMA_BASE_URL: pick("OLLAMA_BASE_URL", "http://127.0.0.1:11434").replace(/\/+$/, ""),
    OLLAMA_MODEL: pick("OLLAMA_MODEL", "qwen3:8b"),
    AI_ALLOW_OLLAMA: allowOllama,
    AI_PROVIDER: pick("AI_PROVIDER", allowOllama ? "ollama" : "auto"),
    GEMINI_API_KEY: pick("GEMINI_API_KEY"),
    GEMINI_MODEL: pick("GEMINI_MODEL", "gemini-3.1-flash-lite"),
  };
}

export type AiRuntimeEnv = ReturnType<typeof loadAiEnv>;

export class ProviderError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requestBrain<T>(opts: {
  messages: ThreeLayerPrompt["messages"];
  env: AiRuntimeEnv;
  fetch: typeof globalThis.fetch;
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  cacheKey?: string;
  schema?: object;
  validate: (raw: string) => T | undefined;
}) {
  const { env } = opts;
  const providers: Array<"openai" | "gemini" | "ollama"> = [];
  if (env.AI_ALLOW_OLLAMA && env.OLLAMA_BASE_URL) providers.push("ollama");
  if (env.OPENAI_API_KEY) providers.push("openai");
  if (env.GEMINI_API_KEY) providers.push("gemini");
  const selected = providers.filter((provider) => env.AI_PROVIDER === "auto" || provider === env.AI_PROVIDER);
  if (!selected.length) throw new ProviderError(503, `The ${env.AI_PROVIDER} dialogue provider is not configured.`);

  const started = Date.now();
  for (const provider of selected) {
    const cloud = provider !== "ollama";
    const model = { ollama: env.OLLAMA_MODEL, openai: env.OPENAI_MODEL, gemini: env.GEMINI_MODEL }[provider];
    const base = {
      ollama: env.OLLAMA_BASE_URL.replace(/\/v1$/, ""),
      openai: env.OPENAI_BASE_URL,
      gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
    }[provider];
    const temperature = opts.temperature ?? 0.72;
    const maxTokens = opts.maxTokens ?? 180;
    const useCacheHint = opts.cacheKey && provider === "openai" && (env.OPENAI_PROMPT_CACHE === "1" ||
      (env.OPENAI_PROMPT_CACHE === "auto" && base === "https://api.openai.com/v1"));
    const payload = cloud
      ? {
          model, messages: opts.messages, temperature,
          ...(base === "https://api.openai.com/v1" ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }),
          ...(useCacheHint ? { prompt_cache_key: opts.cacheKey } : {}),
          ...(opts.schema ? { response_format: { type: "json_object" } } : {}),
        }
      : {
          model, messages: opts.messages, think: false, stream: false, keep_alive: "30m",
          ...(opts.schema ? { format: opts.schema } : {}),
          options: { num_predict: maxTokens, temperature },
        };

    for (let attempt = 0; attempt < 2; attempt++) {
      const timeout = AbortSignal.timeout(cloud ? 15_000 : 60_000);
      const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
      try {
        const response = await opts.fetch(`${base}${cloud ? "/chat/completions" : "/api/chat"}`, {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            ...(cloud ? { Authorization: `Bearer ${provider === "gemini" ? env.GEMINI_API_KEY : env.OPENAI_API_KEY}` } : {}),
          },
          body: JSON.stringify(payload),
          signal,
        });
        if (!response.ok) {
          await response.body?.cancel();
          if (attempt === 0 && [429, 503].includes(response.status)) {
            await new Promise((resolve) => setTimeout(resolve, 450));
            opts.signal?.throwIfAborted();
            continue;
          }
          break;
        }

        const data = await response.json();
        const raw = cloud ? data?.choices?.[0]?.message?.content : data?.message?.content;
        if (typeof raw !== "string" || !raw.trim()) break;
        const reply = opts.validate(raw);
        if (reply === undefined) break;
        return {
          reply,
          provider,
          model,
          latencyMs: Date.now() - started,
          usage: cloud ? {
            promptTokens: data.usage?.prompt_tokens,
            completionTokens: data.usage?.completion_tokens,
            cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens,
          } : { promptTokens: data.prompt_eval_count, completionTokens: data.eval_count },
        };
      } catch {
        opts.signal?.throwIfAborted();
        break;
      }
    }
  }
  throw new ProviderError(502, `The ${env.AI_PROVIDER === "auto" ? "configured AI" : env.AI_PROVIDER} brain is unavailable or returned an invalid response.`);
}

export async function callBrainRoute(opts: {
  prompt: ThreeLayerPrompt;
  env: AiRuntimeEnv;
  fetch: typeof globalThis.fetch;
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  validate: (raw: string) => { spokenText: string; actions: string[]; faces: string[]; event?: string };
}) {
  const { reply, ...metadata } = await requestBrain({
    ...opts, messages: opts.prompt.messages, cacheKey: opts.prompt.layer1Hash,
    validate(raw) {
      const result = opts.validate(raw);
      return result.spokenText ? result : undefined;
    },
  });
  return { ...reply, ...metadata, characterId: opts.prompt.characterId };
}
