import { useEffect, useState } from 'react';
import {
  Delete,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';

interface DeskPhoneHUDProps {
  paused?: boolean;
  dialedNumber: string;
  onDialInput: (digit: string) => void;
  onSetDialedNumber: (value: string) => void;
  onBackspace: () => void;
  onClearDigit: () => void;
  onPlaceCall: (number: string) => void;
  onHangUp: () => void;
  onClose: () => void;
  activeCallLabel: string | null;
  typedCalls?: boolean;
  isCallerSpeaking: boolean;
  lastDialedNumber: string;
}

const KEYPAD_KEYS: { digit: string; letters: string }[] = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

export function DeskPhoneHUD({
  paused = false,
  dialedNumber,
  onDialInput,
  onSetDialedNumber,
  onBackspace,
  onClearDigit,
  onPlaceCall,
  onHangUp,
  onClose,
  activeCallLabel,
  typedCalls = true,
  isCallerSpeaking,
  lastDialedNumber,
}: DeskPhoneHUDProps) {
  const [muted, setMuted] = useState(false);
  const [onHold, setOnHold] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);

  useEffect(() => {
    if (!activeCallLabel) {
      setCallSeconds(0);
      setMuted(false);
      setOnHold(false);
      return;
    }
    if (paused) return;
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCallLabel, paused]);

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const handleDialSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = dialedNumber.trim();
    if (!cleaned) return;
    onPlaceCall(cleaned);
  };

  return (
    <aside
      aria-label="Desk phone"
      className="fixed right-5 bottom-24 z-30 w-[332px] rounded-2xl bg-[#1a1d22] border-2 border-[#323741] shadow-2xl overflow-hidden text-stone-100 select-none"
    >
      {/* Realistic Hardware Top Bezel & Handset Cradle Status LED */}
      <div className="px-4 py-2.5 bg-[#121519] border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              activeCallLabel
                ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]'
            }`}
          />
          <div>
            <p className="text-[11px] font-bold tracking-wider uppercase text-stone-200">
              CAREERSIM IP-8840
            </p>
            <p className="text-[10px] text-stone-500 font-mono">EXT 4012 · LINE 1</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Put down desk phone"
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-stone-400 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Physical VoIP Backlit LCD Screen + Pure Manual Number Input */}
      <div className="p-3.5 space-y-3">
        <div className="rounded-xl bg-[#0b151e] border-2 border-[#253545] p-3 shadow-inner space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-sky-300/80">
            <span>{activeCallLabel ? (onHold ? 'ON HOLD' : 'IN CALL') : 'LINE 1 READY'}</span>
            <span>{activeCallLabel ? formatTimer(callSeconds) : 'SIP HD'}</span>
          </div>

          {activeCallLabel ? (
            <div className="space-y-1.5 py-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-white truncate">
                  {activeCallLabel}
                </p>
                {isCallerSpeaking && (
                  <div className="flex items-end gap-0.5 h-4 shrink-0" aria-label="Caller speaking">
                    <span className="w-0.5 h-2.5 bg-sky-400 voice-bar" />
                    <span className="w-0.5 h-4 bg-sky-400 voice-bar [animation-delay:0.15s]" />
                    <span className="w-0.5 h-2 bg-sky-400 voice-bar [animation-delay:0.3s]" />
                  </div>
                )}
              </div>
              <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{typedCalls ? 'Speak with mic or type in the talk bar.' : 'Voice only. Tap the mic to talk.'}</span>
              </p>
            </div>
          ) : (
            <form onSubmit={handleDialSubmit} className="space-y-1">
              <input
                type="text"
                inputMode="tel"
                aria-label="Enter phone number to dial"
                value={dialedNumber}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9\-*#+\s]/g, '').slice(0, 15);
                  onSetDialedNumber(val);
                }}
                placeholder="Enter number"
                className="w-full bg-transparent font-mono text-lg tracking-widest text-sky-100 placeholder:text-sky-300/35 focus:outline-none select-text"
              />
              <p className="text-[10px] text-sky-300/60">
                Call list is on your laptop. Apex Agency's number is in the handbook.
              </p>
            </form>
          )}
        </div>

        {/* Realistic VoIP Softkey Row */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={!lastDialedNumber || Boolean(activeCallLabel)}
            onClick={() => lastDialedNumber && onSetDialedNumber(lastDialedNumber)}
            className="py-1.5 rounded-lg bg-[#252932] hover:bg-[#2f3540] disabled:opacity-35 border border-white/5 text-[10px] text-stone-300 flex flex-col items-center gap-0.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Redial</span>
          </button>
          <button
            type="button"
            disabled={!activeCallLabel}
            aria-pressed={muted}
            onClick={() => setMuted((v) => !v)}
            className={`py-1.5 rounded-lg border text-[10px] flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 ${
              muted
                ? 'bg-red-600/30 border-red-400/50 text-red-200'
                : 'bg-[#252932] hover:bg-[#2f3540] border-white/5 text-stone-300'
            }`}
          >
            {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>Mute</span>
          </button>
          <button
            type="button"
            disabled={!activeCallLabel}
            aria-pressed={onHold}
            onClick={() => setOnHold((v) => !v)}
            className={`py-1.5 rounded-lg border text-[10px] flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-35 ${
              onHold
                ? 'bg-amber-600/30 border-amber-400/50 text-amber-200'
                : 'bg-[#252932] hover:bg-[#2f3540] border-white/5 text-stone-300'
            }`}
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Hold</span>
          </button>
          <button
            type="button"
            aria-pressed={speakerOn}
            onClick={() => setSpeakerOn((v) => !v)}
            className={`py-1.5 rounded-lg border text-[10px] flex flex-col items-center gap-0.5 cursor-pointer ${
              speakerOn
                ? 'bg-sky-600/25 border-sky-400/40 text-sky-200'
                : 'bg-[#252932] hover:bg-[#2f3540] border-white/5 text-stone-300'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Speaker</span>
          </button>
        </div>

        {/* Physical Tactile 3x4 DTMF Keypad */}
        <div className="grid grid-cols-3 gap-1.5">
          {KEYPAD_KEYS.map((key) => (
            <button
              key={key.digit}
              type="button"
              onClick={() => onDialInput(key.digit)}
              className="h-11 rounded-lg bg-[#262b34] hover:bg-[#323845] active:translate-y-[1px] border border-white/10 shadow-sm flex flex-col items-center justify-center leading-none cursor-pointer"
            >
              <span className="font-mono text-base font-bold text-stone-100">{key.digit}</span>
              {key.letters && (
                <span className="text-[9px] tracking-widest text-stone-400 mt-0.5">
                  {key.letters}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Bottom Physical Action Row */}
        {activeCallLabel ? (
          <button
            type="button"
            onClick={onHangUp}
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-lg cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End call</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBackspace}
              aria-label="Delete last digit"
              className="px-3 py-2.5 rounded-xl bg-[#252932] hover:bg-[#313744] border border-white/10 text-stone-300 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClearDigit}
              className="px-3 py-2.5 rounded-xl bg-[#252932] hover:bg-[#313744] border border-white/10 text-xs font-medium text-stone-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={!dialedNumber.trim()}
              onClick={() => handleDialSubmit()}
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>Call</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
