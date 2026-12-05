import { loadAiEnv } from "./llmRouter.ts";
import { loadAllPersonas, TWO_STEP_REJECTORS } from "./personas.ts";

/**
 * Small LRU cache matching @inob/tools/tts ClipCache behavior so repeated ElevenLabs
 * phrases (including the 19 hardcoded 2-step rejections) never re-spend Free-tier credits.
 */
export class ServerClipCache {
  private map = new Map<string, { bytes: Uint8Array; contentType: string }>();
  private readonly max: number;

  constructor(max = 120) {
    this.max = max;
  }

  get(key: string): { bytes: Uint8Array; contentType: string } | undefined {
    const v = this.map.get(key);
    if (!v) return undefined;
    this.map.delete(key);
    this.map.set(key, v);
    return { bytes: new Uint8Array(v.bytes), contentType: v.contentType };
  }

  set(key: string, val: { bytes: Uint8Array; contentType: string }): void {
    this.map.delete(key);
    this.map.set(key, { bytes: new Uint8Array(val.bytes), contentType: val.contentType });
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  get size(): number {
    return this.map.size;
  }
}

export class ElevenLabsTtsBridge {
  private cache = new ServerClipCache(120);
  private personas = loadAllPersonas();
  private hits = 0;
  private misses = 0;

  getStats() {
    return { cachedClips: this.cache.size, hits: this.hits, misses: this.misses };
  }

  /**
   * Synthesize speech for any of the 15 personas using their unique ElevenLabs pre-made voice_id,
   * speed setting, and server-side ClipCache (never consuming custom voice slots).
   */
  async synthesizeForCharacter(params: {
    characterId: string;
    text: string;
    voiceIdOverride?: string;
    speedOverride?: number;
  }): Promise<{ bytes: Uint8Array; contentType: string; cached: boolean; voiceId: string }> {
    const meta = this.personas.get(params.characterId);
    const voiceId = params.voiceIdOverride ?? meta?.voiceId ?? "EXAVITQu4vr4xnSDxMaL";
    const modelId = meta?.voiceModel ?? "eleven_flash_v2_5";
    const speed = params.speedOverride ?? meta?.voiceSpeed ?? 1.0;
    const cleanText = params.text.trim();
    const cacheKey = `${voiceId}|${modelId}|${speed.toFixed(2)}|${cleanText}`;

    const hit = this.cache.get(cacheKey);
    if (hit) {
      this.hits += 1;
      return { ...hit, cached: true, voiceId };
    }

    const env = loadAiEnv();
    if (!env.ELEVENLABS_API_KEY) {
      throw new Error("ELEVENLABS_API_KEY is missing in ai/.env");
    }

    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": env.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: modelId,
          voice_settings: { stability: 0.5, similarity_boost: 0.75, speed },
        }),
      },
    );

    if (!res.ok) {
      const msg = (await res.text().catch(() => "")).slice(0, 200);
      throw new Error(`ElevenLabs TTS HTTP ${res.status}: ${msg}`);
    }

    const bytes = new Uint8Array(await res.arrayBuffer());
    const contentType = res.headers.get("content-type")?.split(";")[0] ?? "audio/mpeg";
    this.misses += 1;
    this.cache.set(cacheKey, { bytes, contentType });
    return { bytes, contentType, cached: false, voiceId };
  }

  /** Helper returning the exact voice_id + line for any 2-step hardcoded rejector lead. */
  getRejectorVoiceMeta(leadIndex: number, step: 1 | 2) {
    const item = TWO_STEP_REJECTORS.find((r) => r.leadIndex === leadIndex);
    if (!item) return null;
    return {
      personaId: item.personaId,
      voiceId: item.voiceId,
      text: step === 1 ? item.turn1Hook : item.turn2Rejection,
    };
  }
}
