import { z } from "zod";

export const role = z.enum(["sales", "analyst"]);
const id = z.string().regex(/^[a-z][a-z0-9-]{0,49}$/);
const coordinate = z.number().min(-100_000).max(100_000);
const position = z.object({ x: coordinate, y: coordinate, z: coordinate });
const sceneCharacter = z.object({
  id,
  position,
  active: z.boolean(),
  isBlocked: z.boolean().optional(),
  blockedFromIds: z.array(id).max(32).optional(),
});
const bounds = z.object({
  id: z.string().max(80),
  minX: coordinate, maxX: coordinate, minZ: coordinate, maxZ: coordinate,
  minY: coordinate.optional(), maxY: coordinate.optional(),
  isOpen: z.boolean().optional(),
}).refine((box) =>
  box.minX <= box.maxX && box.minZ <= box.maxZ &&
  (box.minY === undefined ? box.maxY === undefined : box.maxY !== undefined && box.minY <= box.maxY),
  "Occluder bounds must be complete and ordered");
const progressCount = z.number().int().nonnegative().max(1_000_000);
const progress = z.object({
  elapsedSeconds: z.number().nonnegative().max(86_400),
  meetingDeadlineSeconds: z.number().positive().max(86_400),
  handbookOpened: z.boolean(),
  pcUnlockedDesk: z.boolean(),
  pcUnlockedColleague: z.boolean(),
  laptopState: z.enum(["desk", "carrying", "meeting_table"]),
  clientRequestsRead: z.boolean(),
  notesCharCount: progressCount,
  crmEntryCount: progressCount,
  meetingStarted: z.boolean(),
  meetingExchangeCount: progressCount,
  visitorWaitSecondsByCharacter: z.record(id, z.number().nonnegative().max(86_400)),
}).partial();

const optionalSpatial = z.object({
  userPos: position.optional(),
  characters: z.array(sceneCharacter).max(32).optional(),
  wallOccluders: z.array(bounds).max(256).optional(),
});
const requiredSpatial = optionalSpatial.required({ userPos: true, characters: true });
const utterance = z.object({
  userText: z.string().trim().min(1).max(1500),
  utteranceId: z.string().regex(/^[\w-]{1,64}$/),
  progress: progress.optional(),
});

const local = requiredSpatial.extend(utterance.shape).extend({
  isPhoneCall: z.literal(false).optional(),
  targetId: id.optional(),
});
const phone = optionalSpatial.extend(utterance.shape).extend({
  isPhoneCall: z.literal(true),
  callId: z.uuid(),
  inputMode: z.enum(["text", "voice"]),
  targetId: id.optional(),
});

function validScene(input: z.infer<typeof optionalSpatial>) {
  return (input.characters === undefined) === (input.userPos === undefined) &&
    new Set(input.characters?.map((entry) => entry.id)).size === (input.characters?.length ?? 0);
}

export const sessionInput = z.object({ role }).strict();
export const hearInput = local.strict().refine(validScene);
export const chatInput = z.union([local.strict(), phone.strict()]).refine(validScene);
export const dialInput = z.object({ phone: z.string().regex(/^555-0(?:100|2(?:0[1-9]|[1-4]\d|50))$/) }).strict();
export const hangupInput = z.object({ callId: z.uuid() }).strict();
export const rejectInput = z.object({ leadIndex: z.number().int().min(1).max(50), step: z.literal(1), callId: z.uuid() }).strict();
export const ttsInput = z.object({ audioId: z.uuid(), text: z.string().trim().min(1).max(4000) }).strict();

export type SceneInput = z.infer<typeof optionalSpatial>;
export type ProgressInput = z.infer<typeof progress>;
