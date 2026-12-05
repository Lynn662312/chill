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
import { missionLayout, wallOccluders } from '../scene/workplace';
import { pathToPlayer } from './colleagueVisit';
import { CollisionWorld } from '../../../../background/src/world/collision.js';
import { salesRoom, studioRoom } from '../../../../background/src/config/dayOneRooms.js';

test('the studio meeting controls start at the front of the marked meeting carpet', () => {
  const { meetingBounds } = missionLayout('analyst');
  const carpet = studioRoom.floorZones.find(zone => zone.id === 'manager')!;
  assert.equal(meetingBounds.maxZ, carpet.maxZ);
});

test('a colleague can approach an away-from-desk player through a doorway and walk back to the office', () => {
  const floor = new CollisionWorld({ minX: -6, maxX: 6, minZ: -5, maxZ: 5 });
  floor.addBox(-0.1, 0.1, -5, 2);
  const wall: WallOccluder = { id: 'glass', kind: 'partition', min: { x: -0.1, y: 0, z: -5 }, max: { x: 0.1, y: 3, z: 2 } };
  const office = { x: -4, z: -2 }, player = { x: 1, z: -2 }, desk = { x: -4, z: 4 };
  const route = pathToPlayer(floor, office, player, desk, [wall], 0.3);
  assert.ok(route.length > 2 && route.some(([, z]) => z > 2));
  const [x, z] = route.at(-1)!;
  assert.ok(floorDistance(player, { x, z }) <= 2.5 && x > 0.1);
  const back = floor.findPath(x, z, office.x, office.z, 0.3);
  assert.ok(back?.length);
  const steps = [...route, ...back];
  assert.deepEqual(steps.at(-1), [office.x, office.z]);
  assert.ok(steps.every(([x,z], i) => !i || floor.canWalk(steps[i-1][0], steps[i-1][1], x, z, 0.3)));
  floor.addBox(-0.1, 0.1, 2, 5);
  assert.deepEqual(pathToPlayer(floor, office, player, desk, [wall], 0.3), []);
});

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

test('meeting chain: carry laptop, take the HDMI end, set the laptop down, plug in, pitch', () => {
  const mem = createInitialMemory('analyst');
  mem.handbookOpened = true;
  mem.pcUnlocked.desk = true;
  const at = (hdmiStage: 'loose' | 'held' | 'connected', laptopPlaced = false) =>
    getActiveObjective({ memory: mem, hdmiStage, visitorAtDesk: null, laptopPlaced });
  assert.equal(at('loose').id, 'read_requests');

  mem.elapsedSeconds = MEETING_DEADLINE_SECONDS - 60;
  assert.equal(at('loose').id, 'carry_laptop');
  mem.laptopState = 'carrying';
  const take = at('loose');
  assert.equal(take.id, 'take_hdmi');
  assert.equal(take.target, 'hdmi_connector');
  // Cable in hand: put the laptop on the table first.
  const place = at('held');
  assert.equal(place.id, 'place_laptop');
  assert.equal(place.target, 'meeting_table');
  // Laptop on the table, cable in hand: plug into the laptop itself.
  const plug = at('held', true);
  assert.equal(plug.id, 'plug_hdmi');
  assert.equal(plug.target, 'meeting_laptop');
  // Laptop set down before taking the cable: the marker goes back to the cable.
  assert.equal(at('loose', true).target, 'hdmi_connector');
  mem.laptopState = 'meeting_table';
  const pitch = at('connected');
  assert.equal(pitch.id, 'pitch');
  assert.equal(pitch.target, 'npc:boss');
  assert.match(pitch.detail, /Start pitch/);
  mem.meetingStarted = true;
  assert.doesNotMatch(at('connected').detail, /Start pitch/, 'no stale hint after the pitch starts');
  mem.meetingExchangeCount = 1;
  assert.equal(at('connected').target, null, 'marker disappears when the last task is done');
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
  const closed = wallOccluders([
    { id: 'glass', from: [0, 0], to: [6, 0], kind: 'glass', openings: [{ type: 'door', from: 2, to: 3, open: false }] },
  ] as unknown as Parameters<typeof wallOccluders>[0]);
  assert.deepEqual(closed.map(w => w.kind), ['partition', 'door', 'partition']);
  assert.equal(closed[1].open, false);
  assert.equal(closed.some(w => wallBlocks({ ...ear, x: 2.5 }, mouthThroughDoor, w)), true);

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
