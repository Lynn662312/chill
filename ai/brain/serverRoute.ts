import type { IncomingMessage, ServerResponse } from "node:http";
import { SoundTraversalEngine } from "./soundTraversal.ts";
import { observeProgressImpressions } from "./progressObserver.ts";
import { ThreeLayerPromptCache } from "./promptCache.ts";
import { loadAllPersonas, TWO_STEP_REJECTORS } from "./personas.ts";
import { callBrainRoute, loadAiEnv } from "./llmRouter.ts";
import type { RawProgressSnapshot, RoleMode, SceneCharacterPosition, Vec3, WallOccluder } from "./types.ts";

export interface AiBrainBackend {
  acoustic: SoundTraversalEngine;
  cache: ThreeLayerPromptCache;
  handleJsonApi: (method: string, pathname: string, body: unknown) => Promise<{ status: number; json: unknown }>;
  nodeHttpHandler: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
}

/**
 * Role-based active NPC roster (zero duplicate Sales!):
 * - Sales mode: player IS sales.glb -> ONLY boss, manager, customer-bakery, customer-cafe (+ phone-only). `sales` AI NPC does NOT exist!
 * - Product Analyst mode: player IS product_analyst.glb -> boss, manager, AND sales.glb as active AI colleague!
 */
export function getActiveSceneNpcIdsForRole(role: RoleMode): string[] {
  return role === "sales"
    ? ["boss", "manager", "customer-bakery", "customer-cafe"]
    : ["boss", "manager", "sales"];
}

/**
 * Drop-in backend service for CareerSim `/ai`:
 * - POST /api/ai/hear          -> Least-distance target + `< 15m` & unblocked (`blocked = no listen`) acoustic propagation
 * - POST /api/ai/chat          -> 3-layer cached prompt + OpenAI-compatible OR local qwen3:8b route
 * - POST /api/ai/phone-reject  -> 2-step hardcoded humorous rejector with distinct ElevenLabs voice_id
 * - GET  /api/ai/health        -> Active LLM route, OpenAI readiness, ElevenLabs readiness, cache stats
 */
export function createAiBrainBackend(opts: { radiusMeters?: number } = {}): AiBrainBackend {
  const acoustic = new SoundTraversalEngine({ radiusMeters: opts.radiusMeters ?? 15 });
  const cache = new ThreeLayerPromptCache();
  const personas = loadAllPersonas();
  const histories = new Map<string, Array<{ user: string; assistant: string }>>();

  async function handleJsonApi(method: string, pathname: string, body: unknown): Promise<{ status: number; json: unknown }> {
    const env = loadAiEnv();

    if (method === "GET" && pathname === "/api/ai/health") {
      return {
        status: 200,
        json: {
          ok: true,
          hearingRadiusMeters: acoustic.getRadiusMeters(),
          personaCount: personas.size,
          openAiConfigured: Boolean(env.OPENAI_API_KEY),
          openAiBaseUrl: env.OPENAI_BASE_URL,
          openAiModel: env.OPENAI_MODEL,
          ollamaBaseUrl: env.OLLAMA_BASE_URL,
          ollamaModel: env.OLLAMA_MODEL,
          elevenLabsConfigured: Boolean(env.ELEVENLABS_API_KEY),
          cacheStats: cache.getStats(),
        },
      };
    }

    if (method === "POST" && pathname === "/api/ai/hear") {
      const b = (body ?? {}) as {
        userPos?: Vec3;
        userText?: string;
        characters?: SceneCharacterPosition[];
        wallOccluders?: WallOccluder[];
        explicitTargetId?: string;
        timestampIso?: string;
      };
      if (!b.userPos || !b.userText || !Array.isArray(b.characters)) {
        return { status: 400, json: { error: "userPos, userText, and characters[] are required" } };
      }
      const traversal = acoustic.propagateUserSpeech({
        userPos: b.userPos,
        userText: b.userText,
        characters: b.characters,
        wallOccluders: b.wallOccluders,
        explicitTargetId: b.explicitTargetId,
        timestamp: b.timestampIso ? new Date(b.timestampIso) : new Date(),
      });
      return { status: 200, json: traversal };
    }

    if (method === "POST" && pathname === "/api/ai/phone-reject") {
      const b = (body ?? {}) as { leadIndex?: number; step?: 1 | 2 };
      const item = TWO_STEP_REJECTORS.find((r) => r.leadIndex === b.leadIndex);
      if (!item) {
        return { status: 404, json: { error: `No hardcoded rejector for leadIndex=${String(b.leadIndex)}` } };
      }
      const step = b.step === 2 ? 2 : 1;
      return {
        status: 200,
        json: {
          leadIndex: item.leadIndex,
          ownerName: item.ownerName,
          shopName: item.shopName,
          personaId: item.personaId,
          voiceId: item.voiceId,
          step,
          spokenText: step === 1 ? item.turn1Hook : item.turn2Rejection,
          hangUp: step === 2,
        },
      };
    }

    if (method === "POST" && pathname === "/api/ai/chat") {
      const b = (body ?? {}) as {
        userPos?: Vec3;
        userText?: string;
        characters?: SceneCharacterPosition[];
        wallOccluders?: WallOccluder[];
        targetId?: string;
        progress?: RawProgressSnapshot;
        preferProvider?: "auto" | "openai" | "ollama";
        openAiOverride?: { apiKey?: string; baseUrl?: string; model?: string };
        isPhoneCall?: boolean;
      };
      if (!b.userText) {
        return { status: 400, json: { error: "userText is required" } };
      }

      // Enforce zero-duplicate Sales rule when role is known
      const activeChars = Array.isArray(b.characters)
        ? b.characters.filter((c) => !(b.progress?.role === "sales" && c.id === "sales"))
        : undefined;

      let targetId = b.targetId;
      let traversal = null;
      if (!b.isPhoneCall && b.userPos && activeChars) {
        const resolved = acoustic.resolveLeastDistanceTarget(b.userPos, activeChars, b.wallOccluders);
        targetId = targetId ?? resolved.target?.id ?? undefined;
      }

      if (!targetId) {
        return { status: 400, json: { error: "No unblocked character within <15m range and no targetId provided." } };
      }
      if (b.progress?.role === "sales" && targetId === "sales") {
        return { status: 409, json: { error: "Sales AI NPC does not exist in sales role (player is sales.glb)." } };
      }
      const meta = personas.get(targetId);
      if (!meta) {
        return { status: 404, json: { error: `Unknown character "${targetId}"` } };
      }

      // Build Layer 2 from PRIOR acoustic memory BEFORE recording current turn (avoids duplicating Layer 3 inside Layer 2)
      const mem = acoustic.getIsolatedMemory(targetId);
      const impressions = b.progress ? observeProgressImpressions(targetId, b.progress) : [];
      const history = histories.get(targetId) ?? [];

      const prompt = cache.buildPrompt({
        characterId: meta.id,
        characterName: meta.name,
        personaMarkdown: meta.personaMarkdown,
        acousticMemory: mem,
        progressImpressions: impressions,
        userMessage: b.userText,
        addressedToName: meta.name,
        history: history.slice(-4),
      });

      const result = await callBrainRoute({
        prompt,
        preferProvider: b.preferProvider ?? "auto",
        env,
        openAiOverride: b.openAiOverride,
      });

      // Record this utterance into acoustic memory AFTER building the prompt so future turns remember it
      if (b.isPhoneCall) {
        acoustic.recordPhoneOnlyReply(targetId, meta.name, b.userText);
        // Physical office NPCs standing < 15m and UNBLOCKED from the desk also overhear the user's spoken half of the phone call
        if (b.userPos && activeChars) {
          traversal = acoustic.propagateUserSpeech({
            userPos: b.userPos,
            userText: b.userText,
            characters: activeChars,
            wallOccluders: b.wallOccluders,
            explicitTargetId: targetId,
          });
        }
      } else if (b.userPos && activeChars) {
        traversal = acoustic.propagateUserSpeech({
          userPos: b.userPos,
          userText: b.userText,
          characters: activeChars,
          wallOccluders: b.wallOccluders,
          explicitTargetId: targetId,
        });
      }

      history.push({ user: b.userText, assistant: result.spokenText || result.rawText });
      if (history.length > 8) history.splice(0, history.length - 8);
      histories.set(targetId, history);

      return {
        status: 200,
        json: {
          ...result,
          voiceId: meta.voiceId,
          voiceModel: meta.voiceModel,
          voiceSpeed: meta.voiceSpeed,
          cacheHit: prompt.cacheHit,
          traversal,
        },
      };
    }

    return { status: 404, json: { error: "Not found" } };
  }

  async function nodeHttpHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? "GET";
    const pathname = (req.url ?? "/").split("?")[0] ?? "/";
    let body: unknown = undefined;
    if (method === "POST") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(Buffer.from(c));
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (raw) body = JSON.parse(raw);
    }
    const out = await handleJsonApi(method, pathname, body);
    res.writeHead(out.status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(out.json));
  }

  return { acoustic, cache, handleJsonApi, nodeHttpHandler };
}
