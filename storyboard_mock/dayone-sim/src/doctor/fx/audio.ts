let ctx: AudioContext | null = null;
let muted = false;

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.06) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + dur);
}

/** Tiny synthesized sound effects, so there are no audio files to manage yet. */
export const sfx = {
  /** Must be called from a user gesture (browser autoplay rules). */
  unlock() {
    if (typeof AudioContext === 'undefined') return;
    if (!ctx) ctx = new AudioContext();
    void ctx.resume().catch(() => {});
  },
  dispose() {
    const previous = ctx;
    ctx = null;
    void previous?.close().catch(() => {});
  },
  setMuted(m: boolean) {
    muted = m;
  },
  heartbeat(alarm: boolean) {
    tone(alarm ? 1046 : 880, 0.07, 'sine', 0.03);
  },
  click() {
    tone(1400, 0.04, 'triangle', 0.03);
  },
  success() {
    tone(660, 0.12);
    setTimeout(() => tone(990, 0.18), 110);
  },
  error() {
    tone(140, 0.25, 'square', 0.04);
  },
};
