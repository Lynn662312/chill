import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// Resolve relative to this server project, never the shell's cwd or ai/.env.
export const serverEnvPath = fileURLToPath(new URL('./.env', import.meta.url));
config({ path: serverEnvPath, quiet: true });

export function providerHealth(env: NodeJS.ProcessEnv = process.env) {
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
    speech: { provider: env.ELEVENLABS_API_KEY?.trim() ? 'elevenlabs' : 'browser', hasApiKey: Boolean(env.ELEVENLABS_API_KEY?.trim()) },
    // No proxy is enabled just because somebody set a URL.
    characterService: { configured: Boolean(env.AI_BACKEND_URL?.trim()), connected: false, contractVerified: false },
  };
}
