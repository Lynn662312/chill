import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { BrainRouteResult, ThreeLayerPrompt } from "./types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_AI_ENV_PATH = path.resolve(__dirname, "..", ".env");

export interface AiRuntimeEnv {
  ELEVENLABS_API_KEY: string;
  OPENAI_API_KEY: string;
  OPENAI_BASE_URL: string;
  OPENAI_MODEL: string;
  OLLAMA_BASE_URL: string;
  OLLAMA_MODEL: string;
}

export function loadAiEnv(envPath = DEFAULT_AI_ENV_PATH): AiRuntimeEnv {
  const fileVars: Record<string, string> = {};
  if (existsSync(envPath)) {
    const raw = readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith("#")) continue;
      const eq = s.indexOf("=");
      if (eq <= 0) continue;
      const k = s.slice(0, eq).trim();
      let v = s.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      fileVars[k] = v;
    }
  }
  const pick = (k: string, fallback = "") =>
    ((fileVars[k] && fileVars[k].length > 0 ? fileVars[k] : undefined) ?? process.env[k] ?? fallback).trim();
  return {
    ELEVENLABS_API_KEY: pick("ELEVENLABS_API_KEY"),
    OPENAI_API_KEY: pick("OPENAI_API_KEY"),
    OPENAI_BASE_URL: pick("OPENAI_BASE_URL", "https://api.openai.com/v1").replace(/\/+$/, ""),
    OPENAI_MODEL: pick("OPENAI_MODEL", "gpt-4o-mini"),
    OLLAMA_BASE_URL: pick("OLLAMA_BASE_URL", "http://127.0.0.1:11434").replace(/\/+$/, ""),
    OLLAMA_MODEL: pick("OLLAMA_MODEL", "qwen3:8b"),
  };
}

export function parseMotionTags(raw: string): { spokenText: string; actions: string[]; faces: string[] } {
  const actions: string[] = [];
  const faces: string[] = [];
  const spokenText = raw
    .replace(/\[(action|face|part|event):\s*([A-Za-z0-9_.-]+)\]/gi, (_m, kind: string, val: string) => {
      const k = kind.toLowerCase();
      if (k === "action" && actions.length === 0) actions.push(val);
      else if (k === "face" && faces.length === 0) faces.push(val);
      return "";
    })
    .replace(/[`*#]+/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/(^|[.!?]\s+)Lor,\s*/gi, "$1")
    .replace(/(?:^|[.!?]\s+)(?:Mah|Leh|Lah)\?\s*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return { spokenText, actions, faces };
}

export interface RouteCallOptions {
  prompt: ThreeLayerPrompt;
  preferProvider?: "auto" | "openai" | "ollama";
  maxTokens?: number;
  temperature?: number;
  env?: AiRuntimeEnv;
  openAiOverride?: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  };
}

/**
 * Dual LLM Router:
 * - Production OpenAI-compatible route (`/chat/completions` with `Authorization: Bearer ...` and `prompt_cache_key`)
 * - Local development Ollama route (`/api/chat` with `think: false` and `keep_alive: "30m"`)
 * When `preferProvider === "auto"`, routes to OpenAI if `OPENAI_API_KEY` is present, otherwise local `qwen3:8b`.
 */
export async function callBrainRoute(opts: RouteCallOptions): Promise<BrainRouteResult> {
  const env = opts.env ?? loadAiEnv();
  const openAiKey = (opts.openAiOverride?.apiKey ?? env.OPENAI_API_KEY).trim();
  const openAiBase = (opts.openAiOverride?.baseUrl ?? env.OPENAI_BASE_URL).replace(/\/+$/, "");
  const openAiModel = (opts.openAiOverride?.model ?? env.OPENAI_MODEL).trim();

  const useOpenAi =
    opts.preferProvider === "openai" ||
    (opts.preferProvider !== "ollama" && Boolean(openAiKey));

  const t0 = Date.now();
  const maxTokens = opts.maxTokens ?? 125;
  const temperature = opts.temperature ?? 0.72;
  const promptChars = opts.prompt.messages.reduce((n, m) => n + m.content.length, 0);
  const cachedPromptChars = opts.prompt.cacheHit.layer1PrefixReused
    ? opts.prompt.layer1PersonaPrefix.length
    : 0;

  if (useOpenAi) {
    if (!openAiKey) {
      throw new Error("OpenAI route selected, but OPENAI_API_KEY is missing in ai/.env or override.");
    }
    const res = await fetch(`${openAiBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: openAiModel,
        messages: opts.prompt.messages,
        max_tokens: maxTokens,
        temperature,
        // Stable Layer 1 cache hint for OpenAI-compatible servers that support prompt_cache_key
        prompt_cache_key: `${opts.prompt.characterId}:${opts.prompt.layer1Hash}`,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`OpenAI-compatible route HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const rawText = (data.choices?.[0]?.message?.content ?? "").trim();
    const parsed = parseMotionTags(rawText);
    return {
      characterId: opts.prompt.characterId,
      provider: "openai",
      model: openAiModel,
      rawText,
      spokenText: parsed.spokenText,
      actions: parsed.actions,
      faces: parsed.faces,
      latencyMs: Date.now() - t0,
      promptTokensEstimate: Math.ceil(promptChars / 4),
      cachedPromptChars,
      usage: {
        promptTokens: data.usage?.prompt_tokens,
        completionTokens: data.usage?.completion_tokens,
        cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens,
      },
    };
  }

  // Local Ollama route using native /api/chat so `think: false` suppresses thinking tokens cleanly
  const res = await fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OLLAMA_MODEL,
      messages: opts.prompt.messages,
      think: false,
      stream: false,
      keep_alive: "30m",
      options: {
        num_predict: maxTokens,
        temperature,
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Ollama /api/chat HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    message?: { content?: string };
    prompt_eval_count?: number;
    eval_count?: number;
  };
  const rawText = (data.message?.content ?? "").trim();
  const parsed = parseMotionTags(rawText);

  return {
    characterId: opts.prompt.characterId,
    provider: "ollama",
    model: env.OLLAMA_MODEL,
    rawText,
    spokenText: parsed.spokenText,
    actions: parsed.actions,
    faces: parsed.faces,
    latencyMs: Date.now() - t0,
    promptTokensEstimate: Math.ceil(promptChars / 4),
    cachedPromptChars,
    usage: {
      promptTokens: data.prompt_eval_count,
      completionTokens: data.eval_count,
    },
  };
}

/** Build an OpenAI-compatible request payload without sending it (useful for contract verification). */
export function buildOpenAiRoutePreview(opts: RouteCallOptions): {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
} {
  const env = opts.env ?? loadAiEnv();
  const base = (opts.openAiOverride?.baseUrl ?? env.OPENAI_BASE_URL).replace(/\/+$/, "");
  const model = (opts.openAiOverride?.model ?? env.OPENAI_MODEL).trim();
  const key = (opts.openAiOverride?.apiKey ?? env.OPENAI_API_KEY).trim();
  return {
    url: `${base}/chat/completions`,
    headers: {
      "Content-Type": "application/json",
      Authorization: key ? "Bearer ***" : "Bearer <MISSING_OPENAI_API_KEY>",
    },
    body: {
      model,
      messages: opts.prompt.messages,
      max_tokens: opts.maxTokens ?? 180,
      temperature: opts.temperature ?? 0.72,
      prompt_cache_key: `${opts.prompt.characterId}:${opts.prompt.layer1Hash}`,
    },
  };
}
