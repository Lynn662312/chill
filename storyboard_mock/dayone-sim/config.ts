import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// Resolve relative to this server project, never the shell's cwd or ai/.env.
export const serverEnvPath = fileURLToPath(new URL('./.env', import.meta.url));
const localValues = config({ path: serverEnvPath, quiet: true }).parsed ?? {};

// Existing installations may still have the retired voice key. Enable live speech only
// when the owner confirms rotation alongside the replacement in this server's own file
// (or in production host env vars when no local .env file exists on disk).
export function localSpeechConfig(values?: Record<string, string | undefined>) {
  const source =
    values ??
    (Object.keys(localValues).length > 0
      ? localValues
      : process.env.RENDER || process.env.NODE_ENV === 'production'
        ? process.env
        : {});
  return { ELEVENLABS_API_KEY: source.ELEVENLABS_KEY_ROTATED?.trim() === 'true' ? source.ELEVENLABS_API_KEY?.trim() : undefined };
}

export function providerHealth(env: NodeJS.ProcessEnv = process.env, speech = localSpeechConfig()) {
  const provider = env.AI_PROVIDER?.trim().toLowerCase() || 'gemini';
  const keyAvailability = {
    gemini: Boolean(env.GEMINI_API_KEY?.trim()),
    openai: Boolean(env.OPENAI_API_KEY?.trim()),
  };
  const validProvider = provider === 'gemini' || provider === 'openai';
  return {
    ok: true,
    provider: validProvider ? provider : 'invalid',
    hasApiKey: validProvider && keyAvailability[provider],
    keyAvailability,
    hasModel: provider === 'openai' || (provider === 'gemini' && Boolean(env.GEMINI_MODEL?.trim())),
    validProvider,
    speech: { provider: speech.ELEVENLABS_API_KEY ? 'elevenlabs' : 'browser', hasApiKey: Boolean(speech.ELEVENLABS_API_KEY) },
    // No proxy is enabled just because somebody set a URL.
    characterService: { configured: Boolean(env.AI_BACKEND_URL?.trim()), connected: false, contractVerified: false },
  };
}
