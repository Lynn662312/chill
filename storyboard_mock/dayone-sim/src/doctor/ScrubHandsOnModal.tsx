import { useCallback, useRef, useState } from 'react';
import { Check, Droplets, ShieldCheck, Sparkles, X } from 'lucide-react';
import { clinicalSfx } from './clinicalSfx';

interface ScrubHandsOnModalProps {
  onComplete: () => void;
  onClose: () => void;
}

type ZoneId = 'fingertips' | 'palms' | 'wrists' | 'forearms';

const ZONES: Array<{ id: ZoneId; label: string; yMin: number; yMax: number; hint: string }> = [
  { id: 'fingertips', label: 'Nails & Fingertips', yMin: 0, yMax: 78, hint: 'Scrub nail beds & fingertips thoroughly' },
  { id: 'palms', label: 'Palms & Web Spaces', yMin: 78, yMax: 165, hint: 'Rub palms, dorsum, and between fingers' },
  { id: 'wrists', label: 'Wrists', yMin: 165, yMax: 222, hint: 'Circular strokes around both wrists' },
  { id: 'forearms', label: 'Forearms to Elbows', yMin: 222, yMax: 320, hint: 'Work downward toward elbows without returning' },
];

interface Bubble {
  id: number;
  x: number;
  y: number;
  r: number;
}

export function ScrubHandsOnModal({ onComplete, onClose }: ScrubHandsOnModalProps) {
  const [waterOn, setWaterOn] = useState(false);
  const [soapApplied, setSoapApplied] = useState(false);
  const [progress, setProgress] = useState<Record<ZoneId, number>>({
    fingertips: 0,
    palms: 0,
    wrists: 0,
    forearms: 0,
  });
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [rinsed, setRinsed] = useState(false);
  const scrubbingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const bubbleIdRef = useRef(0);

  const allScrubbed = ZONES.every((z) => progress[z.id] >= 100);
  const totalPct = Math.round(
    ZONES.reduce((sum, z) => sum + Math.min(100, progress[z.id]), 0) / ZONES.length
  );

  const handleScrubAt = useCallback(
    (clientX: number, clientY: number, el: HTMLDivElement) => {
      if (!waterOn || !soapApplied || rinsed) return;
      const rect = el.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * 320;
      const y = ((clientY - rect.top) / rect.height) * 320;
      const last = lastPtRef.current;
      const moved = last ? Math.hypot(x - last.x, y - last.y) : 14;
      if (moved < 5) return;
      lastPtRef.current = { x, y };

      const zone = ZONES.find((z) => y >= z.yMin && y <= z.yMax);
      if (zone) {
        setProgress((prev) => {
          const nextVal = Math.min(100, prev[zone.id] + Math.min(22, moved * 0.9));
          if (nextVal >= 100 && prev[zone.id] < 100) clinicalSfx.success();
          else if (Math.random() < 0.35) clinicalSfx.dab();
          return { ...prev, [zone.id]: nextVal };
        });
      }

      setBubbles((prev) => [
        ...prev.slice(-34),
        {
          id: ++bubbleIdRef.current,
          x: Math.max(24, Math.min(296, x + (Math.random() - 0.5) * 18)),
          y: Math.max(18, Math.min(304, y + (Math.random() - 0.5) * 16)),
          r: 6 + Math.random() * 10,
        },
      ]);
    },
    [waterOn, soapApplied, rinsed]
  );

  const finishRinse = () => {
    clinicalSfx.success();
    setRinsed(true);
    setBubbles([]);
    setTimeout(onComplete, 550);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900/95 border border-white/15 shadow-2xl text-slate-100 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-300">
              Scrub Room · Surgical Asepsis
            </p>
            <h2 className="text-lg font-bold tracking-tight text-white">
              Hands-On Surgical Hand Scrub
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label="Close scrub station"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
          {/* Interactive scrubbing pad */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => {
                  clinicalSfx.click();
                  setWaterOn(true);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  waterOn
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                }`}
              >
                <Droplets className="w-4 h-4" />
                {waterOn ? '1. Water Running' : '1. Sensor Faucet'}
              </button>
              <button
                type="button"
                disabled={!waterOn}
                onClick={() => {
                  clinicalSfx.click();
                  setSoapApplied(true);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  soapApplied
                    ? 'bg-teal-500/20 border-teal-400/50 text-teal-200 cursor-pointer'
                    : waterOn
                      ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200 cursor-pointer'
                      : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                {soapApplied ? '2. Antiseptic Ready' : '2. Chlorhexidine 4%'}
              </button>
            </div>

            <div
              data-testid="scrub-pad"
              onPointerDown={(e) => {
                scrubbingRef.current = true;
                lastPtRef.current = null;
                try {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                } catch {
                  // synthetic pointer events have no active hardware pointer id
                }
                handleScrubAt(e.clientX, e.clientY, e.currentTarget);
              }}
              onPointerMove={(e) => {
                if (scrubbingRef.current) handleScrubAt(e.clientX, e.clientY, e.currentTarget);
              }}
              onPointerUp={() => {
                scrubbingRef.current = false;
                lastPtRef.current = null;
              }}
              onPointerCancel={() => {
                scrubbingRef.current = false;
                lastPtRef.current = null;
              }}
              className={`relative w-full aspect-square max-w-[300px] rounded-2xl border overflow-hidden select-none touch-none ${
                waterOn && soapApplied
                  ? 'bg-gradient-to-b from-slate-800/90 to-slate-900 border-teal-400/40 cursor-crosshair'
                  : 'bg-slate-950/70 border-white/10 cursor-not-allowed'
              }`}
            >
              {/* Stylized hands & forearms SVG silhouette with 4 scrub zones */}
              <svg viewBox="0 0 320 320" className="w-full h-full">
                {/* Water shimmer when faucet is running */}
                {waterOn && (
                  <g opacity="0.22">
                    <line x1="92" y1="0" x2="92" y2="320" stroke="#7dd3fc" strokeWidth="2" strokeDasharray="10 14" />
                    <line x1="160" y1="0" x2="160" y2="320" stroke="#7dd3fc" strokeWidth="2" strokeDasharray="12 12" />
                    <line x1="228" y1="0" x2="228" y2="320" stroke="#7dd3fc" strokeWidth="2" strokeDasharray="8 16" />
                  </g>
                )}

                {/* Zone dividers */}
                {ZONES.map((z) => (
                  <g key={z.id}>
                    <rect
                      x="0"
                      y={z.yMin}
                      width="320"
                      height={z.yMax - z.yMin}
                      fill={progress[z.id] >= 100 ? 'rgba(16, 185, 129, 0.14)' : 'transparent'}
                    />
                    <line x1="8" y1={z.yMax} x2="312" y2={z.yMax} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
                  </g>
                ))}

                {/* Left & Right Hand + Forearm silhouettes */}
                {[95, 225].map((cx, sideIdx) => {
                  const dir = sideIdx === 0 ? -1 : 1;
                  return (
                    <g key={cx} fill="#e8ba98" stroke="#c78e6d" strokeWidth="2">
                      {/* Forearm */}
                      <path d={`M ${cx - 26} 318 L ${cx - 21} 175 L ${cx + 21} 175 L ${cx + 26} 318 Z`} />
                      {/* Palm */}
                      <rect x={cx - 28} y={84} width="56" height="94" rx="22" />
                      {/* Four fingers */}
                      <rect x={cx - 26} y={24} width="11" height="68" rx="5.5" />
                      <rect x={cx - 12} y={14} width="11" height="76" rx="5.5" />
                      <rect x={cx + 2} y={18} width="11" height="72" rx="5.5" />
                      <rect x={cx + 15} y={32} width="10" height="60" rx="5" />
                      {/* Thumb */}
                      <rect
                        x={cx + dir * 24 - 6}
                        y={92}
                        width="12"
                        height="44"
                        rx="6"
                        transform={`rotate(${dir * 26} ${cx + dir * 24} 114)`}
                      />
                    </g>
                  );
                })}

                {/* Antiseptic foam lather bubbles */}
                {bubbles.map((b) => (
                  <circle
                    key={b.id}
                    cx={b.x}
                    cy={b.y}
                    r={b.r}
                    fill="rgba(224, 249, 245, 0.72)"
                    stroke="rgba(255,255,255,0.85)"
                    strokeWidth="1.2"
                  />
                ))}
              </svg>

              {(!waterOn || !soapApplied) && (
                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center p-5 text-center">
                  <p className="text-xs font-medium text-slate-200 leading-relaxed">
                    {!waterOn
                      ? 'Click Sensor Faucet above to start warm water.'
                      : 'Click Chlorhexidine 4% to apply surgical antiseptic, then drag over all 4 zones.'}
                  </p>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400 text-center">
              Hold &amp; drag across fingertips, palms, wrists, and forearms to build full antiseptic lather.
            </p>
          </div>

          {/* Checklist & Rinse button */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-300">Aseptic Scrub Coverage</span>
                <span className="text-teal-300">{totalPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${totalPct}%` }}
                />
              </div>

              <div className="space-y-2 pt-2">
                {ZONES.map((z) => {
                  const pct = Math.round(progress[z.id]);
                  const done = pct >= 100;
                  return (
                    <div
                      key={z.id}
                      className={`p-3 rounded-xl border transition ${
                        done
                          ? 'bg-emerald-500/12 border-emerald-400/35'
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="flex items-center gap-1.5 text-white">
                          {done ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <span className="w-3.5 h-3.5 rounded-full border border-slate-400 inline-block" />
                          )}
                          {z.label}
                        </span>
                        <span className={done ? 'text-emerald-300' : 'text-slate-400'}>{pct}%</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{z.hint}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={!allScrubbed || rinsed}
              onClick={finishRinse}
              className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm transition ${
                allScrubbed && !rinsed
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg cursor-pointer'
                  : 'bg-white/10 text-slate-400 cursor-not-allowed'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              {rinsed
                ? 'Sterile Cap, Mask & Gown Donned'
                : allScrubbed
                  ? 'Rinse (Hands Up) & Don Sterile Gown'
                  : 'Scrub All 4 Zones to 100%'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
