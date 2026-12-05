// Adapted from ai/brain/ttsBridge.ts at cf28a1a. Only the TTS environment and error type are needed here.
interface VoiceEnv { ELEVENLABS_API_KEY?: string }
export class VoiceServiceError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export interface Voice {
  id: string;
  model: string;
  speed: number;
}

interface Clip {
  bytes: Uint8Array;
  contentType: string;
}

interface ClipCache {
  get(key: string): ArrayBuffer | undefined;
  set(key: string, clip: ArrayBuffer): void;
  readonly size: number;
}

export class ElevenLabsTtsBridge {
  private cache: ClipCache;
  private env: VoiceEnv;
  private fetch: typeof globalThis.fetch;
  private pending = new Map<string, Promise<ArrayBuffer>>();
  private hits = 0;
  private requests = 0;

  constructor(
    cache: ClipCache,
    env: VoiceEnv,
    fetch: typeof globalThis.fetch,
  ) {
    this.cache = cache;
    this.env = env;
    this.fetch = fetch;
  }

  getStats() {
    return { cachedClips: this.cache.size, hits: this.hits, upstreamRequests: this.requests };
  }

  async synthesize(voice: Voice, text: string): Promise<Clip> {
    const cacheKey = JSON.stringify([voice.id, voice.model, voice.speed, text]);
    let audio = this.cache.get(cacheKey);
    if (audio) this.hits++;
    else {
      let underway = this.pending.get(cacheKey);
      if (underway) this.hits++;
      else {
        if (this.pending.size >= 8) throw new VoiceServiceError(429, "Voice service is busy.");
        underway = this.request(voice, text).then((bytes) => {
          this.cache.set(cacheKey, bytes);
          return bytes;
        }).finally(() => this.pending.delete(cacheKey));
        this.pending.set(cacheKey, underway);
      }
      audio = await underway;
    }
    return { bytes: new Uint8Array(audio.slice(0)), contentType: "audio/mpeg" };
  }

  private async request(voice: Voice, text: string) {
    if (!this.env.ELEVENLABS_API_KEY) throw new VoiceServiceError(503, "ElevenLabs is unavailable. Use browser speech.");
    this.requests++;
    try {
      const result = await this.fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_128`,
        {
          method: "POST",
          redirect: "error",
          headers: { "xi-api-key": this.env.ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
          body: JSON.stringify({
            text,
            model_id: voice.model,
            voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: voice.speed },
          }),
          signal: AbortSignal.timeout(12_000),
        },
      );
      if (!result.ok || !result.headers.get("content-type")?.startsWith("audio/mpeg")) {
        await result.body?.cancel();
        throw new VoiceServiceError(result.status === 429 ? 429 : 502, "ElevenLabs could not synthesize speech.");
      }
      const bytes = await result.arrayBuffer();
      const header = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
      const tagged = bytes.byteLength >= 10 && header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
      const frame = header.length === 4 && header[0] === 0xff && (header[1]! & 0xe0) === 0xe0;
      if ((!tagged && !frame) || bytes.byteLength > 2_000_000) throw new VoiceServiceError(502, "Invalid ElevenLabs audio.");
      return bytes;
    } catch (error) {
      if (error instanceof VoiceServiceError) throw error;
      throw new VoiceServiceError(502, "ElevenLabs is unavailable. Use browser speech.");
    }
  }
}
