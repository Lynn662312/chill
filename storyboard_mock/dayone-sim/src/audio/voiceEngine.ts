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
  'dr-tan': { pitch: 0.86, rate: 0.98, preferFemale: false },
  'dr-farah': { pitch: 1.06, rate: 1.04, preferFemale: true },
  'nurse-aina': { pitch: 1.1, rate: 1.02, preferFemale: true },
  'nurse-ravi': { pitch: 0.92, rate: 1.0, preferFemale: false },
  'nurse-mei': { pitch: 1.08, rate: 1.04, preferFemale: true },
  'patient-lim': { pitch: 0.94, rate: 0.96, preferFemale: false },
};

function getVoiceProfile(characterId: string): VoiceProfile {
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
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioChunks: Blob[] = [];
  private activeListenMode: ListeningMode | null = null;
  private listenGeneration = 0;
  private stopActiveCapture: ((submit: boolean) => void) | null = null;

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
    characterId: CharacterId | string,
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

  public repeatSpeech(characterId?: CharacterId | string, text?: string, audioId?: string, isPhone?: boolean): void {
    if (this.replay) this.replay();
    else if (characterId && text) this.speakAsCharacter(characterId, text, { audioId, isPhone });
  }

  private speakInBrowser(characterId: CharacterId | string, cleanText: string, isPhone: boolean, start: () => void, finish: () => void) {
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
    return Boolean(
      w.SpeechRecognition ||
      w.webkitSpeechRecognition ||
      (typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined')
    );
  }

  private canUseRecorderFallback(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  private cleanupRecorderStream(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
    this.audioChunks = [];
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(reader.error || new Error('Failed to read audio recording.'));
      reader.readAsDataURL(blob);
    });
  }

  private startRecorderWithStream(
    stream: MediaStream,
    gen: number,
    handlers: ListenHandlers,
  ): void {
    if (gen !== this.listenGeneration || this.paused) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    const supportedMime =
      typeof MediaRecorder.isTypeSupported === 'function'
        ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
        : '';

    const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let submitOnStop = false;
    let cancelled = false;

    this.mediaStream = stream;
    this.mediaRecorder = recorder;
    this.audioChunks = chunks;
    this.activeListenMode = 'recorder';
    this.isRecognizing = true;
    handlers.onModeChange?.('recorder');

    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onerror = () => {
      if (cancelled || gen !== this.listenGeneration) return;
      this.isRecognizing = false;
      this.activeListenMode = null;
      this.stopActiveCapture = null;
      this.cleanupRecorderStream();
      handlers.onEnd?.();
      handlers.onError('device', 'Audio recording failed on this microphone. Check your mic or type instead.');
    };

    recorder.onstop = async () => {
      const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
      const blob = new Blob(chunks, { type: mimeType });
      this.isRecognizing = false;
      this.activeListenMode = null;
      this.stopActiveCapture = null;
      this.cleanupRecorderStream();

      if (cancelled || !submitOnStop || gen !== this.listenGeneration) {
        handlers.onTranscribingChange?.(false);
        handlers.onEnd?.();
        return;
      }

      if (blob.size < 400) {
        handlers.onEnd?.();
        handlers.onError('no-speech', 'No speech recorded — hold mic a little longer and speak clearly.');
        return;
      }

      handlers.onTranscribingChange?.(true);
      try {
        const audioBase64 = await this.blobToBase64(blob);
        if (gen !== this.listenGeneration || this.paused) return;
        const res = await fetch('/api/stt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType }),
        });
        const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
        if (gen !== this.listenGeneration || this.paused) return;
        if (!res.ok) {
          throw new Error(data.error || `Server transcription returned HTTP ${res.status}.`);
        }
        const text = (data.text || '').trim();
        handlers.onTranscribingChange?.(false);
        handlers.onEnd?.();
        if (!text) {
          handlers.onError('no-speech', 'No speech detected — try speaking closer to your microphone.');
        } else {
          handlers.onFinal(text);
        }
      } catch (err) {
        if (gen !== this.listenGeneration || this.paused) return;
        handlers.onTranscribingChange?.(false);
        handlers.onEnd?.();
        const msg = err instanceof Error ? err.message : 'Voice transcription failed. Try again or type instead.';
        handlers.onError('transcription', msg);
      }
    };

    this.stopActiveCapture = (submit: boolean) => {
      if (cancelled) return;
      submitOnStop = submit;
      if (!submit) cancelled = true;
      this.isRecognizing = false;
      this.activeListenMode = null;
      this.stopActiveCapture = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          this.cleanupRecorderStream();
        }
      } else {
        this.cleanupRecorderStream();
      }
    };

    recorder.start(250);
  }

  private async activateRecorderFallback(gen: number, handlers: ListenHandlers, preflightError?: string): Promise<void> {
    if (!this.canUseRecorderFallback()) {
      handlers.onEnd?.();
      handlers.onError(
        preflightError === 'not-allowed' || preflightError === 'permission-denied' ? 'permission' : 'unavailable',
        'Voice input is blocked or unavailable in this browser. Check your browser mic icon or type instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.startRecorderWithStream(stream, gen, handlers);
    } catch (err) {
      if (gen !== this.listenGeneration || this.paused) return;
      this.isRecognizing = false;
      this.activeListenMode = null;
      this.stopActiveCapture = null;
      const errName = err instanceof DOMException || err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
        handlers.onEnd?.();
        handlers.onError(
          'permission',
          'Browser blocked microphone access for this site. Click the site icon next to the address bar to Allow Microphone, or type instead.',
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        handlers.onEnd?.();
        handlers.onError('device', 'No microphone was detected on this device. Connect a mic or type instead.');
      } else {
        handlers.onEnd?.();
        handlers.onError('device', 'Microphone could not be opened (another app may be using it). Try again or type instead.');
      }
    }
  }

  public startListening(handlers: ListenHandlers): boolean {
    if (this.paused) return false;
    if (typeof window === 'undefined') return false;

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;

    this.stopListening(false);
    const gen = ++this.listenGeneration;

    if (!Ctor) {
      if (!this.canUseRecorderFallback()) {
        handlers.onError('unavailable', 'Voice input is not available in this browser.');
        return false;
      }
      this.isRecognizing = true;
      this.activeListenMode = 'recorder';
      void this.activateRecorderFallback(gen, handlers);
      return true;
    }

    try {
      let accumulatedFinal = '';
      let latestInterim = '';
      let manualStop = false;
      let switchedToFallback = false;
      let noSpeechRetries = 0;
      const MAX_NO_SPEECH_RETRIES = 4;

      const launchRecognition = (): SpeechRecognitionInstance => {
        const rec = new Ctor();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = Boolean(handlers.continuous);
        rec.maxAlternatives = 1;

        rec.onresult = (event: SpeechRecognitionResultEvent) => {
          if (gen !== this.listenGeneration || switchedToFallback || manualStop) return;
          noSpeechRetries = 0;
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
          latestInterim = interim.trim();
          handlers.onInterim?.(`${accumulatedFinal} ${latestInterim}`.trim());
          if (!handlers.continuous && accumulatedFinal) {
            const finalOut = accumulatedFinal;
            accumulatedFinal = '';
            latestInterim = '';
            manualStop = true;
            this.isRecognizing = false;
            this.recognition = null;
            this.activeListenMode = null;
            this.stopActiveCapture = null;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            handlers.onFinal(finalOut);
          }
        };

        rec.onerror = (event: { error?: string }) => {
          if (gen !== this.listenGeneration || switchedToFallback || manualStop) return;
          const code = (event.error || '').toLowerCase();

          if (code === 'no-speech') {
            if (noSpeechRetries < MAX_NO_SPEECH_RETRIES && !this.paused) {
              noSpeechRetries++;
              return;
            }
            manualStop = true;
            this.isRecognizing = false;
            this.recognition = null;
            this.activeListenMode = null;
            this.stopActiveCapture = null;
            handlers.onEnd?.();
            handlers.onError('no-speech', 'No speech detected — try speaking closer to your microphone.');
            return;
          }

          if (code === 'aborted') {
            manualStop = true;
            this.isRecognizing = false;
            this.recognition = null;
            this.activeListenMode = null;
            this.stopActiveCapture = null;
            handlers.onEnd?.();
            return;
          }

          // Some browsers/environments block cloud SpeechRecognition (service-not-allowed, network,
          // or even false not-allowed on HTTP/embedded contexts) even when getUserMedia works.
          // Always test getUserMedia + MediaRecorder fallback before reporting a mic permission error.
          if (
            this.canUseRecorderFallback() &&
            ['network', 'service-not-allowed', 'language-not-supported', 'not-allowed', 'permission-denied', 'audio-capture'].includes(code)
          ) {
            switchedToFallback = true;
            this.recognition = null;
            try {
              rec.stop();
            } catch {
              // ignore
            }
            void this.activateRecorderFallback(gen, handlers, code);
            return;
          }

          manualStop = true;
          this.isRecognizing = false;
          this.recognition = null;
          this.activeListenMode = null;
          this.stopActiveCapture = null;
          handlers.onEnd?.();
          if (code === 'not-allowed' || code === 'permission-denied') {
            handlers.onError('permission', 'Voice needs microphone access. Allow the mic in your browser settings, or type instead.');
          } else {
            handlers.onError('unknown', 'Microphone had trouble starting. Try again or type instead.');
          }
        };

        rec.onend = () => {
          if (gen !== this.listenGeneration || switchedToFallback) return;
          if (!manualStop && !this.paused && noSpeechRetries > 0 && noSpeechRetries <= MAX_NO_SPEECH_RETRIES) {
            try {
              const next = launchRecognition();
              this.recognition = next;
              next.start();
              return;
            } catch {
              // fall through to clean end
            }
          }
          if (!manualStop && !this.paused && handlers.continuous && accumulatedFinal.trim()) {
            const finalOut = accumulatedFinal.trim();
            accumulatedFinal = '';
            latestInterim = '';
            this.isRecognizing = false;
            this.recognition = null;
            this.activeListenMode = null;
            this.stopActiveCapture = null;
            handlers.onFinal(finalOut);
            handlers.onEnd?.();
            return;
          }
          this.isRecognizing = false;
          this.recognition = null;
          this.activeListenMode = null;
          this.stopActiveCapture = null;
          if (!manualStop) {
            handlers.onEnd?.();
          }
        };

        return rec;
      };

      const rec = launchRecognition();
      this.recognition = rec;
      this.activeListenMode = 'speech-recognition';
      this.isRecognizing = true;
      handlers.onModeChange?.('speech-recognition');

      this.stopActiveCapture = (submit: boolean) => {
        if (manualStop) return;
        manualStop = true;
        const buffered = `${accumulatedFinal} ${latestInterim}`.trim();
        accumulatedFinal = '';
        latestInterim = '';
        this.isRecognizing = false;
        this.activeListenMode = null;
        this.stopActiveCapture = null;
        if (this.recognition) {
          try {
            this.recognition.stop();
          } catch {
            // ignore
          }
          this.recognition = null;
        }
        if (submit && buffered) {
          handlers.onFinal(buffered);
        }
      };

      rec.start();
      return true;
    } catch {
      this.isRecognizing = false;
      this.recognition = null;
      this.activeListenMode = null;
      this.stopActiveCapture = null;
      if (this.canUseRecorderFallback()) {
        this.isRecognizing = true;
        void this.activateRecorderFallback(gen, handlers);
        return true;
      }
      handlers.onError('unavailable', 'Could not start microphone.');
      return false;
    }
  }

  public stopListening(submit = false): void {
    const capture = this.stopActiveCapture;
    if (capture) {
      if (!submit) this.listenGeneration++;
      capture(submit);
      return;
    }

    this.listenGeneration++;
    if (this.recognition && this.isRecognizing) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this.isRecognizing = false;
    this.recognition = null;
    this.activeListenMode = null;
    this.cleanupRecorderStream();
  }

  public getActiveListenMode(): ListeningMode | null {
    return this.activeListenMode;
  }

  public dispose(): void {
    this.stopListening(false);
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

export type ListeningMode = 'speech-recognition' | 'recorder';
export type ListeningErrorKind =
  | 'permission'
  | 'device'
  | 'network'
  | 'no-speech'
  | 'unavailable'
  | 'transcription'
  | 'unknown';

export interface ListenHandlers {
  continuous?: boolean;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (kind: ListeningErrorKind, reason: string) => void;
  onEnd?: () => void;
  onModeChange?: (mode: ListeningMode) => void;
  onTranscribingChange?: (busy: boolean) => void;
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
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export const voiceEngine = new VoiceAndAudioEngine();
