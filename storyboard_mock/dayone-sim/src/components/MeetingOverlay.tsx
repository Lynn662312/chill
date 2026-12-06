import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  FileText,
  Laptop,
  Mic,
  MicOff,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import type { LaptopState, SlideItem } from '../types/simulation';

interface MeetingOverlayProps {
  slides: SlideItem[];
  activeSlideIndex: number;
  laptopState: LaptopState;
  onPlugHdmi: () => void;
  onUnplugLaptop: () => void;
  onChangeSlide: (index: number) => void;
  pitchStarted: boolean;
  onStartPitch: () => void;
  isListening: boolean;
  isTranscribing?: boolean;
  onToggleMic: () => void;
  liveTranscriptPreview: string;
  collectedWordsCount: number;
  isProcessing: boolean;
  onSendTypedPitch: (text: string) => void;
  notesOpen: boolean;
  onToggleNotes: () => void;
  canGenerateResults: boolean;
  onGenerateResults: () => void;
  onReturnToDesk: () => void;
}

export function MeetingOverlay({
  slides,
  activeSlideIndex,
  laptopState,
  onPlugHdmi,
  onUnplugLaptop,
  onChangeSlide,
  pitchStarted,
  onStartPitch,
  isListening,
  isTranscribing = false,
  onToggleMic,
  liveTranscriptPreview,
  collectedWordsCount,
  isProcessing,
  onSendTypedPitch,
  notesOpen,
  onToggleNotes,
  canGenerateResults,
  onGenerateResults,
  onReturnToDesk,
}: MeetingOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [typedPitch, setTypedPitch] = useState('');

  const laptopConnected = laptopState === 'meeting_table';
  const laptopCarried = laptopState === 'carrying';

  const enableCamera = async () => {
    setCameraError(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOn(true);
    } catch {
      setCameraError(true);
      setCameraOn(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleStartPresentation = () => {
    onStartPitch();
    enableCamera();
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedPitch.trim() || isProcessing) return;
    onSendTypedPitch(typedPitch.trim());
    setTypedPitch('');
  };

  return (
    <>
      {/* Presenter Live Camera PiP */}
      <div className="fixed left-5 bottom-24 z-30 w-44 rounded-xl overflow-hidden bg-stone-900 border border-stone-700 shadow-xl">
        <div className="relative h-28 bg-stone-950 flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover scale-x-[-1] ${cameraOn ? 'block' : 'hidden'}`}
          />
          {!cameraOn && (
            <div className="text-center px-2">
              <User className="w-7 h-7 text-stone-500 mx-auto" />
              <p className="text-[10px] text-stone-400 mt-1">
                {cameraError ? 'Camera off' : 'Presenter Cam'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={cameraOn ? stopCamera : enableCamera}
            aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'}
            className="absolute top-2 right-2 w-7 h-7 rounded-md bg-stone-900/85 hover:bg-stone-800 text-stone-200 flex items-center justify-center cursor-pointer"
          >
            {cameraOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] text-stone-300 bg-stone-900">
          <span>You</span>
          <span className="font-mono text-stone-400">{collectedWordsCount}w</span>
        </div>
      </div>

      {/* Unified Meeting Control Dock */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-[94vw] bg-stone-900/95 text-stone-100 rounded-xl border border-stone-700 shadow-2xl px-4 py-3 flex flex-col gap-2.5">
        {!laptopConnected && (
          <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                {laptopCarried
                  ? 'You are holding your laptop! Click the HDMI cable on the table (or button) to plug it in.'
                  : 'No laptop connected! Go back to your desk, pick up your laptop, then bring it here to plug into the HDMI cable.'}
              </span>
            </div>
            {laptopCarried && (
              <button
                type="button"
                onClick={onPlugHdmi}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer shadow"
              >
                Plug into HDMI Cable
              </button>
            )}
          </div>
        )}

        {(liveTranscriptPreview || isListening || isTranscribing) && (
          <p className="text-xs text-amber-200/90 max-w-xl truncate">
            {liveTranscriptPreview ||
              (isTranscribing
                ? 'Transcribing your voice...'
                : 'Listening... speak now, click Finish Speaking when done.')}
          </p>
        )}

        <div className="flex items-center gap-2.5 flex-wrap">
          {laptopConnected && (
            <div className="flex items-center gap-1 bg-stone-800 rounded-lg p-1">
              <button
                type="button"
                aria-label="Previous slide"
                disabled={activeSlideIndex <= 0}
                onClick={() => onChangeSlide(Math.max(0, activeSlideIndex - 1))}
                className="p-1.5 rounded hover:bg-stone-700 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono text-xs text-stone-200 whitespace-nowrap">
                {activeSlideIndex + 1} / {Math.max(1, slides.length)}
              </span>
              <button
                type="button"
                aria-label="Next slide"
                disabled={activeSlideIndex >= slides.length - 1}
                onClick={() => onChangeSlide(Math.min(slides.length - 1, activeSlideIndex + 1))}
                className="p-1.5 rounded hover:bg-stone-700 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {!pitchStarted ? (
            <button
              type="button"
              onClick={handleStartPresentation}
              disabled={!laptopConnected}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Start Pitch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMic}
              disabled={(isProcessing || isTranscribing || !laptopConnected) && !isListening}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-45 ${
                isListening
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'bg-amber-600 hover:bg-amber-500 text-white'
              }`}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>
                {isListening ? 'Finish Speaking' : isTranscribing ? 'Transcribing...' : 'Speak Pitch'}
              </span>
            </button>
          )}

          {laptopConnected && (
            <>
              <button
                type="button"
                onClick={() => setShowTypeBox((v) => !v)}
                className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs text-stone-200 whitespace-nowrap cursor-pointer"
              >
                Type Pitch
              </button>
              <button
                type="button"
                onClick={onUnplugLaptop}
                className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs text-amber-300 whitespace-nowrap cursor-pointer"
              >
                Unplug HDMI
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleNotes}
            aria-label="Toggle notes"
            aria-pressed={notesOpen}
            title="Notes (synced with Laptop notes.txt)"
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              notesOpen
                ? 'bg-amber-400 text-stone-950'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={onGenerateResults}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              canGenerateResults
                ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                : 'bg-stone-800 hover:bg-stone-700 text-stone-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Results</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onReturnToDesk();
            }}
            className="px-3 py-2 rounded-lg text-xs text-stone-400 hover:text-white whitespace-nowrap cursor-pointer"
          >
            Back to Desk
          </button>
        </div>

        {showTypeBox && laptopConnected && (
          <form onSubmit={handleSubmitTyped} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              aria-label="Type your presentation pitch"
              value={typedPitch}
              onChange={(e) => setTypedPitch(e.target.value)}
              placeholder="Pitch your findings or answer Boss Richard & Manager Elena..."
              className="flex-1 min-w-[260px] rounded-lg bg-stone-950 border border-stone-700 px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={isProcessing}
              aria-label="Send pitch"
              className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Pitch</span>
            </button>
          </form>
        )}
      </div>
    </>
  );
}
