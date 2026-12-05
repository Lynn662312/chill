// Reach and hearing rules for the 3D office. Pure functions so the scene, the HUD
// and the tests share one definition of "close enough".

export const INTERACTION_RANGE_M = 2.2;
// Speech carries a little further than an arm's reach, but not across the floor.
export const HEARING_RANGE_M = 4.5;
// The HDMI cable stays plugged into the hub; its loose end cannot leave the table area.
export const HDMI_CABLE_REACH_M = 2.4;

export interface FloorPoint { x: number; z: number }

export function floorDistance(a: FloorPoint, b: FloorPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function withinReach(player: FloorPoint, target: FloorPoint, range = INTERACTION_RANGE_M): boolean {
  return floorDistance(player, target) <= range;
}

function metres(distance: number): string {
  return distance < 10 ? distance.toFixed(1) : String(Math.round(distance));
}

export function walkCloserHint(label: string, distance: number, kind: 'use' | 'talk' = 'use'): string {
  return kind === 'talk'
    ? `${label} is ${metres(distance)} m away. Walk closer to talk.`
    : `${label} is ${metres(distance)} m away. Walk closer to use it.`;
}

export function formatGuideDistance(distance: number): string {
  if (!Number.isFinite(distance)) return '';
  if (distance <= INTERACTION_RANGE_M) return 'Within reach';
  return `${metres(distance)} m`;
}
