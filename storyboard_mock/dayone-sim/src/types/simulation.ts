export type RoleType = 'sales' | 'analyst';

export type ViewMode = 'first' | 'third';

export type PcId = 'desk' | 'colleague';

export type LaptopState = 'desk' | 'carrying' | 'meeting_table';

export type CharacterId =
  | 'boss'
  | 'manager'
  | 'customer_handicraft'
  | 'customer_cafe'
  | 'customer_furniture'
  | 'mock_sales'
  | 'agency'
  | `lead_${number}`;

export type SceneCharacterId =
  | 'boss'
  | 'manager'
  | 'customer_handicraft'
  | 'customer_cafe'
  | 'mock_sales';

export type NpcAction =
  | 'stay'
  | 'walk_to_desk'
  | 'return_to_office'
  | 'walk_to_meeting'
  | 'exit_office'
  | 'hang_up'
  | 'nod'
  | 'gesture_explain'
  | 'cross_arms';

export type NpcEmotion =
  | 'neutral'
  | 'pleased'
  | 'skeptical'
  | 'impatient'
  | 'encouraging';

export type CameraPreset =
  | 'desk'
  | 'pc'
  | 'phone'
  | 'meeting'
  | 'visitor';

export type LeadKind = 'silent' | 'rejector' | 'bakery' | 'cafe' | 'furniture';
export type LeadCallStatus =
  | 'uncontacted'
  | 'no_answer'
  | 'rejected'
  | 'walk_in_booked'
  | 'phone_deal'
  | 'called';
export type PotentialRating = 'High' | 'Medium' | 'Low';
export type CrmFolder = 'Hot Leads' | 'Follow-Up' | 'Not Suitable';

export interface LeadRecord {
  id: `lead_${number}`;
  index: number;
  batch: 1 | 2;
  name: string;
  business: string;
  phone: string;
  kind: LeadKind;
  status: LeadCallStatus;
  summaryHint: string;
  quickExcuse?: string;
}

export interface CrmEntry {
  id: string;
  clientName: string;
  source: 'Walk-In' | 'Cold Call';
  requirements: string;
  budgetOrTimeline: string;
  potential: PotentialRating;
  folder: CrmFolder;
}

export interface SlideItem {
  id: string;
  title: string;
  bullets: string[];
}

export interface TechSpec {
  clientProblem: string;
  proposedSolution: string;
  coreFeatures: string;
  technicalRequirements: string;
  slides: SlideItem[];
}

export interface DialogueEntry {
  id: string;
  speaker: 'student' | CharacterId;
  speakerLabel: string;
  channel: 'desk' | 'phone' | 'meeting';
  text: string;
  timestamp: number;
  conversationWith?: CharacterId;
}

export interface NpcResponsePayload {
  audioId?: string;
  spokenResponse: string;
  action: NpcAction;
  emotion: NpcEmotion;
  unlockDirectory?: boolean;
  leadOutcome?: LeadCallStatus;
  scheduleWalkIn?: 'bakery' | 'cafe';
  targetId?: CharacterId;
  routing?: 'selected' | 'walk_closer' | 'phone' | 'legacy';
  fallback?: boolean;
}

export interface VirtualFileEntry {
  id: string;
  name: string;
  folderPath: string;
  type: 'folder' | 'text' | 'app';
  content?: string;
  appTarget?: 'crm' | 'specs' | 'directory' | 'tasks' | 'browser';
  modified: string;
  size: string;
}

export interface SimulationMemory {
  role: RoleType;
  startedAt: number;
  elapsedSeconds: number;
  meetingDeadlineSeconds: number;
  notes: string;
  agencyDirectoryUnlocked: boolean;
  leads: LeadRecord[];
  walkInsBooked: {
    bakery: boolean;
    cafe: boolean;
  };
  furnitureDealHeard: boolean;
  clientRequestsRead: boolean;
  laptopState: LaptopState;
  crmEntries: CrmEntry[];
  salesSummaryReport: string;
  salesReportSubmitted: boolean;
  techSpec: TechSpec;
  dialogueLog: DialogueEntry[];
  meetingStarted: boolean;
  meetingTranscript: string[];
  meetingExchangeCount: number;
  activeSlideIndex: number;
  visitedBy: Record<SceneCharacterId, boolean>;
  handbookOpened: boolean;
  pcUnlocked: Record<PcId, boolean>;
  actionLog: ActionLogEntry[];
  eventLog: DebriefRecord[];
  learnCardIds: string[];
  dismissedLearnCardIds: string[];
  eventFlags: Record<string, boolean | number | string>;
  reflection: { enjoyed: string; drained: string; tryAgain: string } | null;
}

export interface ActionLogEntry { id: string; at: number; actionId: string; detail?: string }
export interface DebriefRecord {
  eventId: string;
  at: number;
  text: string;
  tone: 'good' | 'notice' | 'warn';
  skillTags: string[];
  npcLine: string;
}
export interface SimulationEvent {
  id: string;
  role: RoleType | 'both';
  trigger: { kind: 'action'; actionId: string } | { kind: 'time'; atSeconds: number }
    | { kind: 'state'; key: string; op: '==' | '>='; value: boolean | number | string };
  effects: { key: string; value: boolean | number | string }[];
  skillTags: string[];
  learnCardId?: string;
  fallbackNpcLines: string[];
  debrief: { text: string; tone: 'good' | 'notice' | 'warn' };
}

export interface TaskItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface EvaluationBreakdown {
  communication: number;
  listeningAndNotes: number;
  thinkingAndOrganization: number;
  composureUnderPressure: number;
}

export interface EvaluationReport {
  overallScore: number;
  breakdown: EvaluationBreakdown;
  whatYouDidGreat: string;
  whatToImprove: string;
  careerFitRole: RoleType;
  careerFitExplanation: string;
}

export interface ActiveSpeakerState {
  audioId?: string;
  id: CharacterId;
  name: string;
  roleLabel: string;
  channel: 'desk' | 'phone' | 'meeting';
  emotion: NpcEmotion;
  lastSpokenText: string;
  isSpeaking: boolean;
}
