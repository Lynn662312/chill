import { randomUUID } from "node:crypto";
import { SoundTraversalEngine } from "./soundTraversal.ts";
import { observeProgressImpressions } from "./progressObserver.ts";
import { ThreeLayerPromptCache, type DialogueMenu } from "./promptCache.ts";
import { TWO_STEP_REJECTORS } from "./personas.ts";
import { callBrainRoute, ProviderError, type AiRuntimeEnv } from "./llmRouter.ts";
import type { ElevenLabsTtsBridge, Voice } from "./ttsBridge.ts";
import type { RawProgressSnapshot, RoleMode, SceneCharacterPosition } from "./types.ts";
import {
  chatInput, dialInput, hangupInput, hearInput, rejectInput, sessionInput, ttsInput,
  type ProgressInput, type SceneInput,
} from "../inob/careersim/input.ts";

export interface Character {
  id: string;
  name: string;
  persona: string;
  voice?: Voice;
  maxTokens: number;
  temperature: number;
  dialogue(events: string[], channel: "scene" | "phone"): {
    menu: DialogueMenu;
    validate: Parameters<typeof callBrainRoute>[0]["validate"];
  };
}

interface Line {
  characterId: string;
  spokenText: string;
  actions: string[];
  faces: string[];
  audioId?: string;
}

interface Call {
  id: string;
  leadIndex: number;
  targetId: string;
  hook: Line;
  agencyIntro?: boolean;
  agencyRequestedContacts?: boolean;
}

type Outcome = "no_answer" | "rejected" | "contacted" | "walk_in_booked" | "phone_deal";
type AcousticParams = Parameters<SoundTraversalEngine["propagateUserSpeech"]>[0];
type ApiResult = { status: number; json: unknown } | { status: 200; bytes: Uint8Array; contentType: string };
interface Session {
  role: RoleMode;
  expires: number;
  busy: boolean;
  acoustic: SoundTraversalEngine;
  recentReplies: Map<string, Array<{ addressedToId: string; timestampIso: string; text: string }>>;
  receipts: Map<string, { voice: Voice; sentences: Set<string> }>;
  processed: Map<string, { fingerprint: string; result: ApiResult }>;
  leads: Map<number, Outcome>;
  progress: ProgressInput;
  directoryUnlocked: boolean;
  call?: Call;
  lastSpeechAt: number;
}

const SESSION_TTL = 2 * 60 * 60_000;
const REJECTORS = new Map(TWO_STEP_REJECTORS.map((item) => [item.leadIndex, item]));
const BUYERS = new Map<number, { targetId: string; opening: string; event: string }>([
  [29, { targetId: "customer-bakery", opening: "Hello, Sweet Crumb Bakery. Durian puffs sold out till three ah. Who's this?", event: "book_bakery" }],
  [37, { targetId: "customer-cafe", opening: "Roast and Rush. My shop Wi-Fi just died and I'm six coffees in. You got ten seconds ah, what's up?", event: "book_cafe" }],
  [44, { targetId: "customer-furniture", opening: "TimberKing Furniture. Got delivery problem again lah. What you calling for?", event: "furniture_deal" }],
]);
const AGENCY_OPENING = "Apex Agency, Sarah speaking. Who's calling ah?";
const ok = (json: unknown): ApiResult => ({ status: 200, json });
const problem = (status: number, error: string): ApiResult => ({ status, json: { error } });

export function getActiveSceneNpcIdsForRole(role: RoleMode): string[] {
  return role === "sales" ? ["boss", "manager", "customer-bakery", "customer-cafe"] : ["boss", "manager", "sales"];
}

export function createAiBrainBackend(opts: {
  characters: ReadonlyMap<string, Character>;
  env: AiRuntimeEnv;
  tts: ElevenLabsTtsBridge;
  splitSpeech: (text: string) => string[];
  fetch?: typeof globalThis.fetch;
}) {
  const { characters, env, tts } = opts;
  const cache = new ThreeLayerPromptCache();
  const sessions = new Map<string, Session>();

  function line(session: Session, characterId: string, spokenText: string, actions: string[] = [], faces: string[] = [], leadIndex?: number): Line {
    const objectVoice = characters.get(characterId)?.voice;
    const variant = leadIndex === undefined ? undefined : REJECTORS.get(leadIndex);
    const matchingLeads = variant ? TWO_STEP_REJECTORS.filter((item) => item.personaId === characterId) : [];
    const voice = objectVoice && (variant ? {
      ...objectVoice,
      speed: Math.max(0.7, Math.min(1.2, objectVoice.speed + (matchingLeads.indexOf(variant) - 1) * 0.07)),
    } : objectVoice);
    const audioId = voice && env.ELEVENLABS_API_KEY ? randomUUID() : undefined;
    if (audioId && voice) {
      session.receipts.set(audioId, { voice, sentences: new Set(opts.splitSpeech(spokenText)) });
      if (session.receipts.size > 64) session.receipts.delete(session.receipts.keys().next().value!);
    }
    return { characterId, spokenText, actions, faces, ...(audioId ? { audioId } : {}) };
  }

  function start(role: RoleMode): ApiResult {
    const now = Date.now();
    for (const [token, session] of sessions) {
      if (session.expires <= now && !session.busy) sessions.delete(token);
    }
    if (sessions.size >= 128) return problem(503, "Too many active playthroughs.");
    const sessionId = randomUUID();
    const session: Session = {
      role, expires: now + SESSION_TTL, busy: false, acoustic: new SoundTraversalEngine(),
      recentReplies: new Map(), receipts: new Map(), processed: new Map(), leads: new Map(),
      progress: {}, directoryUnlocked: false, lastSpeechAt: 0,
    };
    sessions.set(sessionId, session);
    const opening = role === "sales"
      ? [line(session, "manager", "Eh, welcome ah. Check the handbook, then call the numbers on your laptop one by one. If they all say no, come tell me.", ["Point_Both_Hands"])]
      : [
          line(session, "manager", "Welcome ah. Check the handbook for your laptop password, read the client requests and bring your laptop for the meeting.", ["Wave_Greeting"]),
          line(session, "sales", "Weh, I put the three shop requests in client_requests.txt already. If you get stuck, come ask me lah.", ["Fix_Clothes"]),
        ];
    const playerAvatarId = role === "sales" ? "sales" : "product-analyst";
    return ok({
      sessionId, role, playerAvatarId, npcIds: getActiveSceneNpcIdsForRole(role),
      playerGlb: `/api/ai/models/${playerAvatarId}.glb`, opening,
    });
  }

  function scene(session: Session, input: SceneInput) {
    const allowed = getActiveSceneNpcIdsForRole(session.role);
    const positions: SceneCharacterPosition[] = [];
    for (const npc of input.characters ?? []) {
      const character = characters.get(npc.id);
      if (character && allowed.includes(npc.id)) positions.push({ ...npc, name: character.name });
    }
    return positions;
  }

  function nextSpeechTime(session: Session) {
    session.lastSpeechAt = Math.max(Date.now(), session.lastSpeechAt + 1);
    return new Date(session.lastSpeechAt);
  }

  function recordSpeech(session: Session, input: SceneInput & { userText: string }, timestamp: Date, phoneRecipient?: AcousticParams["phoneRecipient"]) {
    if (!input.userPos) return null;
    return session.acoustic.propagateUserSpeech({
      userPos: input.userPos, characters: scene(session, input), wallOccluders: input.wallOccluders,
      userText: input.userText, phoneRecipient, timestamp,
    });
  }

  function progressSnapshot(session: Session): RawProgressSnapshot {
    const leads = [...session.leads.values()];
    return {
      elapsedSeconds: 0, meetingDeadlineSeconds: 1200, handbookOpened: false,
      pcUnlockedDesk: false, pcUnlockedColleague: false, laptopState: "desk",
      clientRequestsRead: false, notesCharCount: 0, crmEntryCount: 0, meetingStarted: false, meetingExchangeCount: 0,
      ...session.progress,
      role: session.role, leadsTotal: 50, leadsCalled: leads.length,
      leadsRejected: leads.filter((status) => status === "rejected").length,
      leadsNoAnswer: leads.filter((status) => status === "no_answer").length,
      agencyDirectoryUnlocked: session.directoryUnlocked,
      walkInsBooked: {
        bakery: session.leads.get(29) === "walk_in_booked",
        cafe: session.leads.get(37) === "walk_in_booked",
      },
      furnitureDealHeard: session.leads.get(44) === "phone_deal",
    };
  }

  function dial(session: Session, phone: string): ApiResult {
    if (session.role !== "sales") return problem(409, "The cold-call task is for Sales.");
    if (session.call) return problem(409, "Hang up the current call first.");
    const agency = phone === "555-0100";
    const leadIndex = agency ? 0 : Number(phone.slice(-2));
    if (leadIndex > 25 && !session.directoryUnlocked) return problem(409, "Apex Agency has not unlocked this number yet.");

    const rejector = REJECTORS.get(leadIndex);
    const buyer = BUYERS.get(leadIndex);
    const targetId = agency ? "agency" : (rejector?.personaId ?? buyer?.targetId);
    if (!targetId) {
      session.leads.set(leadIndex, "no_answer");
      return ok({ phone, leadIndex, outcome: "no_answer", hangUp: true });
    }

    const callId = randomUUID();
    const hook = line(session, targetId, agency ? AGENCY_OPENING : (rejector?.turn1Hook ?? buyer!.opening), [], [], leadIndex);
    if (!agency && !session.leads.has(leadIndex)) session.leads.set(leadIndex, "contacted");
    session.call = { id: callId, leadIndex, targetId, hook };
    return ok({ ...hook, phone, callId, leadIndex, outcome: rejector ? "rejector" : "answered", hangUp: false });
  }

  function batchOneComplete(session: Session) {
    for (let index = 1; index <= 25; index++) {
      const outcome = session.leads.get(index);
      if (outcome !== "no_answer" && outcome !== "rejected") return false;
    }
    return true;
  }

  async function chat(session: Session, input: ReturnType<typeof chatInput.parse>, signal?: AbortSignal): Promise<ApiResult> {
    const onPhone = input.isPhoneCall === true;
    const call = onPhone ? session.call : undefined;
    if (onPhone && (!call || input.callId !== call.id)) return problem(409, "Dial the phone number first.");

    const positions = scene(session, input);
    const nearest = input.isPhoneCall !== true
      ? session.acoustic.resolveLeastDistanceTarget(input.userPos, positions, input.wallOccluders).target
      : null;
    const targetId = call?.targetId ?? nearest?.id;
    if (input.targetId && input.targetId !== targetId) return problem(409, "The supplied target is not eligible for this turn.");
    if (!targetId) return ok({ characterId: null, traversal: recordSpeech(session, input, nextSpeechTime(session)) });
    const meta = characters.get(targetId);
    if (!meta) return problem(404, "Unknown character.");
    const phoneRecipient = call ? { id: targetId, name: meta.name } : undefined;
    const timestamp = nextSpeechTime(session);
    const rejector = call ? REJECTORS.get(call.leadIndex) : undefined;
    const record = () => {
      if (!call) return recordSpeech(session, input, timestamp);
      session.acoustic.recordPhoneOnlyReply(targetId, meta.name, input.userText, timestamp);
      return input.isPhoneCall && input.inputMode === "voice" ? recordSpeech(session, input, timestamp, phoneRecipient) : null;
    };

    if (call && rejector) {
      const traversal = record();
      session.leads.set(call.leadIndex, "rejected");
      session.call = undefined;
      return ok({
        ...line(session, targetId, rejector.turn2Rejection, [], [], call.leadIndex), callId: call.id, leadIndex: call.leadIndex,
        hangUp: true, leadOutcome: "rejected", traversal,
      });
    }

    const batchComplete = session.role === "sales" && batchOneComplete(session);
    if (call?.leadIndex === 0) {
      call.agencyIntro ||= /\bcareer\s*sim\b/i.test(input.userText);
      call.agencyRequestedContacts ||= /\b(?:more|another|next|new|fresh|25|second)\b[^.!?]{0,55}\b(?:number|contact|batch|lead|list|directory)s?\b/i.test(input.userText);
    }
    const events = call?.leadIndex === 0
      ? (batchComplete && !session.directoryUnlocked && call.agencyIntro && call.agencyRequestedContacts ? ["unlock_directory"] : [])
      : call && session.leads.get(call.leadIndex) === "contacted" ? [BUYERS.get(call.leadIndex)!.event] : [];
    const { menu, validate } = meta.dialogue(events, onPhone ? "phone" : "scene");
    const impressions = observeProgressImpressions(targetId, progressSnapshot(session), onPhone);
    if (targetId === "agency" && !batchComplete) {
      impressions.push("The first callback list still needs finishing. Tell the caller to finish it before you send another batch.");
    } else if (targetId === "agency" && !session.directoryUnlocked && events.length === 0) {
      impressions.push("Before sending any numbers, confirm that the caller is from CareerSim and is asking for a fresh contact list.");
    }
    if (targetId === "manager" && session.role === "sales" && !batchComplete) impressions.push("Their first calling list is still in progress. Ask if they called finish and tell them to keep going. Save the Apex Agency instruction for after the list is finished.");
    if (targetId === "manager" && batchComplete && !session.directoryUnlocked) impressions.push("The initial list is finished. Ask whether they called finish and tell them to call Apex Agency at 555-0100 for more leads.");

    const prompt = cache.buildPrompt({
      characterId: targetId, characterName: meta.name, personaMarkdown: meta.persona,
      menu, channel: onPhone ? "phone" : "scene", role: session.role,
      acousticMemory: session.acoustic.getIsolatedMemory(targetId),
      priorReplies: session.recentReplies.get(targetId) ?? [],
      progressImpressions: impressions, userMessage: input.userText,
    });
    const reply = await callBrainRoute({
      prompt, env, fetch: opts.fetch ?? globalThis.fetch, signal, validate,
      maxTokens: meta.maxTokens, temperature: meta.temperature,
    });
    const traversal = record();
    const replyHeardByIds = nearest
      ? session.acoustic.propagateSceneReply(nearest, reply.spokenText, positions, input.wallOccluders ?? [], nextSpeechTime(session))
      : [];
    const replies = session.recentReplies.get(targetId) ?? [];
    replies.push({ addressedToId: targetId, timestampIso: timestamp.toISOString(), text: reply.spokenText });
    session.recentReplies.set(targetId, replies.slice(-8));

    const scheduleWalkIn = reply.event === "book_bakery" ? "bakery" : reply.event === "book_cafe" ? "cafe" : undefined;
    const unlockDirectory = reply.event === "unlock_directory";
    const leadOutcome = scheduleWalkIn ? "walk_in_booked" : reply.event === "furniture_deal" ? "phone_deal" : undefined;
    const hangUp = Boolean(call && (unlockDirectory || leadOutcome));
    if (unlockDirectory) session.directoryUnlocked = true;
    if (call && leadOutcome) session.leads.set(call.leadIndex, leadOutcome);
    if (hangUp) session.call = undefined;

    return ok({
      ...line(session, targetId, reply.spokenText, reply.actions, reply.faces),
      provider: reply.provider, model: reply.model, usage: reply.usage, latencyMs: reply.latencyMs,
      cacheHit: prompt.cacheHit, callId: call?.id, traversal, replyHeardByIds, scheduleWalkIn, unlockDirectory, leadOutcome, hangUp,
    });
  }

  async function handleJsonApi(method: string, pathname: string, body: unknown, sessionId?: string, signal?: AbortSignal): Promise<ApiResult> {
    if (method === "GET" && pathname === "/api/ai/health") {
      return ok({
        ok: true, hearingRadiusMeters: 15, characterCount: characters.size,
        openAiConfigured: Boolean(env.OPENAI_API_KEY), ollamaEnabled: env.AI_ALLOW_OLLAMA,
        elevenLabsConfigured: Boolean(env.ELEVENLABS_API_KEY), promptCache: cache.getStats(), voiceCache: tts.getStats(),
      });
    }
    if (method !== "POST") return problem(404, "Unknown AI route.");
    if (pathname === "/api/ai/session") {
      const parsed = sessionInput.safeParse(body);
      return parsed.success ? start(parsed.data.role) : problem(400, "Provide a role of sales or analyst.");
    }

    const session = sessionId && sessions.get(sessionId);
    if (!session || session.expires <= Date.now()) return problem(401, "Start an AI session for this playthrough.");
    session.expires = Date.now() + SESSION_TTL;

    if (pathname === "/api/ai/tts") {
      const parsed = ttsInput.safeParse(body);
      if (!parsed.success) return problem(400, "Provide an audioId and the reply sentence.");
      const clip = session.receipts.get(parsed.data.audioId);
      if (!clip?.sentences.has(parsed.data.text)) return problem(404, "Audio sentence is unavailable in this session.");
      try {
        return { status: 200, ...await tts.synthesize(clip.voice, parsed.data.text) };
      } catch (error) {
        if (error instanceof ProviderError) return problem(error.status, error.message);
        throw error;
      }
    }

    if (session.busy) return problem(409, "Wait for the current turn to finish.");
    session.busy = true;
    try {
      if (pathname === "/api/ai/dial") {
        const parsed = dialInput.safeParse(body);
        return parsed.success ? dial(session, parsed.data.phone) : problem(400, "Invalid phone number.");
      }
      if (pathname === "/api/ai/hang-up") {
        const parsed = hangupInput.safeParse(body);
        if (!parsed.success || parsed.data.callId !== session.call?.id) return problem(409, "There is no matching call.");
        session.call = undefined;
        return ok({ hangUp: true });
      }
      if (pathname === "/api/ai/phone-reject") {
        const parsed = rejectInput.safeParse(body);
        const call = session.call;
        if (!parsed.success || !call || call.id !== parsed.data.callId || call.leadIndex !== parsed.data.leadIndex || !REJECTORS.has(call.leadIndex)) {
          return problem(409, "Dial this rejector for the pickup. Submit a phone chat turn for the rejection.");
        }
        return ok({ ...call.hook, callId: call.id, leadIndex: call.leadIndex, step: 1, hangUp: false });
      }

      const isHear = pathname === "/api/ai/hear";
      if (!isHear && pathname !== "/api/ai/chat") return problem(404, "Unknown AI route.");
      const parsed = (isHear ? hearInput : chatInput).safeParse(body);
      if (!parsed.success) return problem(400, "Invalid utterance. Provide utteranceId, userText, and a valid scene or active phone call.");
      const input = parsed.data;
      const fingerprint = JSON.stringify([pathname, input]);
      const previous = session.processed.get(input.utteranceId);
      if (previous) return previous.fingerprint === fingerprint ? previous.result : problem(409, "This utteranceId was already used.");
      if (input.progress) Object.assign(session.progress, input.progress);

      const result = isHear ? ok(recordSpeech(session, input, nextSpeechTime(session))) : await chat(session, input, signal);
      if (result.status === 200) {
        session.processed.set(input.utteranceId, { fingerprint, result });
        if (session.processed.size > 64) session.processed.delete(session.processed.keys().next().value!);
      }
      return result;
    } catch (error) {
      if (error instanceof ProviderError) return problem(error.status, error.message);
      throw error;
    } finally {
      session.busy = false;
    }
  }

  return { handleJsonApi };
}
