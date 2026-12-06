import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { CharacterId, NpcResponsePayload, SimulationMemory } from '../src/types/simulation.ts';
import { ClipCache } from './clip-cache.ts';
import { ElevenLabsTtsBridge, type Voice } from './ttsBridge.ts';
import type { DoctorSpeakerId } from '../doctorPrompts.ts';
import profiles from '../../../ai/voices.json' with { type: 'json' };

// Office visitors and their corresponding phone leads share a voice.
const voices: Partial<Record<CharacterId, Voice>> = {
  agency: profiles.agency, boss: profiles.boss, manager: profiles.manager, mock_sales: profiles.sales,
  customer_handicraft: profiles['customer-bakery'], lead_29: profiles['customer-bakery'],
  customer_cafe: profiles['customer-cafe'], lead_37: profiles['customer-cafe'],
  customer_furniture: profiles['customer-furniture'], lead_44: profiles['customer-furniture'],
};
const doctorVoices: Record<DoctorSpeakerId, Voice> = {
  'dr-tan': profiles['dr-tan'],
  'dr-farah': profiles['dr-farah'],
  'nurse-aina': profiles['nurse-aina'],
  'nurse-ravi': profiles['nurse-ravi'],
  'nurse-mei': profiles['nurse-mei'],
  'patient-lim': profiles['patient-lim'],
};
const rejectorVoices = [
  profiles['rejector-ah-seng'], profiles['rejector-auntie-bee'], profiles['rejector-bro-kevin'],
  profiles['rejector-kak-siti'], profiles['rejector-boss-danny'], profiles['rejector-uncle-muthu'],
  profiles['rejector-miss-wendy'], profiles['rejector-abang-farid'],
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

  issueDoctorLine(req: Request, res: Response, speaker: DoctorSpeakerId, rawText: string) {
    if (!this.env.ELEVENLABS_API_KEY?.trim()) return {};
    const voice = doctorVoices[speaker];
    if (!voice) return {};
    const text = rawText.replace(/[*\x60#]/g, '').replace(/_+/g, ' ').trim().slice(0, 600);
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
    this.lines.set(audioId, { owner, shift: 0, role: 'doctor', expires: now + 600_000, text, voice });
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
