import type { CharacterId, SimulationMemory } from '../types/simulation.ts';

export interface Position3 { x: number; y: number; z: number }
export interface SpatialNpc { id: CharacterId; position: Position3; active: boolean; hidden?: boolean }
export interface WallOccluder {
  id: string;
  min: Position3;
  max: Position3;
  kind?: 'wall' | 'door' | 'partition';
  open?: boolean;
  active?: boolean;
}
export interface ConversationSpace {
  userPos: Position3;
  npcs: SpatialNpc[];
  wallOccluders: WallOccluder[];
}

export const WALK_CLOSER = 'Walk closer to someone in the same room to talk.';
export const HEARING_RANGE_M = 15;
export const validPosition = (p: Position3) => p && (['x', 'y', 'z'] as const).every(k => Number.isFinite(p[k]));
export const distance3D = (a: Position3, b: Position3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Segment/AABB slab intersection in all three axes. Grazing a wall blocks speech too.
export function wallBlocks(from: Position3, to: Position3, wall: WallOccluder): boolean {
  if (wall.active === false || (wall.kind === 'door' && wall.open === true)) return false;
  let near = 0, far = 1;
  for (const axis of ['x', 'y', 'z'] as const) {
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-9) {
      if (from[axis] < wall.min[axis] || from[axis] > wall.max[axis]) return false;
    } else {
      const a = (wall.min[axis] - from[axis]) / delta;
      const b = (wall.max[axis] - from[axis]) / delta;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
      if (near > far) return false;
    }
  }
  return true;
}

export function selectConversationTarget(space: ConversationSpace): SpatialNpc | null {
  if (!validPosition(space.userPos)) return null;
  return space.npcs.filter(npc => npc.active && !npc.hidden && validPosition(npc.position)
    && distance3D(space.userPos, npc.position) < HEARING_RANGE_M
    && !space.wallOccluders.some(w => wallBlocks(space.userPos, npc.position, w)))
    .sort((a, b) => distance3D(space.userPos, a.position) - distance3D(space.userPos, b.position)
      || a.id.localeCompare(b.id))[0] ?? null;
}

const aliases: Partial<Record<CharacterId, CharacterId>> = { lead_29: 'customer_handicraft', lead_37: 'customer_cafe', lead_44: 'customer_furniture' };
const identity = (id: CharacterId) => aliases[id] ?? id;

// A phone conversation belongs to its remote participant. No nearby NPC, private
// notebook, CRM entry or other caller's transcript is included in an NPC prompt.
export function memoryForConversation(memory: SimulationMemory, target: CharacterId, channel: 'desk' | 'phone'): SimulationMemory {
  const owner = identity(target);
  return {
    ...memory,
    notes: '', crmEntries: [], salesSummaryReport: '',
    techSpec: { clientProblem: '', proposedSolution: '', coreFeatures: '', technicalRequirements: '', slides: [] },
    meetingTranscript: [], actionLog: [], eventLog: [], reflection: null,
    dialogueLog: memory.dialogueLog.filter(entry => entry.channel === channel && (entry.speaker === 'student'
      ? entry.conversationWith && identity(entry.conversationWith) === owner
      : identity(entry.speaker) === owner && (!entry.conversationWith || identity(entry.conversationWith) === owner))),
  };
}
