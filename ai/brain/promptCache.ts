import { createHash } from "node:crypto";
import type { CharacterAcousticMemory, ThreeLayerPrompt } from "./types.ts";

export const STANDARD_HUMAN_MOTIONS = [
  "Idle_Stand",
  "Idle_Sit",
  "Walk",
  "Walk_Fast",
  "Point_Both_Hands",
  "Point_Right",
  "Fix_Clothes",
  "Scratch_Head",
  "Cross_Arms",
  "Hands_On_Hips",
  "Talk_Gesture",
  "Talk_Excited",
  "Nod_Agree",
  "Shake_Head_No",
  "Wave_Greeting",
  "Facepalm_Sigh",
  "Thumbs_Up_Praise",
  "Look_Watch_Impatient",
  "Carry_Laptop",
  "Plug_HDMI",
] as const;

export const STANDARD_FACIAL_EXPRESSIONS = [
  "neutral",
  "happy",
  "angry",
  "sad",
  "surprised",
  "relaxed",
] as const;

export interface PromptCacheStats {
  totalRequests: number;
  layer1Hits: number;
  layer2Hits: number;
  estimatedPrefixCharsSaved: number;
}

function shaShort(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

/**
 * 3-Layer Prompt Builder & Smart Isolation Cache:
 * - Layer 1 (Static Cacheable Prefix): Persona + closed [action:...] / [face:...] menu + Malaysian English rules.
 *   Kept byte-identical per character so LLM KV/Prefix caching hits on every subsequent turn.
 * - Layer 2 (Isolated Context): ONLY this character's `< 15m` (unblocked) acoustic hearing log + approximate progress glance.
 * - Layer 3 (Current User Prompt): Explicitly asks the AI to answer this exact user utterance now.
 */
export class ThreeLayerPromptCache {
  private layer1Cache = new Map<string, { hash: string; text: string }>();
  private lastLayer2HashByChar = new Map<string, string>();
  private stats: PromptCacheStats = {
    totalRequests: 0,
    layer1Hits: 0,
    layer2Hits: 0,
    estimatedPrefixCharsSaved: 0,
  };

  getStats(): PromptCacheStats {
    return { ...this.stats };
  }

  /** Build or reuse the immutable Layer 1 prefix for a character. */
  getOrBuildLayer1(params: {
    characterId: string;
    characterName: string;
    personaMarkdown: string;
    allowedActions?: readonly string[];
    allowedFaces?: readonly string[];
  }): { text: string; hash: string; reused: boolean } {
    const actions = params.allowedActions ?? STANDARD_HUMAN_MOTIONS;
    const faces = params.allowedFaces ?? STANDARD_FACIAL_EXPRESSIONS;

    const text = [
      `=== LAYER 1: PERSONA & VOICE (${params.characterName}) ===`,
      `You are ${params.characterName}.`,
      params.personaMarkdown.trim(),
      "",
      "=== MOTION, LANGUAGE & REALISM RULES ===",
      "1. FORMAT: Start your reply with AT MOST ONE [action:<name>] and ONE [face:<name>] tag using ONLY these exact names (NEVER output two action tags or two face tags):",
      `  [action:<name>] one of: ${actions.join(", ")}`,
      `  [face:<name>] one of: ${faces.join(", ")}`,
      "2. LANGUAGE: Write ONLY English words seasoned with Malaysian English particles at sentence ends (lah, mah, leh, ah) or brief starters (Eh!, Oi!, Aiyo!, Wah!, Wei!). Speak in 1st-person ('I', 'my') to 'you'/'your'. NEVER switch into Bahasa Melayu, Chinese, backticks, asterisks, or emojis.",
      "3. REALISM: Speak 1 to 3 short everyday sentences. Only reference overheard quotes that ACTUALLY appear in Layer 2 Section A—never invent fake overheard events from your persona instructions. Never state exact counts of calls, rejections, or notes the user made.",
    ].join("\n");

    const hash = shaShort(text);
    const prev = this.layer1Cache.get(params.characterId);
    const reused = prev?.hash === hash;
    if (!reused) {
      this.layer1Cache.set(params.characterId, { hash, text });
    }
    return { text, hash, reused };
  }

  /** Build Layer 2 strictly isolated to THIS character's heard log (<15m, unblocked) and approximate glance. */
  buildLayer2Context(params: {
    characterId: string;
    acousticMemory: CharacterAcousticMemory;
    progressImpressions: string[];
  }): { text: string; hash: string; reused: boolean } {
    const { acousticMemory, progressImpressions } = params;
    const lines: string[] = [
      `=== LAYER 2: ISOLATED CONTEXT FOR ${params.characterId.toUpperCase()} ===`,
      "A. What you heard earlier (ONLY unblocked speech within < 15m of you, or directly on your phone):",
    ];

    if (acousticMemory.rollingDigest) {
      lines.push(`- Earlier summary: ${acousticMemory.rollingDigest}`);
    }
    if (acousticMemory.recentEntries.length === 0 && !acousticMemory.rollingDigest) {
      lines.push("- (You heard NOTHING from the user earlier—if asked what they told someone else, honestly say you did not hear anything.)");
    } else {
      for (const e of acousticMemory.recentEntries) {
        lines.push(`- [${e.clockTime}] User said to ${e.addressedToName}: "${e.text}"`);
      }
    }

    lines.push("");
    lines.push("B. Approximate things you casually noticed around the office (NEVER quote exact numbers/counts):");
    if (progressImpressions.length === 0) {
      lines.push("- (Nothing unusual caught your eye right now.)");
    } else {
      for (const imp of progressImpressions) {
        lines.push(`- ${imp}`);
      }
    }

    const text = lines.join("\n");
    const hash = shaShort(text);
    const reused = this.lastLayer2HashByChar.get(params.characterId) === hash;
    this.lastLayer2HashByChar.set(params.characterId, hash);
    return { text, hash, reused };
  }

  buildPrompt(params: {
    characterId: string;
    characterName: string;
    personaMarkdown: string;
    acousticMemory: CharacterAcousticMemory;
    progressImpressions: string[];
    userMessage: string;
    addressedToName?: string;
    history?: Array<{ user: string; assistant: string }>;
  }): ThreeLayerPrompt {
    const l1 = this.getOrBuildLayer1({
      characterId: params.characterId,
      characterName: params.characterName,
      personaMarkdown: params.personaMarkdown,
    });
    const l2 = this.buildLayer2Context({
      characterId: params.characterId,
      acousticMemory: params.acousticMemory,
      progressImpressions: params.progressImpressions,
    });

    const targetNote = params.addressedToName
      ? `The user is currently speaking directly to ${params.addressedToName}.`
      : "The user is speaking directly to you.";

    const layer3UserPrompt = [
      "=== LAYER 3: CURRENT USER INPUT ===",
      targetNote,
      `User says: "${params.userMessage.trim()}"`,
      "Start with one [action:<name>] and one [face:<name>] tag, then reply ONLY in English + Malaysian particles (lah/mah/leh/ah) directly to this current input using your Layer 1 Persona and Layer 2 Context.",
    ].join("\n");

    // Keep Layer 1 as the leading system message so OpenAI Prompt Caching / Ollama KV cache maximizes prefix match
    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: l1.text },
      { role: "system", content: l2.text },
    ];

    for (const h of params.history ?? []) {
      messages.push({ role: "user", content: h.user });
      messages.push({ role: "assistant", content: h.assistant });
    }
    messages.push({ role: "user", content: layer3UserPrompt });

    this.stats.totalRequests += 1;
    if (l1.reused) {
      this.stats.layer1Hits += 1;
      this.stats.estimatedPrefixCharsSaved += l1.text.length;
    }
    if (l2.reused) {
      this.stats.layer2Hits += 1;
    }

    return {
      characterId: params.characterId,
      layer1PersonaPrefix: l1.text,
      layer1Hash: l1.hash,
      layer2IsolatedContext: l2.text,
      layer2Hash: l2.hash,
      layer3UserPrompt,
      messages,
      cacheHit: {
        layer1PrefixReused: l1.reused,
        layer2ContextReused: l2.reused,
      },
    };
  }
}
