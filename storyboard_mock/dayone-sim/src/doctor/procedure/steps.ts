import type { ToolId } from './tools';
import { ANESTHESIA_POINTS, SUTURE_POINTS } from '../patient/site';

/** Progress numbers the interaction systems report for the current step. Reset on every step. */
export interface Metrics {
  coverage: number; // 0..1, for drag steps (scrub / mark / incision)
  injections: number;
  removed: boolean;
  stitched: number;
  bandaged: boolean;
}

export const emptyMetrics = (): Metrics => ({
  coverage: 0,
  injections: 0,
  removed: false,
  stitched: 0,
  bandaged: false,
});

/** State changes applied to the game when a step completes. */
export interface StepEffects {
  anesthetized?: boolean;
  bleedRate?: number; // ml per second
}

export interface Step {
  id: 'scrub' | 'mark' | 'anesthesia' | 'incision' | 'remove' | 'suture' | 'bandage';
  title: string;
  titleZh: string;
  tool: ToolId;
  instruction: string;
  check: (m: Metrics) => boolean;
  /** 0..1 for the progress bar. */
  progress: (m: Metrics) => number;
  onComplete?: StepEffects;
}

/**
 * The procedure: excision of a benign skin cyst (表皮囊肿切除术).
 * To add a procedure, write another array like this one plus its interactions.
 */
export const STEPS: Step[] = [
  {
    id: 'scrub',
    title: 'Disinfect the site',
    titleZh: '消毒',
    tool: 'sponge',
    instruction: 'Drag the iodine sponge over the dashed area until it is fully covered.',
    check: (m) => m.coverage >= 0.85,
    progress: (m) => m.coverage / 0.85,
  },
  {
    id: 'mark',
    title: 'Mark the incision',
    titleZh: '标记切口',
    tool: 'marker',
    instruction: 'Trace the dotted guide line with the skin marker.',
    check: (m) => m.coverage >= 0.9,
    progress: (m) => m.coverage / 0.9,
  },
  {
    id: 'anesthesia',
    title: 'Local anesthesia',
    titleZh: '局部麻醉',
    tool: 'syringe',
    instruction: `Inject local anesthetic at the ${ANESTHESIA_POINTS.length} points around the incision.`,
    check: (m) => m.injections >= ANESTHESIA_POINTS.length,
    progress: (m) => m.injections / ANESTHESIA_POINTS.length,
    onComplete: { anesthetized: true },
  },
  {
    id: 'incision',
    title: 'Make the incision',
    titleZh: '切开',
    tool: 'scalpel',
    instruction: 'Cut slowly along your marked line. Straying off the line or cutting too fast causes bleeding.',
    check: (m) => m.coverage >= 0.92,
    progress: (m) => m.coverage / 0.92,
    onComplete: { bleedRate: 3 },
  },
  {
    id: 'remove',
    title: 'Remove the cyst',
    titleZh: '摘除囊肿',
    tool: 'forceps',
    instruction: 'Grab the cyst with the forceps to lift it out. The wound is bleeding, so be quick.',
    check: (m) => m.removed,
    progress: (m) => (m.removed ? 1 : 0),
  },
  {
    id: 'suture',
    title: 'Suture the wound',
    titleZh: '缝合',
    tool: 'needleHolder',
    instruction: 'Click the blue stitch targets in order, from left to right.',
    check: (m) => m.stitched >= SUTURE_POINTS.length,
    progress: (m) => m.stitched / SUTURE_POINTS.length,
    onComplete: { bleedRate: 0 },
  },
  {
    id: 'bandage',
    title: 'Dress the wound',
    titleZh: '包扎',
    tool: 'gauze',
    instruction: 'Place the gauze over the closed wound.',
    check: (m) => m.bandaged,
    progress: (m) => (m.bandaged ? 1 : 0),
  },
];

export const stepIndexOf = (id: Step['id']) => STEPS.findIndex((s) => s.id === id);
