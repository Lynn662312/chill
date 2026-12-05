import type {
  AcousticHearingEntry,
  CharacterAcousticMemory,
  SceneCharacterPosition,
  SoundTraversalResult,
  Vec3,
  WallOccluder,
} from "./types.ts";

export const DEFAULT_HEARING_RADIUS_METERS = 15;
export const DEFAULT_MAX_RECENT_HEARD = 8;

export function distance3D(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.hypot(dx, dy, dz);
}

export function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/**
 * Segment-vs-AABB intersection. Legacy occluders without height span all elevations.
 * Used as a backend safety check when `wallOccluders` are supplied alongside `isBlocked`.
 */
export function segmentIntersectsBoxXZ(a: Vec3, b: Vec3, box: WallOccluder): boolean {
  if (box.isOpen) return false;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  const dy = b.y - a.y;
  const checks: Array<[number, number]> = [
    [-dx, a.x - box.minX],
    [dx, box.maxX - a.x],
    [-dz, a.z - box.minZ],
    [dz, box.maxZ - a.z],
  ];
  if (box.minY !== undefined && box.maxY !== undefined) {
    checks.push([-dy, a.y - box.minY], [dy, box.maxY - a.y]);
  }
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function isCharacterAcousticallyBlocked(
  userPos: Vec3,
  character: SceneCharacterPosition,
  wallOccluders: WallOccluder[] = [],
): boolean {
  if (character.isBlocked) return true;
  for (const wall of wallOccluders) {
    if (segmentIntersectsBoxXZ(userPos, character.position, wall)) {
      return true;
    }
  }
  return false;
}

/**
 * Isolated per-character acoustic store.
 * Rules:
 * 1. Least-distance principle: user talks TO at most one unblocked active character inside < 15m.
 * 2. Acoustic hearing radius: ONLY unblocked active characters with `distance < 15m` hear the utterance.
 * 3. "Blocked = No Listen": anyone with `isBlocked === true` or occluded by a closed wall/partition hears NOTHING,
 *    even if their distance is < 15m.
 */
export class SoundTraversalEngine {
  private memories = new Map<string, CharacterAcousticMemory>();
  private readonly radiusMeters: number;
  private readonly maxRecentEntries: number;

  constructor(opts: { radiusMeters?: number; maxRecentEntries?: number } = {}) {
    this.radiusMeters = opts.radiusMeters ?? DEFAULT_HEARING_RADIUS_METERS;
    this.maxRecentEntries = opts.maxRecentEntries ?? DEFAULT_MAX_RECENT_HEARD;
  }

  propagateSceneReply(
    speaker: SceneCharacterPosition,
    spokenText: string,
    characters: SceneCharacterPosition[],
    wallOccluders: WallOccluder[],
    timestamp: Date,
  ): string[] {
    const heardByIds: string[] = [];
    for (const listener of characters) {
      if (listener.id === speaker.id || !listener.active ||
          listener.blockedFromIds?.includes(speaker.id) || speaker.blockedFromIds?.includes(listener.id)) continue;
      if (isCharacterAcousticallyBlocked(speaker.position, listener, wallOccluders)) continue;
      const distance = distance3D(speaker.position, listener.position);
      if (distance >= this.radiusMeters) continue;
      heardByIds.push(listener.id);
      this.appendHeardEntry(listener.id, {
        timestampIso: timestamp.toISOString(),
        clockTime: formatClockTime(timestamp),
        speaker: "npc",
        speakerName: speaker.name,
        addressedToId: "user",
        addressedToName: "Player",
        text: spokenText,
        distanceMeters: Number(distance.toFixed(2)),
      });
    }
    return heardByIds;
  }

  getRadiusMeters(): number {
    return this.radiusMeters;
  }

  /**
   * Least-distance principle: user can actively address ONLY the single nearest
   * active, UNBLOCKED character within `< radiusMeters` (15m).
   */
  resolveLeastDistanceTarget(
    userPos: Vec3,
    characters: SceneCharacterPosition[],
    wallOccluders: WallOccluder[] = [],
    maxAddressDistanceMeters = this.radiusMeters,
  ): {
    target: SceneCharacterPosition | null;
    distanceMeters: number | null;
    distances: Record<string, number>;
    blockedById: Record<string, boolean>;
  } {
    const distances: Record<string, number> = {};
    const blockedById: Record<string, boolean> = {};
    let best: SceneCharacterPosition | null = null;
    let bestDist = Infinity;

    for (const c of characters) {
      if (!c.active) continue;
      const d = distance3D(userPos, c.position);
      const blocked = isCharacterAcousticallyBlocked(userPos, c, wallOccluders);
      distances[c.id] = d;
      blockedById[c.id] = blocked;
      if (!blocked && d < maxAddressDistanceMeters &&
          (d < bestDist || (d === bestDist && best && c.id < best.id))) {
        best = c;
        bestDist = d;
      }
    }

    return {
      target: best,
      distanceMeters: best ? bestDist : null,
      distances,
      blockedById,
    };
  }

  /**
   * Propagates one user utterance to every active, UNBLOCKED character strictly inside `< 15m`.
   * Characters at `>= 15m` OR blocked by walls/partitions receive NOTHING.
   */
  propagateUserSpeech(params: {
    userPos: Vec3;
    userText: string;
    characters: SceneCharacterPosition[];
    wallOccluders?: WallOccluder[];
    phoneRecipient?: { id: string; name: string };
    timestamp?: Date;
  }): SoundTraversalResult {
    const text = params.userText.trim();
    const now = params.timestamp ?? new Date();
    const occluders = params.wallOccluders ?? [];
    const { target, distanceMeters, distances, blockedById } = this.resolveLeastDistanceTarget(
      params.userPos,
      params.characters,
      occluders,
    );

    const addressed = params.phoneRecipient ? null : target;

    const heardByIds: string[] = [];
    const ignoredOutOfRangeIds: string[] = [];
    const ignoredBlockedIds: string[] = [];

    if (!text) {
      for (const c of params.characters) {
        if (!c.active) continue;
        if (blockedById[c.id]) ignoredBlockedIds.push(c.id);
        else ignoredOutOfRangeIds.push(c.id);
      }
      return {
        addressedTarget: addressed,
        addressedDistanceMeters: addressed ? distances[addressed.id] ?? distanceMeters : null,
        heardByIds,
        ignoredOutOfRangeIds,
        ignoredBlockedIds,
        distancesByCharacterId: distances,
      };
    }

    const clockTime = formatClockTime(now);
    const timestampIso = now.toISOString();

    for (const c of params.characters) {
      if (!c.active || c.id === params.phoneRecipient?.id) continue;
      const d = distances[c.id] ?? distance3D(params.userPos, c.position);
      const blocked = blockedById[c.id] ?? isCharacterAcousticallyBlocked(params.userPos, c, occluders);
      if (blocked) {
        ignoredBlockedIds.push(c.id);
        continue;
      }
      if (d < this.radiusMeters) {
        heardByIds.push(c.id);
        this.appendHeardEntry(c.id, {
          timestampIso,
          clockTime,
          speaker: "user",
          addressedToId: params.phoneRecipient?.id ?? addressed?.id ?? "nearby_air",
          addressedToName: params.phoneRecipient ? `${params.phoneRecipient.name} (on phone)` : addressed?.name ?? "nobody in particular",
          text,
          distanceMeters: Number(d.toFixed(2)),
        });
      } else {
        ignoredOutOfRangeIds.push(c.id);
      }
    }

    return {
      addressedTarget: addressed,
      addressedDistanceMeters: addressed ? distanceMeters : null,
      heardByIds,
      ignoredOutOfRangeIds,
      ignoredBlockedIds,
      distancesByCharacterId: distances,
    };
  }

  /** Direct 1:1 phone call utterance only for that remote phone character. */
  recordPhoneOnlyReply(characterId: string, characterName: string, userText: string, timestamp = new Date()): void {
    const clean = userText.trim();
    if (!clean) return;
    this.appendHeardEntry(characterId, {
      timestampIso: timestamp.toISOString(),
      clockTime: formatClockTime(timestamp),
      speaker: "user",
      addressedToId: characterId,
      addressedToName: `${characterName} (on phone)`,
      text: clean,
      distanceMeters: 0,
    });
  }

  getIsolatedMemory(characterId: string): CharacterAcousticMemory {
    const existing = this.memories.get(characterId);
    if (!existing) {
      return { characterId, rollingDigest: "", recentEntries: [], totalHeardCount: 0 };
    }
    return {
      characterId: existing.characterId,
      rollingDigest: existing.rollingDigest,
      recentEntries: existing.recentEntries.map((e) => ({ ...e })),
      totalHeardCount: existing.totalHeardCount,
    };
  }

  clearCharacter(characterId: string): void {
    this.memories.delete(characterId);
  }

  clearAll(): void {
    this.memories.clear();
  }

  private appendHeardEntry(characterId: string, entry: AcousticHearingEntry): void {
    let mem = this.memories.get(characterId);
    if (!mem) {
      mem = { characterId, rollingDigest: "", recentEntries: [], totalHeardCount: 0 };
      this.memories.set(characterId, mem);
    }

    mem.recentEntries.push(entry);
    mem.totalHeardCount += 1;

    if (mem.recentEntries.length > this.maxRecentEntries) {
      const evicted = mem.recentEntries.shift()!;
      const shortSnippet = evicted.text.length > 70 ? `${evicted.text.slice(0, 67)}...` : evicted.text;
      const line = `[${evicted.clockTime}] ${evicted.speakerName ?? "Player"} to ${evicted.addressedToName}: "${shortSnippet}"`;
      mem.rollingDigest = mem.rollingDigest
        ? `${mem.rollingDigest}; ${line}`.slice(-600)
        : line;
    }
  }
}
