import type { CharacterId } from '../types/simulation';

interface VoiceProfile {
  pitch: number;
  rate: number;
  preferFemale: boolean;
}

export type MouthShape = 'aa' | 'ih' | 'ou';
export type VoiceSource = 'elevenlabs' | 'browser' | 'captions';
export interface MouthPose { shape: MouthShape; weight: number }
export type ListeningMode = 'speech_recognition' | 'recorder';
export type ListeningErrorKind =
  | 'permission'
  | 'device'
  | 'network'
  | 'unavailable'
  | 'transcription';

export interface ListenHandlers {
  continuous?: boolean;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (reason: string, kind: ListeningErrorKind) => void;
  onNotice?: (message: string) => void;
  onModeChange?: (mode: ListeningMode | 'transcribing') => void;
  onEnd?: () => void;
}

interface SpeakingLine {
  characterId: CharacterId;
  text: string;
  rate: number;
  charIndex: number;
  anchorMs: number;
  readLevel?: () => number;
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
  private audioCtx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientEnabled = false;
  private recognition: SpeechRecognitionInstance | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private isRecognizing = false;
  private activeSessionId = 0;
  private stopActiveSessionFn: (() => void) | null = null;
  private speakingLine: SpeakingLine | null = null;
  private finishSpeech: ((completed: boolean) => void) | null = null;

  private ensureAudioContext(): AudioContext | null {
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

  public preparePlayback(): void {
    this.ensureAudioContext();
  }

  public isDialogueBusy(): boolean {
    return Boolean(this.isRecognizing || this.recognition || this.mediaRecorder || this.finishSpeech);
  }

  public stopSpeaking(): void {
    this.finishSpeech?.(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public mouthFor(characterId: CharacterId, now = performance.now()): MouthPose | null {
    const line = this.speakingLine;
    if (line?.characterId !== characterId) return null;
    const position = line.charIndex + Math.max(0, now - line.anchorMs) * line.rate * 0.014;
    const letter = line.text[position | 0]?.toLowerCase();
    const level = line.readLevel?.();
    if (!letter || /[ bmp.,!?;:'"-]/.test(letter) || (level !== undefined && level < 0.045)) return null;
    const pulse = level ?? (0.72 + 0.28 * Math.sin(Math.PI * (position % 1)));
    if (/[ouwq]/.test(letter)) return { shape: 'ou', weight: pulse };
    if (/[eiy]/.test(letter)) return { shape: 'ih', weight: pulse };
    return { shape: 'aa', weight: pulse * (/[ah]/.test(letter) ? 1.15 : 0.62) };
  }

  public speakAsCharacter(
    characterId: CharacterId,
    text: string,
    options: {
      isPhone?: boolean;
      audioId?: string;
      onStart?: (source: VoiceSource) => void;
      onEnd?: (completed: boolean) => void;
    } = {}
  ): void {
    this.stopSpeaking();
    const cleanText = text.replace(/[*_`#]/g, '').trim();
    if (!cleanText) {
      options.onEnd?.(true);
      return;
    }

    if (options.isPhone) {
      this.playPhoneLineHumPulse();
    }

    const profile = getVoiceProfile(characterId);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = new AbortController();
    let releaseAudio: (() => void) | undefined;
    let started = false;
    const line: SpeakingLine = { characterId, text: cleanText, rate: profile.rate, charIndex: 0, anchorMs: 0 };
    const finish = (completed: boolean) => {
      if (this.finishSpeech !== finish) return;
      clearTimeout(timer);
      this.finishSpeech = null;
      this.speakingLine = null;
      cancel.abort();
      releaseAudio?.();
      options.onEnd?.(completed);
    };
    this.finishSpeech = finish;
    const begin = (source: VoiceSource) => {
      if (this.finishSpeech !== finish || started) return;
      started = true;
      line.anchorMs = performance.now();
      this.speakingLine = line;
      options.onStart?.(source);
    };
    const captionPlayback = () => {
      if (this.finishSpeech !== finish) return;
      clearTimeout(timer);
      begin('captions');
      timer = setTimeout(() => finish(true), Math.max(900, cleanText.length * 72 / profile.rate));
    };

    const playBrowserSpeech = () => {
      if (cancel.signal.aborted) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        captionPlayback();
        return;
      }
      try {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.pitch = options.isPhone ? Math.min(1.3, profile.pitch + 0.08) : profile.pitch;
        utterance.rate = profile.rate;
        utterance.volume = options.isPhone ? 0.88 : 1.0;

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

        utterance.onstart = () => {
          if (this.finishSpeech !== finish) return;
          clearTimeout(timer);
          begin('browser');
          timer = setTimeout(() => finish(true), Math.max(4500, cleanText.length * 150 / profile.rate));
        };
        utterance.onboundary = (event) => {
          if (this.speakingLine !== line) return;
          line.charIndex = event.charIndex;
          line.anchorMs = performance.now();
        };
        utterance.onend = () => finish(true);
        utterance.onerror = (event) => {
          if (event.error === 'canceled' || event.error === 'interrupted') finish(false);
          else if (started) finish(true);
          else captionPlayback();
        };
        timer = setTimeout(() => {
          // A browser without a working voice can still show the timed line.
          utterance.onstart = utterance.onboundary = utterance.onend = utterance.onerror = null;
          window.speechSynthesis.cancel();
          captionPlayback();
        }, 2200);
        window.speechSynthesis.speak(utterance);
      } catch {
        captionPlayback();
      }
    };

    if (!options.audioId) {
      playBrowserSpeech();
      return;
    }
    const ctx = this.ensureAudioContext();
    const playEncodedAudio = async (encoded: ArrayBuffer) => {
      const url = URL.createObjectURL(new Blob([encoded], { type: 'audio/mpeg' }));
      const audio = new Audio(url);
      audio.onended = () => finish(true);
      releaseAudio = () => {
        audio.onended = audio.onerror = null;
        audio.pause();
        audio.removeAttribute('src');
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        releaseAudio?.();
        releaseAudio = undefined;
        if (started) finish(true);
        else playBrowserSpeech();
      };
      try {
        await audio.play();
        if (Number.isFinite(audio.duration) && audio.duration > 0) line.rate = cleanText.length / (audio.duration * 14);
        begin('elevenlabs');
      } catch (error) {
        if (cancel.signal.aborted || !releaseAudio) return;
        releaseAudio();
        releaseAudio = undefined;
        if (error instanceof DOMException && error.name === 'NotAllowedError') captionPlayback();
        else playBrowserSpeech();
      }
    };
    void (async () => {
      try {
        const response = await fetch(`/api/voice/${encodeURIComponent(options.audioId!)}`, {
          signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(15_000)]),
        });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) {
          playBrowserSpeech();
          return;
        }
        const encoded = await response.arrayBuffer();
        if (cancel.signal.aborted) return;
        if (!encoded.byteLength) {
          playBrowserSpeech();
          return;
        }
        if (!ctx || ctx.state !== 'running') {
          await playEncodedAudio(encoded);
          return;
        }
        // Decoding can detach its input. Preserve the MP3 for the media element if Web Audio rejects it.
        const buffer = await ctx.decodeAudioData(encoded.slice(0)).catch(() => null);
        if (cancel.signal.aborted) return;
        if (!buffer?.duration) {
          await playEncodedAudio(encoded);
          return;
        }
        const source = ctx.createBufferSource();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const samples = new Float32Array(analyser.fftSize);
        source.buffer = buffer;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        let playing = false;
        releaseAudio = () => {
          source.onended = null;
          source.disconnect();
          analyser.disconnect();
          if (playing) source.stop();
        };
        line.rate = cleanText.length / (buffer.duration * 14);
        line.readLevel = () => {
          analyser.getFloatTimeDomainData(samples);
          let energy = 0;
          for (const sample of samples) energy += sample * sample;
          return Math.min(1, Math.sqrt(energy / samples.length) * 9);
        };
        source.onended = () => finish(true);
        source.start();
        playing = true;
        begin('elevenlabs');
      } catch {
        if (!cancel.signal.aborted) {
          releaseAudio?.();
          releaseAudio = undefined;
          line.readLevel = undefined;
          line.rate = profile.rate;
          playBrowserSpeech();
        }
      }
    })();
  }

  public isSpeechRecognitionSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const hasNativeStt = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
    const hasMediaRecorderFallback = Boolean(
      typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined'
    );
    return hasNativeStt || hasMediaRecorderFallback;
  }

  private releaseMediaStream(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.mediaStream = null;
    }
  }

  private cancelExistingCapture(): void {
    this.activeSessionId += 1;
    this.stopActiveSessionFn = null;
    if (this.recognition) {
      const oldRec = this.recognition;
      this.recognition = null;
      oldRec.onresult = null;
      oldRec.onerror = null;
      oldRec.onend = null;
      try {
        oldRec.abort?.();
        oldRec.stop();
      } catch {
        // ignore
      }
    }
    if (this.mediaRecorder) {
      const oldRecorder = this.mediaRecorder;
      this.mediaRecorder = null;
      oldRecorder.ondataavailable = null;
      oldRecorder.onstop = null;
      oldRecorder.onerror = null;
      if (oldRecorder.state !== 'inactive') {
        try {
          oldRecorder.stop();
        } catch {
          // ignore
        }
      }
    }
    this.releaseMediaStream();
    this.isRecognizing = false;
  }

  public startListening(handlers: ListenHandlers): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    const canRecordAudio = Boolean(
      typeof navigator !== 'undefined' &&
        typeof navigator.mediaDevices?.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined'
    );

    if (!Ctor && !canRecordAudio) {
      handlers.onError('Voice recognition is unavailable in this browser. You can type below instead.', 'unavailable');
      return false;
    }

    this.cancelExistingCapture();
    const sessionId = this.activeSessionId;

    let settled = false;
    let manuallyStopped = false;
    let noSpeechRetries = 0;
    let retriedAfterPrime = false;
    let accumulatedFinal = '';
    let lastTranscript = '';
    let stopFallbackTimer: number | null = null;

    const clearStopTimer = () => {
      if (stopFallbackTimer !== null) {
        window.clearTimeout(stopFallbackTimer);
        stopFallbackTimer = null;
      }
    };

    const isStale = () => settled || sessionId !== this.activeSessionId;

    const finishFinal = (rawText: string) => {
      if (isStale()) return;
      const clean = rawText.trim();
      settled = true;
      clearStopTimer();
      this.isRecognizing = false;
      this.stopActiveSessionFn = null;
      if (this.recognition) {
        const rec = this.recognition;
        this.recognition = null;
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      this.releaseMediaStream();
      if (clean) {
        handlers.onFinal(clean);
      } else {
        handlers.onEnd?.();
      }
    };

    const finishEnd = (notice?: string) => {
      if (isStale()) return;
      settled = true;
      clearStopTimer();
      this.isRecognizing = false;
      this.stopActiveSessionFn = null;
      this.recognition = null;
      this.releaseMediaStream();
      if (notice) handlers.onNotice?.(notice);
      handlers.onEnd?.();
    };

    const finishError = (reason: string, kind: ListeningErrorKind) => {
      if (isStale()) return;
      settled = true;
      clearStopTimer();
      this.isRecognizing = false;
      this.stopActiveSessionFn = null;
      this.recognition = null;
      this.releaseMediaStream();
      handlers.onError(reason, kind);
    };

    const startMediaRecorderFallback = async (triggerErrCode?: string) => {
      if (isStale()) return;

      if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
        if (!window.isSecureContext) {
          finishError(
            'Browser mic requires https:// or http://localhost (not 0.0.0.0). Open via localhost or type below.',
            'device'
          );
          return;
        }
        finishError('Microphone capture API is unavailable in this browser. Type your message below.', 'unavailable');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (isStale()) return;
        let permState: PermissionState | 'unknown' = 'unknown';
        try {
          if (typeof navigator.permissions?.query === 'function') {
            const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
            permState = status.state;
          }
        } catch {
          // permissions query unsupported
        }
        if (isStale()) return;

        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          finishError('No microphone device found on this device. Plug one in or type below.', 'device');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          finishError('Microphone is busy in another app or tab. Try again or type below.', 'device');
        } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          if (permState === 'granted') {
            finishError(
              'Browser mic is allowed, but system/device audio blocked capture. Check OS mic settings or type below.',
              'device'
            );
          } else {
            finishError(
              'Browser blocked mic access. Allow microphone in your browser address bar or type below.',
              'permission'
            );
          }
        } else if (!window.isSecureContext) {
          finishError(
            'Browser mic requires https:// or http://localhost (not 0.0.0.0). Open via localhost or type below.',
            'device'
          );
        } else {
          finishError('Could not access microphone right now. Try again or type below.', 'device');
        }
        return;
      }

      if (isStale() || manuallyStopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      if (triggerErrCode === 'not-allowed' && !retriedAfterPrime && Ctor) {
        retriedAfterPrime = true;
        stream.getTracks().forEach((t) => t.stop());
        if (startSpeechRecognition()) {
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          finishError('Could not reopen microphone. Try again or type below.', 'device');
          return;
        }
        if (isStale() || manuallyStopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
      }

      if (typeof MediaRecorder === 'undefined') {
        stream.getTracks().forEach((t) => t.stop());
        finishError('Voice recording is not supported in this browser. Type your message below.', 'unavailable');
        return;
      }

      this.mediaStream = stream;
      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ].find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m));

      const chunks: BlobPart[] = [];
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      } catch {
        this.releaseMediaStream();
        finishError('Could not start voice recorder. Type your message below.', 'device');
        return;
      }

      this.mediaRecorder = recorder;
      this.isRecognizing = true;
      handlers.onModeChange?.('recorder');

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (isStale()) return;
        this.mediaRecorder = null;
        this.releaseMediaStream();
        finishError('Voice recording stopped unexpectedly. Try again or type below.', 'device');
      };

      recorder.onstop = () => {
        this.mediaRecorder = null;
        this.releaseMediaStream();
        if (isStale()) return;

        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        if (blob.size < 40) {
          finishEnd("Didn't catch any audio — tap the mic and speak clearly.");
          return;
        }

        handlers.onModeChange?.('transcribing');
        const reader = new FileReader();
        reader.onloadend = async () => {
          if (isStale()) return;
          const resultStr = typeof reader.result === 'string' ? reader.result : '';
          const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
          if (!base64) {
            finishEnd("Didn't catch any audio — try speaking again.");
            return;
          }
          try {
            const res = await fetch('/api/stt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type }),
            });
            const data = await res.json().catch(() => ({}));
            if (isStale()) return;
            if (!res.ok) {
              finishError(
                data.error || 'Could not transcribe voice right now. You can type below instead.',
                'transcription'
              );
              return;
            }
            const transcribed = typeof data.text === 'string' ? data.text.trim() : '';
            if (transcribed) {
              finishFinal(transcribed);
            } else {
              finishEnd("Didn't catch any spoken words — tap the mic and try again.");
            }
          } catch {
            finishError('Could not reach voice transcription service. Type below instead.', 'network');
          }
        };
        reader.onerror = () => {
          finishError('Failed to process voice audio. Try again or type below.', 'transcription');
        };
        reader.readAsDataURL(blob);
      };

      this.stopActiveSessionFn = () => {
        manuallyStopped = true;
        this.isRecognizing = false;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            finishEnd();
          }
        } else {
          finishEnd();
        }
      };

      try {
        recorder.start(250);
      } catch {
        this.mediaRecorder = null;
        this.releaseMediaStream();
        finishError('Could not start voice recording. Type below instead.', 'device');
      }
    };

    const startSpeechRecognition = (): boolean => {
      if (!Ctor || isStale()) return false;
      try {
        const rec = new Ctor();
        const navLang = typeof navigator !== 'undefined' ? navigator.language : '';
        rec.lang = navLang && navLang.toLowerCase().startsWith('en') ? navLang : 'en-US';
        rec.interimResults = true;
        rec.continuous = Boolean(handlers.continuous);
        rec.maxAlternatives = 1;

        rec.onresult = (event: SpeechRecognitionResultEvent) => {
          if (isStale()) return;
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
          const combined = `${accumulatedFinal} ${interim}`.trim();
          lastTranscript = combined;
          handlers.onInterim?.(combined);

          if (!handlers.continuous && accumulatedFinal) {
            const finalOut = accumulatedFinal;
            accumulatedFinal = '';
            finishFinal(finalOut);
          }
        };

        rec.onerror = (event: { error?: string }) => {
          if (isStale()) return;
          const code = event.error || '';

          if (code === 'aborted') {
            if (manuallyStopped) return;
            if (lastTranscript.trim()) {
              finishFinal(lastTranscript);
            } else {
              finishEnd();
            }
            return;
          }

          if (code === 'no-speech') {
            if (manuallyStopped) {
              if (lastTranscript.trim()) finishFinal(lastTranscript);
              else finishEnd();
              return;
            }
            if (noSpeechRetries < 3) {
              noSpeechRetries += 1;
              this.recognition = null;
              try {
                rec.onend = null;
                rec.onerror = null;
                rec.onresult = null;
                rec.abort?.();
              } catch {
                // ignore
              }
              window.setTimeout(() => {
                if (!isStale() && !manuallyStopped) {
                  if (!startSpeechRecognition()) {
                    void startMediaRecorderFallback('no-speech');
                  }
                }
              }, 80);
              return;
            }
            if (lastTranscript.trim()) {
              finishFinal(lastTranscript);
            } else {
              finishEnd("Didn't hear any speech — tap the mic and try again.");
            }
            return;
          }

          if (
            code === 'not-allowed' ||
            code === 'service-not-allowed' ||
            code === 'network' ||
            code === 'audio-capture'
          ) {
            this.recognition = null;
            this.isRecognizing = false;
            try {
              rec.onend = null;
              rec.onerror = null;
              rec.onresult = null;
              rec.abort?.();
            } catch {
              // ignore
            }
            void startMediaRecorderFallback(code);
            return;
          }

          void startMediaRecorderFallback(code);
        };

        rec.onend = () => {
          if (isStale()) return;
          this.recognition = null;
          clearStopTimer();
          const finalOut = accumulatedFinal.trim() || (manuallyStopped ? lastTranscript.trim() : '');
          if (finalOut) {
            finishFinal(finalOut);
            return;
          }
          if (!manuallyStopped && handlers.continuous && noSpeechRetries < 2) {
            noSpeechRetries += 1;
            if (startSpeechRecognition()) return;
          }
          finishEnd();
        };

        this.recognition = rec;
        this.isRecognizing = true;
        this.stopActiveSessionFn = () => {
          manuallyStopped = true;
          this.isRecognizing = false;
          try {
            rec.stop();
          } catch {
            // ignore
          }
          clearStopTimer();
          stopFallbackTimer = window.setTimeout(() => {
            if (!isStale()) {
              const fallbackText = accumulatedFinal.trim() || lastTranscript.trim();
              if (fallbackText) finishFinal(fallbackText);
              else finishEnd();
            }
          }, 450);
        };

        handlers.onModeChange?.('speech_recognition');
        rec.start();
        return true;
      } catch {
        this.recognition = null;
        this.isRecognizing = false;
        return false;
      }
    };

    if (Ctor) {
      const ok = startSpeechRecognition();
      if (ok) return true;
    }

    if (canRecordAudio) {
      void startMediaRecorderFallback('unavailable');
      return true;
    }

    handlers.onError('Voice recognition could not start in this browser. Type your message below.', 'unavailable');
    return false;
  }

  public stopListening(submit = false): void {
    if (submit && this.stopActiveSessionFn) {
      const stopFn = this.stopActiveSessionFn;
      this.stopActiveSessionFn = null;
      stopFn();
      return;
    }
    this.cancelExistingCapture();
  }

  public dispose(): void {
    this.cancelExistingCapture();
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
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export const voiceEngine = new VoiceAndAudioEngine();
