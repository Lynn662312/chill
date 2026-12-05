// Voice in and out, with the browser's built-in speech APIs (no server).
//   speak(line)  → text-to-speech with a per-character pitch/rate (captions always shown)
//   listener     → push-to-talk speech recognition; falls back to typing when the
//                  browser has none (e.g. Firefox) — the caller decides.
import * as S from './scenario.js';

export function createVoice({ isMuted }) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  let voice = null;
  const pick = () => {
    const vs = synth?.getVoices() || [];
    voice = vs.find(v => /en[-_](MY|SG)/i.test(v.lang)) || vs.find(v => /en[-_]GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  };
  if (synth) { pick(); synth.onvoiceschanged = pick; }

  function speak(line) {
    if (!synth || isMuted() || !line?.text || line.channel === 'chat' || line.speaker === 'system') return;
    const u = new SpeechSynthesisUtterance(line.text.replace(/[*_~]/g, ''));
    const v = S.cast[line.speaker]?.voice || { pitch: 1, rate: 1 };
    u.pitch = v.pitch; u.rate = v.rate * (line.channel === 'call' ? 1.02 : 1);
    u.volume = line.channel === 'call' ? 0.8 : 1;
    if (voice) u.voice = voice;
    synth.speak(u);
  }
  const stop = () => synth?.cancel();

  const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  function createListener({ onInterim, onFinal, onState }) {
    if (!Recognition) return null;
    let rec = null, on = false;
    function start() {
      if (on) return stopListening();
      rec = new Recognition();
      rec.lang = /^en/i.test(navigator.language) ? navigator.language : 'en-US';
      rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
      let finalText = '';
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
        }
        onInterim(finalText + interim);
      };
      rec.onerror = e => { onState(false, e.error); };
      rec.onend = () => { on = false; onState(false); if (finalText.trim()) onFinal(finalText.trim()); };
      stop(); // don't let the NPC voice talk over you
      rec.start(); on = true; onState(true);
    }
    function stopListening() { try { rec?.stop(); } catch { /* already stopped */ } }
    return { toggle: start, stop: stopListening, get active() { return on; } };
  }

  return { speak, stop, createListener, canListen: !!Recognition, canSpeak: !!synth };
}
