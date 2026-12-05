import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { ElevenLabsTtsBridge, type Voice } from '../../ai/brain/ttsBridge.ts';
import { ProviderError, type AiRuntimeEnv } from '../../ai/brain/llmRouter.ts';
import { TWO_STEP_REJECTORS } from '../../ai/brain/personas.ts';
import { ClipCache } from '../../ai/inob/skeleton-tools/packages/inob-tools/src/tts/clip-cache.ts';
import { createInitialLeads } from './src/logic/simulationRules.ts';

const voiceIds: Record<string, string> = {
  boss: 'boss',
  manager: 'manager',
  mock_sales: 'sales',
  customer_handicraft: 'customer-bakery',
  customer_cafe: 'customer-cafe',
  customer_furniture: 'customer-furniture',
  agency: 'agency',
  lead_29: 'customer-bakery',
  lead_37: 'customer-cafe',
  lead_44: 'customer-furniture',
  ...Object.fromEntries(TWO_STEP_REJECTORS.map((lead) => [`lead_${lead.leadIndex}`, lead.personaId])),
};
const ticketLifetime = 30 * 60_000;
const rejectorVoices = [...new Set(TWO_STEP_REJECTORS.map(({ personaId }) => personaId))];

export async function createCharacterVoices(env: AiRuntimeEnv) {
  const bridge = new ElevenLabsTtsBridge(new ClipCache(96), env, globalThis.fetch);
  const profiles = new Map<string, Voice>();
  await Promise.all([...new Set(Object.values(voiceIds))].map(async (id) => {
    const yaml = await readFile(new URL(`../../ai/objects/${id}/object.yaml`, import.meta.url), 'utf8');
    const voice = parse(yaml).voice;
    if (voice?.provider === 'elevenlabs' && typeof voice.voice_id === 'string') {
      profiles.set(id, { id: voice.voice_id, model: voice.model ?? 'eleven_flash_v2_5', speed: voice.speed ?? 1 });
    }
  }));
  const tickets = new Map<string, { voice: Voice; text: string; expires: number }>();
  const scripted = new Map(createInitialLeads().filter((lead) => lead.kind === 'rejector')
    .map((lead) => [lead.id as string, {
      text: lead.quickExcuse || 'Sorry wrong number, super busy right now—bye!',
      voice: profiles.get(voiceIds[lead.id] ?? rejectorVoices[lead.index % rejectorVoices.length]),
    }]));

  return {
    issue(characterId: string, text: string) {
      const voice = profiles.get(voiceIds[characterId]);
      if (!voice || !text.trim() || text.length > 2000) return undefined;
      const id = randomUUID();
      tickets.set(id, { voice, text, expires: Date.now() + ticketLifetime });
      while (tickets.size > 512) tickets.delete(tickets.keys().next().value!);
      return id;
    },
    async audio(id: string) {
      const ticket = tickets.get(id);
      if (ticket?.expires && ticket.expires <= Date.now()) tickets.delete(id);
      if (ticket && ticket.expires > Date.now()) return bridge.synthesize(ticket.voice, ticket.text);
      const line = scripted.get(id);
      if (line?.voice) return bridge.synthesize(line.voice, line.text);
      throw new ProviderError(404, 'Character audio is unavailable for this line.');
    },
  };
}
