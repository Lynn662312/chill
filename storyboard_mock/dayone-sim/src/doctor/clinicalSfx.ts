let ctx: AudioContext | null = null;
let muted = false;

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.055) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(ctx.destination);
  o.start(now);
  o.stop(now + dur);
}

export const clinicalSfx = {
  unlock() {
    if (typeof window === 'undefined') return;
    if (!ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) ctx = new Ctx();
    }
    void ctx?.resume().catch(() => {});
  },
  setMuted(m: boolean) {
    muted = m;
  },
  isMuted() {
    return muted;
  },
  heartbeat(alarm: boolean) {
    tone(alarm ? 1046 : 860, 0.065, 'sine', 0.025);
  },
  click() {
    tone(1380, 0.038, 'triangle', 0.028);
  },
  dab() {
    tone(520, 0.032, 'sine', 0.018);
  },
  success() {
    tone(660, 0.11, 'sine', 0.05);
    setTimeout(() => tone(990, 0.16, 'sine', 0.05), 105);
  },
  error() {
    tone(155, 0.22, 'sawtooth', 0.035);
  },
};
