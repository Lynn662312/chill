export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type RoleMode = "sales" | "analyst";

export interface WallOccluder {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** If true, sound passes freely (e.g. an open doorway or open partition). */
  isOpen?: boolean;
}

export interface SceneCharacterPosition {
  id: string;
  name: string;
  position: Vec3;
  active: boolean;
  /** Set true by frontend raycast/room check when walls/closed doors block line-of-sound ("blocked = no listen"). */
  isBlocked?: boolean;
  /** Optional room/zone identifier; useful for debugging or room-level diagnostics. */
  roomId?: string;
}

export interface AcousticHearingEntry {
  timestampIso: string;
  clockTime: string;
  speaker: "user";
  addressedToId: string;
  addressedToName: string;
  text: string;
  distanceMeters: number;
}

export interface CharacterAcousticMemory {
  characterId: string;
  rollingDigest: string;
  recentEntries: AcousticHearingEntry[];
  totalHeardCount: number;
}

export interface SoundTraversalResult {
  addressedTarget: SceneCharacterPosition | null;
  addressedDistanceMeters: number | null;
  heardByIds: string[];
  ignoredOutOfRangeIds: string[];
  ignoredBlockedIds: string[];
  distancesByCharacterId: Record<string, number>;
}

export interface RawProgressSnapshot {
  role: RoleMode;
  elapsedSeconds: number;
  meetingDeadlineSeconds: number;
  handbookOpened: boolean;
  pcUnlockedDesk: boolean;
  pcUnlockedColleague: boolean;
  laptopState: "desk" | "carrying" | "meeting_table";
  clientRequestsRead: boolean;
  leadsTotal: number;
  leadsCalled: number;
  leadsRejected: number;
  leadsNoAnswer: number;
  agencyDirectoryUnlocked: boolean;
  walkInsBooked: {
    bakery: boolean;
    cafe: boolean;
  };
  furnitureDealHeard: boolean;
  notesCharCount: number;
  crmEntryCount: number;
  meetingStarted: boolean;
  meetingExchangeCount: number;
  visitorWaitSecondsByCharacter?: Record<string, number>;
}

export interface ThreeLayerPrompt {
  characterId: string;
  /** Layer 1: Static byte-identical prefix per character (maximizes KV / prompt prefix cache). */
  layer1PersonaPrefix: string;
  layer1Hash: string;
  /** Layer 2: Strictly isolated per-character dynamic context (overheard <50m log + approximate progress glance). */
  layer2IsolatedContext: string;
  layer2Hash: string;
  /** Layer 3: Current turn input asking AI to reply explicitly using Layer 1 + Layer 2. */
  layer3UserPrompt: string;
  /** Combined messages array ready for OpenAI-compatible or Ollama /api/chat routes. */
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  cacheHit: {
    layer1PrefixReused: boolean;
    layer2ContextReused: boolean;
  };
}

export interface BrainRouteResult {
  characterId: string;
  provider: "openai" | "ollama";
  model: string;
  rawText: string;
  spokenText: string;
  actions: string[];
  faces: string[];
  latencyMs: number;
  promptTokensEstimate: number;
  cachedPromptChars: number;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    cachedTokens?: number;
  };
}
