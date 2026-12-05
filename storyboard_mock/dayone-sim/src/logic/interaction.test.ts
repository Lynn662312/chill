import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialMemory, MEETING_DEADLINE_SECONDS } from './simulationRules';
import { getActiveObjective } from './objectives';
import {
  INTERACTION_RANGE_M,
  floorDistance,
  formatGuideDistance,
  walkCloserHint,
  withinReach,
} from './interactionRules';
import { selectConversationTarget, wallBlocks } from './conversationRouting';
import type { WallOccluder } from './conversationRouting';
import { wallOccluders } from '../scene/workplace';
import { salesRoom, studioRoom } from '../../../../background/src/config/dayOneRooms.js';

test('proximity gate is 2.2 m on the floor plane and ignores height', () => {
  assert.equal(INTERACTION_RANGE_M, 2.2);
  assert.equal(withinReach({ x: 0, z: 0 }, { x: 2.2, z: 0 }), true);
  assert.equal(withinReach({ x: 0, z: 0 }, { x: 2.21, z: 0 }), false);
  assert.equal(floorDistance({ x: 0, z: 0 }, { x: 3, z: 4 }), 5);
  assert.equal(walkCloserHint('Desk phone', 3.44), 'Desk phone is 3.4 m away. Walk closer to use it.');
  assert.equal(walkCloserHint('Elena', 12.3, 'talk'), 'Elena is 12 m away. Walk closer to talk.');
  assert.equal(formatGuideDistance(1.5), 'Within reach');
  assert.equal(formatGuideDistance(6.24), '6.2 m');
});

test('one objective at a time, driven only by simulation state', () => {
  const mem = createInitialMemory('sales');
  const at = () => getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: null });

  assert.equal(at().id, 'read_handbook');
  assert.equal(at().target, 'handbook');
  mem.handbookOpened = true;
  assert.equal(at().id, 'unlock_laptop');
  mem.pcUnlocked.desk = true;
  assert.equal(at().id, 'call_batch1');
  assert.equal(at().target, 'desk_phone');
  mem.leads.find((l) => l.batch === 1)!.status = 'no_answer';
  assert.equal(at().id, 'call_agency');
  mem.agencyDirectoryUnlocked = true;
  assert.equal(at().id, 'find_buyer');

  // A visitor at the desk takes priority until the student talks to them.
  const visitor = getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: 'customer_handicraft' });
  assert.equal(visitor.id, 'greet_visitor');
  assert.equal(visitor.target, 'npc:customer_handicraft');
  mem.dialogueLog.push({
    id: 's1', speaker: 'student', speakerLabel: 'You', channel: 'desk', text: 'Hello Auntie',
    timestamp: 1, conversationWith: 'customer_handicraft',
  });
  assert.notEqual(
    getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: 'customer_handicraft' }).id,
    'greet_visitor'
  );
});

test('meeting chain: carry laptop, take the HDMI end, plug in, pitch', () => {
  const mem = createInitialMemory('analyst');
  mem.handbookOpened = true;
  mem.pcUnlocked.desk = true;
  assert.equal(getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: null }).id, 'read_requests');

  mem.elapsedSeconds = MEETING_DEADLINE_SECONDS - 60;
  assert.equal(getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: null }).id, 'carry_laptop');
  mem.laptopState = 'carrying';
  const take = getActiveObjective({ memory: mem, hdmiStage: 'loose', visitorAtDesk: null });
  assert.equal(take.id, 'take_hdmi');
  assert.equal(take.target, 'hdmi_connector');
  const plug = getActiveObjective({ memory: mem, hdmiStage: 'held', visitorAtDesk: null });
  assert.equal(plug.id, 'plug_hdmi');
  assert.equal(plug.target, 'meeting_table');
  mem.laptopState = 'meeting_table';
  const pitch = getActiveObjective({ memory: mem, hdmiStage: 'connected', visitorAtDesk: null });
  assert.equal(pitch.id, 'pitch');
  assert.equal(pitch.target, 'npc:boss');
  mem.meetingExchangeCount = 1;
  assert.equal(getActiveObjective({ memory: mem, hdmiStage: 'connected', visitorAtDesk: null }).target, null);
});

test('wall occluders: solid walls block speech, door gaps let it through', () => {
  for (const room of [salesRoom, studioRoom]) {
    const occ: WallOccluder[] = wallOccluders(room.walls);
    assert.ok(occ.length >= room.walls.length, 'every wall produces at least one box');
    for (const w of occ) {
      assert.ok(w.max.x > w.min.x && w.max.z > w.min.z && w.max.y > w.min.y, `${w.id} has volume`);
      if (w.kind === 'door') assert.equal(w.open, true);
    }
  }
  // A single straight wall with a doorway, along X at z = 0.
  const occ = wallOccluders([
    { id: 'w', from: [0, 0], to: [6, 0], kind: 'solid', openings: [{ type: 'door', from: 2, to: 3 }] },
  ] as unknown as Parameters<typeof wallOccluders>[0]);
  assert.deepEqual(occ.map((o) => o.kind), ['wall', 'door', 'wall']);
  const ear = { x: 1, y: 1.6, z: -2 };
  const mouthBehindWall = { x: 1, y: 1.6, z: 2 };
  const mouthThroughDoor = { x: 2.5, y: 1.6, z: 2 };
  assert.equal(occ.some((w) => wallBlocks(ear, mouthBehindWall, w)), true);
  assert.equal(occ.some((w) => wallBlocks({ ...ear, x: 2.5 }, mouthThroughDoor, w)), false);

  const target = selectConversationTarget({
    userPos: ear,
    npcs: [
      { id: 'manager', position: mouthBehindWall, active: true },
      { id: 'boss', position: { x: 4, y: 1.6, z: -3 }, active: true },
    ],
    wallOccluders: occ,
  });
  assert.equal(target?.id, 'boss', 'the closer NPC behind the wall is skipped');
});
