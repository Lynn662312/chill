import { useEffect, useRef } from 'react';
import { FATAL_BLOOD_LOSS, useGame } from '../procedure/store';
import { sfx } from '../fx/audio';

const W = 300;
const H = 76;
const SPEED = 110; // px per second

/** Synthetic ECG: sum of gaussians for the P, Q, R, S, T waves. `p` is the position in the beat, 0..1. */
function ecg(p: number) {
  const g = (c: number, w: number, a: number) => a * Math.exp(-((p - c) ** 2) / (2 * w * w));
  return g(0.16, 0.022, 0.12) + g(0.29, 0.007, -0.12) + g(0.31, 0.009, 1) + g(0.333, 0.009, -0.25) + g(0.55, 0.04, 0.28);
}

export function Monitor() {
  const vitals = useGame((s) => s.vitals);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    ctx.fillStyle = '#050b0a';
    ctx.fillRect(0, 0, W, H);
    let x = 0;
    let beat = 0;
    let prevY = H / 2;
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const { vitals: v, phase } = useGame.getState();
      if (useGame.getState().paused) { raf = requestAnimationFrame(frame); return; }
      const prevBeat = beat;
      beat = (beat + (dt * v.hr) / 60) % 1;
      if (phase === 'surgery' && prevBeat < 0.31 && (beat >= 0.31 || beat < prevBeat)) {
        sfx.heartbeat(v.hr > 120 || v.spo2 < 92);
      }
      const nx = x + SPEED * dt;
      const y = H * 0.62 - ecg(beat) * H * 0.5;
      ctx.fillStyle = '#050b0a';
      ctx.fillRect(nx, 0, 14, H);
      ctx.strokeStyle = '#38f28c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, prevY);
      ctx.lineTo(nx, y);
      ctx.stroke();
      prevY = y;
      x = nx;
      if (x > W) {
        x = 0;
        ctx.fillRect(0, 0, 14, H);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hrAlarm = vitals.hr > 120;
  const spo2Alarm = vitals.spo2 < 92;
  const lossPct = Math.min(1, vitals.bloodLoss / FATAL_BLOOD_LOSS);

  return (
    <div className="panel monitor" aria-label="Patient vitals">
      <canvas aria-label="Simulated ECG" ref={canvas} width={W} height={H} />
      <div className="vitals">
        <div className={`vital hr ${hrAlarm ? 'alarm' : ''}`}>
          <span>HR</span>
          <b>{Math.round(vitals.hr)}</b>
        </div>
        <div className="vital bp">
          <span>NIBP</span>
          <b>
            {Math.round(vitals.sys)}/{Math.round(vitals.dia)}
          </b>
        </div>
        <div className={`vital spo2 ${spo2Alarm ? 'alarm' : ''}`}>
          <span>SpO₂</span>
          <b>{Math.round(vitals.spo2)}%</b>
        </div>
      </div>
      <div className="blood">
        <span>Blood loss 失血 {Math.round(vitals.bloodLoss)} ml</span>
        <div className="bar">
          <i style={{ width: `${lossPct * 100}%`, background: lossPct > 0.6 ? '#ff4d4d' : '#c0392b' }} />
        </div>
      </div>
    </div>
  );
}
