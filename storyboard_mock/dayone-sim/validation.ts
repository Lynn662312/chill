import Ajv from 'ajv';
import { createInitialMemory, createInitialLeads } from './src/logic/simulationRules.ts';
import type { SimulationMemory } from './src/types/simulation.ts';
import type { ConversationSpace } from './src/logic/conversationRouting.ts';

const string = { type: 'string', maxLength: 50000 };
const boolean = { type: 'boolean' };
const number = { type: 'number', minimum: 0 };
const array = (items: object, maxItems = 1000) => ({ type: 'array', items, maxItems });
const object = (properties: object, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const slide = object({ id: string, title: string, bullets: array(string, 100) });
const memorySchema = object({
  role: { enum: ['sales', 'analyst'] }, startedAt: number, elapsedSeconds: number, meetingDeadlineSeconds: number,
  notes: string, agencyDirectoryUnlocked: boolean,
  leads: array(object({ id: { type: 'string', pattern: '^lead_([1-9]|[1-4][0-9]|50)$' },
    status: { enum: ['uncontacted', 'no_answer', 'rejected', 'walk_in_booked', 'phone_deal', 'called'] } }), 50),
  walkInsBooked: object({ bakery: boolean, cafe: boolean }), furnitureDealHeard: boolean, clientRequestsRead: boolean,
  laptopState: { enum: ['desk', 'carrying', 'meeting_table'] },
  crmEntries: array(object({ id: string, clientName: string, source: string, requirements: string, budgetOrTimeline: string, potential: string, folder: string }), 100),
  salesSummaryReport: string, salesReportSubmitted: boolean,
  techSpec: object({ clientProblem: string, proposedSolution: string, coreFeatures: string, technicalRequirements: string, slides: array(slide, 50) }),
  dialogueLog: array(object({ id: string, speaker: string, speakerLabel: string, channel: { enum: ['desk', 'phone', 'meeting'] }, text: string, timestamp: number, conversationWith: string },
    ['id','speaker','speakerLabel','channel','text','timestamp'])),
  meetingStarted: boolean, meetingTranscript: array(string), meetingExchangeCount: number, activeSlideIndex: number,
  visitedBy: object({ boss: boolean, manager: boolean, customer_handicraft: boolean, customer_cafe: boolean, mock_sales: boolean }),
  handbookOpened: boolean, pcUnlocked: object({ desk: boolean, colleague: boolean }),
});
const ajv = new Ajv({ strict: false });
// Older clients omit the learning journal. Validate it when supplied, then use the initial defaults.
Object.assign(memorySchema.properties, {
  actionLog: array(object({ id: string, at: number, actionId: string, detail: string }, ['id','at','actionId'])),
  eventLog: array(object({ eventId: string, at: number, text: string, skillTags: array(string) })),
  eventFlags: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean'] } },
  learnCardIds: array(string), dismissedLearnCardIds: array(string),
});
const validateMemory = ajv.compile(memorySchema);
export function readMemory(input: unknown): SimulationMemory | null {
  if (!validateMemory(input)) return null;
  const m = input as unknown as SimulationMemory;
  // Preserve recorded statuses but use the authored roster, phone numbers and kinds.
  const initial = createInitialMemory(m.role, m.startedAt);
  return { ...initial, ...m, leads: createInitialLeads().map(lead => ({ ...lead, status: m.leads.find(l => l.id === lead.id)?.status ?? 'uncontacted' })) };
}

const position = object({ x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } });
const validateSpace = ajv.compile(object({
  userPos: position,
  npcs: array(object({ id: string, position, active: boolean, hidden: boolean }, ['id', 'position', 'active']), 50),
  wallOccluders: array(object({ id: string, min: position, max: position,
    kind: { enum: ['wall', 'door', 'partition'] }, open: boolean, active: boolean }, ['id', 'min', 'max']), 500),
}));
export function validSpace(input: unknown): input is ConversationSpace {
  return Boolean(validateSpace(input)) && (input as ConversationSpace).wallOccluders.every(w => (['x', 'y', 'z'] as const).every(axis => w.min[axis] <= w.max[axis]));
}
