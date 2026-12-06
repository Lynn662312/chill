import { create } from 'zustand';
import { STEPS, emptyMetrics, type Metrics } from './steps';
import type { ToolId } from './tools';
import { sfx } from '../fx/audio';

/** hospital = walking around the hospital (first page); surgery = the operation close-up. */
export type Phase = 'hospital' | 'surgery' | 'results';

export interface Vitals {
  hr: number;
  sys: number;
  dia: number;
  spo2: number;
  bloodLoss: number; // ml
}

export interface Mistake {
  at: number; // ms since start
  text: string;
  penalty: number;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'good' | 'bad' | 'info';
}

export const FATAL_BLOOD_LOSS = 800;
const BASE_VITALS: Vitals = { hr: 92, sys: 134, dia: 86, spo2: 98, bloodLoss: 0 };

let toastId = 0;
const mkToast = (text: string, kind: Toast['kind']): Toast => ({ id: ++toastId, text, kind });

/** Progress through the hospital before the operation. */
export interface HospitalProgress {
  checkedIn: boolean; // reported to the charge nurse
  scrubbed: boolean; // surgical hand wash done
  operations: number; // operations completed successfully
}

interface GameState {
  phase: Phase;
  paused: boolean;
  elapsedMs: number;
  setPaused: (paused: boolean) => void;
  reset: () => void;
  hospital: HospitalProgress;
  runId: number;
  stepIndex: number;
  tool: ToolId | null;
  metrics: Metrics;
  score: number;
  mistakes: Mistake[];
  startedAt: number;
  endedAt: number;
  outcome: 'success' | 'failed' | null;
  vitals: Vitals;
  bleedRate: number;
  anesthetized: boolean;
  toast: Toast | null;
  hints: boolean;
  muted: boolean;

  start: () => void;
  selectTool: (t: ToolId | null) => void;
  /** Interaction systems report progress here; completes the step when its check passes. */
  updateMetrics: (patch: Partial<Metrics>) => void;
  mistake: (text: string, penalty: number, bloodLoss?: number) => void;
  notify: (text: string) => void;
  tickVitals: (dt: number) => void;
  finish: (outcome: 'success' | 'failed') => void;
  toHospital: () => void;
  setHospital: (patch: Partial<HospitalProgress>) => void;
  toggleHints: () => void;
  toggleMuted: () => void;
}

export const useGame = create<GameState>((set, get) => ({
  phase: 'hospital',
  paused: false,
  elapsedMs: 0,
  setPaused: (paused) => { sfx.setMuted(paused || get().muted); set({ paused }); },
  reset: () => {
    sfx.setMuted(false);
    set({ phase: 'hospital', paused: false, elapsedMs: 0, hospital: { checkedIn: false, scrubbed: false, operations: 0 },
      stepIndex: 0, tool: null, metrics: emptyMetrics(), score: 100, mistakes: [], startedAt: 0, endedAt: 0,
      outcome: null, vitals: { ...BASE_VITALS }, bleedRate: 0, anesthetized: false, toast: null, hints: true, muted: false });
  },
  hospital: { checkedIn: false, scrubbed: false, operations: 0 },
  runId: 0,
  stepIndex: 0,
  tool: null,
  metrics: emptyMetrics(),
  score: 100,
  mistakes: [],
  startedAt: 0,
  endedAt: 0,
  outcome: null,
  vitals: { ...BASE_VITALS },
  bleedRate: 0,
  anesthetized: false,
  toast: null,
  hints: true,
  muted: false,

  start: () => {
    if (!get().hospital.checkedIn || !get().hospital.scrubbed || get().paused) return;
    sfx.unlock();
    set({
      phase: 'surgery',
      elapsedMs: 0,
      runId: get().runId + 1,
      stepIndex: 0,
      tool: null,
      metrics: emptyMetrics(),
      score: 100,
      mistakes: [],
      startedAt: performance.now(),
      endedAt: 0,
      outcome: null,
      vitals: { ...BASE_VITALS },
      bleedRate: 0,
      anesthetized: false,
      toast: mkToast('Pick the iodine sponge (key 1) to begin', 'info'),
    });
  },

  selectTool: (tool) => {
    if (get().phase !== 'surgery' || get().paused) return;
    if (tool) sfx.click();
    set({ tool });
  },

  updateMetrics: (patch) => {
    const s = get();
    if (s.phase !== 'surgery' || s.paused) return;
    const metrics = { ...s.metrics, ...patch };
    const step = STEPS[s.stepIndex];
    if (!step.check(metrics)) {
      set({ metrics });
      return;
    }
    sfx.success();
    const effects = step.onComplete ?? {};
    const next = s.stepIndex + 1;
    if (next >= STEPS.length) {
      set({ metrics, ...effects });
      get().finish('success');
      return;
    }
    set({
      ...effects,
      metrics: emptyMetrics(),
      stepIndex: next,
      toast: mkToast(`✓ ${step.title}: done`, 'good'),
    });
  },

  mistake: (text, penalty, bloodLoss = 0) => {
    const s = get();
    if (s.phase !== 'surgery' || s.paused) return;
    sfx.error();
    set({
      score: Math.max(0, s.score - penalty),
      mistakes: [...s.mistakes, { at: s.elapsedMs, text, penalty }],
      vitals: { ...s.vitals, bloodLoss: s.vitals.bloodLoss + bloodLoss },
      toast: mkToast(text, 'bad'),
    });
  },

  notify: (text) => set({ toast: mkToast(text, 'info') }),

  tickVitals: (dt) => {
    const s = get();
    if (s.phase !== 'surgery' || s.paused) return;
    const v = { ...s.vitals };
    v.bloodLoss += s.bleedRate * dt;
    const stress = s.anesthetized ? 0 : 18;
    const shock = Math.max(0, v.bloodLoss - 150);
    const target = {
      hr: 74 + stress + shock * 0.12,
      sys: 118 + stress * 0.9 - shock * 0.07,
      dia: 76 + stress * 0.5 - shock * 0.04,
      spo2: 98 - Math.max(0, v.bloodLoss - 400) * 0.02,
    };
    const k = 1 - Math.exp(-dt * 0.8);
    v.hr += (target.hr - v.hr) * k;
    v.sys += (target.sys - v.sys) * k;
    v.dia += (target.dia - v.dia) * k;
    v.spo2 += (target.spo2 - v.spo2) * k;
    set({ vitals: v, elapsedMs: s.elapsedMs + dt * 1000 });
    if (v.bloodLoss >= FATAL_BLOOD_LOSS) get().finish('failed');
  },

  finish: (outcome) => {
    if (get().phase !== 'surgery' || get().paused) return;
    if (outcome === 'failed') sfx.error();
    const h = get().hospital;
    set({
      phase: 'results',
      outcome,
      endedAt: get().startedAt + get().elapsedMs,
      tool: null,
      hospital: outcome === 'success' ? { ...h, operations: h.operations + 1 } : h,
    });
  },

  toHospital: () => set({ phase: 'hospital', tool: null }),

  setHospital: (patch) => set({ hospital: { ...get().hospital, ...patch } }),

  toggleHints: () => set({ hints: !get().hints }),

  toggleMuted: () => {
    const muted = !get().muted;
    sfx.setMuted(muted || get().paused);
    set({ muted });
  },
}));
