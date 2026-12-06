import { useEffect, useRef } from 'react';
import { clinicalSfx } from './clinicalSfx';
import { FATAL_BLOOD_LOSS, type SurgeryVitals } from './types';

interface VitalsMonitorCardProps {
  vitals: SurgeryVitals;
  active: boolean;
}

const W = 280;
const H = 68;
const SPEED = 108;

function ecgWave(p: number) {
  const g = (c: number, w: number, a: number) => a * Math.exp(-((p - c) ** 2) / (2 * w * w));
  return (
    g(0.16, 0.022, 0.12) +
    g(0.29, 0.007, -0.12) +
    g(0.31, 0.009, 1) +
    g(0.333, 0.009, -0.25) +
    g(0.55, 0.04, 0.28)
  );
}

export function VitalsMonitorCard({ vitals, active }: VitalsMonitorCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vitalsRef = useRef(vitals);
  vitalsRef.current = vitals;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#06100e';
    ctx.fillRect(0, 0, W, H);
    let x = 0;
    let beat = 0;
    let prevY = H / 2;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const v = vitalsRef.current;
      const prevBeat = beat;
      beat = (beat + (dt * v.hr) / 60) % 1;
      if (activeRef.current && prevBeat < 0.31 && (beat >= 0.31 || beat < prevBeat)) {
        clinicalSfx.heartbeat(v.hr > 120 || v.spo2 < 92);
      }
      const nx = x + SPEED * dt;
      const y = H * 0.62 - ecgWave(beat) * H * 0.48;
      ctx.fillStyle = '#06100e';
      ctx.fillRect(nx, 0, 14, H);
      ctx.strokeStyle = v.hr > 120 ? '#f87171' : '#34d399';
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
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hrAlarm = vitals.hr > 120;
  const spo2Alarm = vitals.spo2 < 92;
  const lossPct = Math.min(1, vitals.bloodLoss / FATAL_BLOOD_LOSS);

  return (
    <div className="w-[292px] rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/12 p-3 text-slate-100 shadow-2xl">
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 mb-1.5">
        <span>Patient Monitor · OT 1</span>
        <span className={hrAlarm || spo2Alarm ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}>
          {hrAlarm || spo2Alarm ? 'Alert' : 'Stable'}
        </span>
      </div>

      <canvas ref={canvasRef} width={W} height={H} className="w-full h-[64px] rounded-lg border border-white/10" />

      <div className="grid grid-cols-3 gap-2 mt-2">
        <div className={`rounded-lg bg-white/5 px-2 py-1.5 ${hrAlarm ? 'ring-1 ring-rose-500/70' : ''}`}>
          <span className="block text-[10px] text-slate-400 font-semibold">HR</span>
          <b className={`text-base font-mono ${hrAlarm ? 'text-rose-400' : 'text-emerald-400'}`}>
            {Math.round(vitals.hr)}
          </b>
        </div>
        <div className="rounded-lg bg-white/5 px-2 py-1.5">
          <span className="block text-[10px] text-slate-400 font-semibold">NIBP</span>
          <b className="text-sm font-mono text-amber-300">
            {Math.round(vitals.sys)}/{Math.round(vitals.dia)}
          </b>
        </div>
        <div className={`rounded-lg bg-white/5 px-2 py-1.5 ${spo2Alarm ? 'ring-1 ring-rose-500/70' : ''}`}>
          <span className="block text-[10px] text-slate-400 font-semibold">SpO₂</span>
          <b className={`text-base font-mono ${spo2Alarm ? 'text-rose-400' : 'text-sky-300'}`}>
            {Math.round(vitals.spo2)}%
          </b>
        </div>
      </div>

      <div className="mt-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1">
          <span>Blood Loss</span>
          <span className={lossPct > 0.45 ? 'text-rose-400 font-bold' : 'text-slate-200'}>
            {Math.round(vitals.bloodLoss)} / {FATAL_BLOOD_LOSS} ml
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${lossPct * 100}%`,
              backgroundColor: lossPct > 0.5 ? '#ef4444' : '#dc2626',
            }}
          />
        </div>
      </div>
    </div>
  );
}
