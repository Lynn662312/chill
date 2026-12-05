import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { CharacterId, NpcResponsePayload, SimulationMemory } from '../src/types/simulation.ts';
import { ClipCache } from './clip-cache.ts';
import { ElevenLabsTtsBridge, type Voice } from './ttsBridge.ts';

// Voice settings from the corresponding ai/objects/*/object.yaml profiles at cf28a1a.
const profile = (id: string, speed: number): Voice => ({ id, speed, model: 'eleven_flash_v2_5' });
const bakery = profile('pFZP5JQG7iQjIQuC4Bku', 0.86);
const cafe = profile('FGY2WhTYpPnrIDTdsKH5', 1.12);
const furniture = profile('pqHfZKP75CvOlQylNhV4', 1.05);
const voices: Partial<Record<CharacterId, Voice>> = {
  agency: profile('hpp4J3VqNfWAUOO0d1Us', 1.04), boss: profile('JBFqnCBsd6RMkjVDRZzb', 1.04),
  manager: profile('EXAVITQu4vr4xnSDxMaL', 1.03), mock_sales: profile('cgSgspJ2msm6clMCkdW9', 1.04),
  customer_handicraft: bakery, lead_29: bakery, customer_cafe: cafe, lead_37: cafe,
  customer_furniture: furniture, lead_44: furniture,
};
const rejectorVoices = [
  profile('N2lVS1w4EtoT3dr4eOWO', 1.08), profile('Xb7hH8MSUJpSbSDYk0k2', 1.02),
  profile('IKne3meq5aSn9XLyUdCD', 1.08), profile('SAz9YHcvj6GT2YYXdXww', 1.06),
  profile('CwhRBWXzGAHq8TQ4Fs17', 1.02), profile('nPczCjzI2devNBz1zQrb', 0.96),
  profile('XrExE9yKIg1WjnnlVkGX', 0.88), profile('iP95p4xoKVk53GoZ742B', 1.04),
];

function browserId(req: Request) {
  return /(?:^|;\s*)careersim_voice=([0-9a-f-]{36})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
}

interface ApprovedLine { owner: string; shift: number; role: string; expires: number; text: string; voice: Voice }

export class DialogueAudio {
  private readonly lines = new Map<string, ApprovedLine>();
  private readonly bridge: ElevenLabsTtsBridge;
  private readonly env: NodeJS.ProcessEnv;
  constructor(env: NodeJS.ProcessEnv, transport: typeof fetch) {
    this.env = env;
    this.bridge = new ElevenLabsTtsBridge(new ClipCache(), env, transport);
  }

  issue(req: Request, res: Response, memory: SimulationMemory, speaker: CharacterId, reply: NpcResponsePayload) {
    if (!this.env.ELEVENLABS_API_KEY?.trim() || reply.leadOutcome === 'no_answer') return {};
    let voice = voices[speaker];
    if (!voice) {
      const index = memory.leads.filter(lead => lead.kind === 'rejector').findIndex(lead => lead.id === speaker);
      if (index < 0) return {};
      voice = rejectorVoices[index % rejectorVoices.length];
    }
    const text = reply.spokenResponse.replace(/[*\x60#]/g, '').replace(/_+/g, ' ').trim();
    if (!text) return {};
    let owner = browserId(req);
    if (!owner) {
      owner = randomUUID();
      res.cookie('careersim_voice', owner, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api' });
    }
    const now = Date.now();
    for (const [id, line] of this.lines) {
      if (line.expires <= now) this.lines.delete(id);
    }
    if (this.lines.size >= 512) this.lines.delete(this.lines.keys().next().value!);
    const audioId = randomUUID();
    this.lines.set(audioId, { owner, shift: memory.startedAt, role: memory.role, expires: now + 600_000, text, voice });
    return { audioId };
  }

  finish(req: Request, memory: SimulationMemory) {
    const owner = browserId(req);
    for (const [id, line] of this.lines) {
      if (line.owner === owner && line.shift === memory.startedAt && line.role === memory.role) this.lines.delete(id);
    }
  }

  async play(req: Request, res: Response) {
    res.set('Cache-Control', 'private, no-store');
    const line = this.lines.get(req.params.audioId);
    if (!line || line.owner !== browserId(req) || line.expires <= Date.now()) return res.sendStatus(404);
    try {
      const clip = await this.bridge.synthesize(line.voice, line.text);
      return res.type(clip.contentType).send(Buffer.from(clip.bytes));
    } catch {
      return res.status(503).json({ error: 'Use browser speech for this line.' });
    }
  }
}
