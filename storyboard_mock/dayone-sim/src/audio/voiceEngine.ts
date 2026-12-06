import type { CharacterId } from '../types/simulation';

interface VoiceProfile {
  pitch: number;
  rate: number;
  preferFemale: boolean;
}

const BASE_VOICE_PROFILES: Record<string, VoiceProfile> = {
  boss: { pitch: 0.82, rate: 0.96, preferFemale: false },
  manager: { pitch: 1.06, rate: 1.02, preferFemale: true },
  customer_handicraft: { pitch: 1.12, rate: 0.96, preferFemale: true },
  customer_cafe: { pitch: 0.96, rate: 1.16, preferFemale: false },
  customer_furniture: { pitch: 0.78, rate: 1.04, preferFemale: false },
  mock_sales: { pitch: 1.05, rate: 1.12, preferFemale: false },
  agency: { pitch: 1.08, rate: 1.04, preferFemale: true },
  lead_29: { pitch: 1.12, rate: 0.96, preferFemale: true },
  lead_37: { pitch: 0.96, rate: 1.16, preferFemale: false },
  lead_44: { pitch: 0.78, rate: 1.04, preferFemale: false },
};

function getVoiceProfile(characterId: CharacterId): VoiceProfile {
  if (BASE_VOICE_PROFILES[characterId]) {
    return BASE_VOICE_PROFILES[characterId];
  }
  const match = characterId.match(/^lead_(\d+)$/);
  const idx = match ? Number(match[1]) : 1;
  const preferFemale = idx % 2 === 0;
  const pitch = preferFemale ? 1.02 + (idx % 4) * 0.04 : 0.82 + (idx % 4) * 0.05;
  const rate = 0.96 + (idx % 5) * 0.04;
  return { pitch, rate, preferFemale };
}

class VoiceAndAudioEngine {
  private paused = false;
  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopSpeaking();
      this.stopListening();
      // Close the context so queued ring/DTMF sounds cannot replay on resume.
      void this.audioCtx?.close().catch(() => {});
      this.audioCtx = null;
      this.ambientSource = null;
    }
  }
  private speechVersion = 0;
  private clip: HTMLAudioElement | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | undefined;
  private replay: (() => void) | null = null;
  private interrupted?: () => void;
  private audioCtx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientEnabled = false;
  private recognition: SpeechRecognitionInstance | null = null;
  private isRecognizing = false;

  private ensureAudioContext(): AudioContext | null {
    if (this.paused) return null;
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public playDtmfTone(digit: string): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const dtmfMap: Record<string, [number, number]> = {
      '1': [697, 1209],
      '2': [697, 1336],
      '3': [697, 1477],
      '4': [770, 1209],
      '5': [770, 1336],
      '6': [770, 1477],
      '7': [852, 1209],
      '8': [852, 1336],
      '9': [852, 1477],
      '*': [941, 1209],
      '0': [941, 1336],
      '#': [941, 1477],
    };
    const pair = dtmfMap[digit] || [440, 480];
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    gain.connect(ctx.destination);

    pair.forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.15);
    });
  }

  public playPhoneRing(): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.setValueAtTime(2.5, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    gain.gain.setValueAtTime(0.09, now + 0.42);
    gain.gain.linearRampToValueAtTime(0.0001, now + 0.48);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.65);
    gain.gain.setValueAtTime(0.09, now + 1.05);
    gain.gain.linearRampToValueAtTime(0.0001, now + 1.12);

    filter.connect(gain);
    gain.connect(ctx.destination);

    [440, 480].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 1.15);
    });
  }

  public playPhoneConnectClick(isHangup = false): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isHangup ? 650 : 1450, now);
    filter.Q.setValueAtTime(4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isHangup ? 320 : 880, now);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPhoneLineHumPulse(): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 0.22;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1600, ctx.currentTime);
    bandpass.Q.setValueAtTime(3.2, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.21);

    src.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public toggleAmbientOffice(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (!enabled) {
      if (this.ambientSource) {
        try {
          this.ambientSource.stop();
        } catch {
          // ignore
        }
        this.ambientSource.disconnect();
        this.ambientSource = null;
      }
      return;
    }

    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    if (this.ambientSource) return;

    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = output[i];
      output[i] *= 0.8;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(280, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, ctx.currentTime);

    src.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.ambientSource = src;
    this.ambientGain = gain;
  }

  public isAmbientOn(): boolean {
    return this.ambientEnabled;
  }

  public stopSpeaking(): void {
    this.speechVersion++;
    this.interrupted?.();
    this.interrupted = undefined;
    this.replay = null;
    clearTimeout(this.speechTimer);
    if (this.clip) {
      this.clip.onplaying = this.clip.onended = this.clip.onerror = null;
      this.clip.pause();
      this.clip.removeAttribute('src');
      this.clip.load();
      this.clip = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public speakAsCharacter(
    characterId: CharacterId,
    text: string,
    options: {
      audioId?: string;
      isPhone?: boolean;
      onStart?: () => void;
      onEnd?: () => void;
      onInterrupt?: () => void;
    } = {}
  ): void {
    if (this.paused) return;
    this.stopSpeaking();
    const version = this.speechVersion;
    this.replay = () => this.speakAsCharacter(characterId, text, options);
    this.interrupted = options.onInterrupt;
    // Captions keep "client_requests.txt"; the voice says "client requests" instead of one run-together word.
    const cleanText = text.replace(/[*`#]/g, '').replace(/_+/g, ' ').trim();
    if (!cleanText) {
      options.onEnd?.();
      return;
    }

    if (options.isPhone) {
      this.playPhoneLineHumPulse();
    }

    let started = false;
    let ended = false;
    const start = () => {
      if (version !== this.speechVersion || started || ended) return;
      started = true;
      options.onStart?.();
    };
    const finish = () => {
      if (version !== this.speechVersion || ended) return;
      ended = true;
      this.interrupted = undefined;
      clearTimeout(this.speechTimer);
      options.onEnd?.();
    };
    const speakLocally = () => this.speakInBrowser(characterId, cleanText, Boolean(options.isPhone), start, finish);
    if (!options.audioId || typeof Audio === 'undefined') { speakLocally(); return; }
    try {
      const clip = new Audio();
      this.clip = clip;
      const unavailable = () => {
        if (version !== this.speechVersion || this.clip !== clip || ended) return;
        clearTimeout(this.speechTimer);
        this.clip = null;
        clip.onplaying = clip.onended = clip.onerror = null;
        clip.pause();
        clip.removeAttribute('src');
        clip.load();
        speakLocally();
      };
      clip.onplaying = () => {
        if (version !== this.speechVersion || this.clip !== clip) return;
        clearTimeout(this.speechTimer);
        start();
        this.speechTimer = setTimeout(unavailable, Math.max(25_000, cleanText.length * 150));
      };
      clip.onended = finish;
      clip.onerror = unavailable;
      clip.src = '/api/speech/' + encodeURIComponent(options.audioId);
      this.speechTimer = setTimeout(unavailable, 14_000);
      void clip.play().catch(unavailable);
    } catch {
      clearTimeout(this.speechTimer);
      speakLocally();
    }
  }

  public repeatSpeech(characterId?: CharacterId, text?: string, audioId?: string, isPhone?: boolean): void {
    if (this.replay) this.replay();
    else if (characterId && text) this.speakAsCharacter(characterId, text, { audioId, isPhone });
  }

  private speakInBrowser(characterId: CharacterId, cleanText: string, isPhone: boolean, start: () => void, finish: () => void) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      start();
      const approxMs = Math.min(5000, Math.max(1200, cleanText.length * 45));
      this.speechTimer = setTimeout(finish, approxMs);
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const profile = getVoiceProfile(characterId);

      utterance.pitch = isPhone ? Math.min(1.3, profile.pitch + 0.08) : profile.pitch;
      utterance.rate = profile.rate;
      utterance.volume = isPhone ? 0.88 : 1.0;

      const voices = window.speechSynthesis.getVoices();
      const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
      if (englishVoices.length > 0) {
        const femaleHints = /female|samantha|victoria|karen|zira|google us english|aria|jenny|moira|tessa/i;
        const maleHints = /male|daniel|alex|david|mark|google uk english male|guy|oliver|fred/i;
        const preferred = englishVoices.find((v) =>
          profile.preferFemale ? femaleHints.test(v.name) : maleHints.test(v.name)
        );
        utterance.voice = preferred || englishVoices[0];
      }

      utterance.onstart = start;
      utterance.onend = finish;
      utterance.onerror = finish;

      // Safety timer in case headless Chromium or muted browser never fires speechSynthesis onend
      const fallbackMs = Math.min(18000, Math.max(2500, cleanText.length * 68));
      this.speechTimer = setTimeout(finish, fallbackMs);
      window.speechSynthesis.speak(utterance);
    } catch {
      start();
      this.speechTimer = setTimeout(finish, 1500);
    }
  }

  public isSpeechRecognitionSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public startListening(handlers: {
    continuous?: boolean;
    onInterim?: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (reason: string) => void;
    onEnd?: () => void;
  }): boolean {
    if (this.paused) return false;
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      handlers.onError('Speech recognition is unavailable in this browser.');
      return false;
    }

    this.stopListening();

    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = Boolean(handlers.continuous);
      rec.maxAlternatives = 1;

      let accumulatedFinal = '';

      rec.onresult = (event: SpeechRecognitionResultEvent) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res[0]?.transcript || '';
          if (res.isFinal) {
            accumulatedFinal = `${accumulatedFinal} ${transcript}`.trim();
          } else {
            interim += transcript;
          }
        }
        handlers.onInterim?.(`${accumulatedFinal} ${interim}`.trim());
        if (!handlers.continuous && accumulatedFinal) {
          const finalOut = accumulatedFinal;
          accumulatedFinal = '';
          handlers.onFinal(finalOut);
        }
      };

      rec.onerror = (event: { error?: string }) => {
        this.isRecognizing = false;
        handlers.onError(event.error || 'Microphone access blocked.');
      };

      rec.onend = () => {
        this.isRecognizing = false;
        if (handlers.continuous && accumulatedFinal.trim()) {
          handlers.onFinal(accumulatedFinal.trim());
          accumulatedFinal = '';
        }
        handlers.onEnd?.();
      };

      this.recognition = rec;
      this.isRecognizing = true;
      rec.start();
      return true;
    } catch {
      this.isRecognizing = false;
      handlers.onError('Could not start microphone.');
      return false;
    }
  }

  public stopListening(): void {
    if (this.recognition && this.isRecognizing) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.isRecognizing = false;
    this.recognition = null;
  }

  public dispose(): void {
    this.stopListening();
    this.stopSpeaking();
    this.toggleAmbientOffice(false);
    if (this.ambientGain) {
      this.ambientGain.disconnect();
      this.ambientGain = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export const voiceEngine = new VoiceAndAudioEngine();
