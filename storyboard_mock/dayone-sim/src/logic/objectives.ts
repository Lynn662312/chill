import { MEETING_DEADLINE_SECONDS } from './simulationRules';
import type { SceneCharacterId, SimulationMemory } from '../types/simulation';

// One active objective at a time, derived only from simulation state. The scene
// resolves `target` to the real object in the office and draws the marker there.

export type HdmiStage = 'loose' | 'held' | 'connected';

export type ObjectiveTarget =
  | 'handbook'
  | 'laptop'
  | 'desk_phone'
  | 'smartphone'
  | 'side_pc'
  | 'hdmi_connector'
  | 'meeting_table'
  | 'meeting_laptop'
  | `npc:${SceneCharacterId}`;

export interface Objective {
  id: string;
  title: string;
  detail: string;
  target: ObjectiveTarget | null;
}

export interface ObjectiveInput {
  memory: SimulationMemory;
  hdmiStage: HdmiStage;
  // The laptop sits on the meeting table but the cable is not plugged in yet (scene-only state;
  // memory.laptopState stays 'carrying' until the cable goes in).
  laptopPlaced?: boolean;
  // A walk-in customer currently sitting at the player's desk, if any.
  visitorAtDesk: SceneCharacterId | null;
}

const VISITOR_NAMES: Partial<Record<SceneCharacterId, string>> = {
  customer_handicraft: 'Auntie Mei Lin',
  customer_cafe: 'Marcus',
};

// Characters the student has actually addressed, from the dialogue log.
export function charactersSpokenTo(memory: SimulationMemory): Set<string> {
  const spoken = new Set<string>();
  for (const entry of memory.dialogueLog) {
    const withWhom = (entry as { conversationWith?: string }).conversationWith;
    if (entry.speaker === 'student' && withWhom) spoken.add(withWhom);
  }
  return spoken;
}

function meetingObjective(memory: SimulationMemory, hdmiStage: HdmiStage, laptopPlaced: boolean): Objective {
  if (memory.laptopState === 'meeting_table') {
    if (memory.meetingExchangeCount >= 1) {
      return { id: 'wrap_up', title: 'Wrap up your day', detail: 'Press End Day when you are ready for your score.', target: null };
    }
    return { id: 'pitch', title: 'Pitch to Boss Richard', target: 'npc:boss',
      detail: memory.meetingStarted
        ? 'Talk through your slides. Tap Speak, or choose Type instead.'
        : 'Press Start pitch, then talk through your slides.' };
  }
  if (memory.laptopState === 'desk') {
    return { id: 'carry_laptop', title: 'Bring your laptop to the meeting room',
      detail: 'Open your laptop and choose Carry laptop.', target: 'laptop' };
  }
  // Carrying, or already set down on the table: the cable and the laptop can be handled in either order.
  if (hdmiStage !== 'held') {
    return { id: 'take_hdmi', title: 'Pick up the HDMI cable',
      detail: 'The loose end lies on the meeting table. The other end stays in the screen hub.', target: 'hdmi_connector' };
  }
  if (!laptopPlaced) {
    return { id: 'place_laptop', title: 'Set your laptop on the meeting table',
      detail: 'Click the meeting table next to the hub.', target: 'meeting_table' };
  }
  return { id: 'plug_hdmi', title: 'Plug the HDMI cable into your laptop',
    detail: 'Click your laptop on the meeting table to plug the HDMI cable in.', target: 'meeting_laptop' };
}

function salesObjective(memory: SimulationMemory, visitorAtDesk: SceneCharacterId | null): Objective | null {
  const batch1Called = memory.leads.some(l => l.batch === 1 && l.status !== 'uncontacted');
  if (!batch1Called) {
    return { id: 'call_batch1', title: 'Call a number from Batch 1',
      detail: 'Find the numbers in your laptop phone list, then dial on the desk phone.', target: 'desk_phone' };
  }
  if (!memory.agencyDirectoryUnlocked) {
    return { id: 'call_agency', title: 'Ask Apex Agency for more numbers',
      detail: 'Call 555-0100 and ask for the next 25 numbers.', target: 'desk_phone' };
  }
  if (visitorAtDesk && !charactersSpokenTo(memory).has(visitorAtDesk)) {
    const name = VISITOR_NAMES[visitorAtDesk] ?? 'your visitor';
    return { id: 'greet_visitor', title: `Talk to ${name}`,
      detail: 'They are waiting at your desk. Walk over and say hello.', target: `npc:${visitorAtDesk}` };
  }
  if (!memory.walkInsBooked.bakery && !memory.walkInsBooked.cafe) {
    return { id: 'find_buyer', title: 'Find a real buyer in Batch 2',
      detail: 'Keep calling. A friendly pitch can get them to visit.', target: 'desk_phone' };
  }
  if (!memory.furnitureDealHeard) {
    return { id: 'furniture_call', title: 'Hear out the furniture buyer',
      detail: 'One Batch 2 shop only talks on the phone. Take notes.', target: 'desk_phone' };
  }
  if (memory.crmEntries.length === 0) {
    return { id: 'log_crm', title: 'Log your leads in the CRM',
      detail: 'Open CRM Tracker on your laptop.', target: 'laptop' };
  }
  return null;
}

function analystObjective(memory: SimulationMemory): Objective | null {
  if (!memory.clientRequestsRead) {
    return { id: 'read_requests', title: 'Read client_requests.txt',
      detail: 'It is on your laptop desktop. Sales Alex left it for you.', target: 'laptop' };
  }
  const planWritten = memory.notes.trim().length >= 25 || memory.techSpec.clientProblem.trim().length >= 15;
  if (!planWritten) {
    return { id: 'write_plan', title: 'Write your plan in notes.txt',
      detail: 'What does each client need, and what should we do first?', target: 'laptop' };
  }
  return null;
}

export function getActiveObjective({ memory, hdmiStage, visitorAtDesk, laptopPlaced = false }: ObjectiveInput): Objective {
  if (!memory.handbookOpened) {
    return { id: 'read_handbook', title: 'Read the handbook on your desk',
      detail: 'Your laptop password is inside.', target: 'handbook' };
  }
  if (!memory.pcUnlocked.desk && memory.laptopState === 'desk') {
    return { id: 'unlock_laptop', title: 'Sign in to your laptop',
      detail: 'The password is in the handbook.', target: 'laptop' };
  }
  const roleStep = memory.role === 'sales' ? salesObjective(memory, visitorAtDesk) : analystObjective(memory);
  // Close to the meeting, or once the laptop leaves the desk, the meeting comes first.
  const meetingSoon = memory.elapsedSeconds >= MEETING_DEADLINE_SECONDS - 120;
  if (roleStep && !meetingSoon && memory.laptopState === 'desk' && !memory.meetingStarted) return roleStep;
  return meetingObjective(memory, hdmiStage, laptopPlaced);
}
