import { useEffect, useMemo, useState } from 'react';
import {
  Battery,
  Calculator as CalcIcon,
  ChevronLeft,
  Circle,
  Clock,
  Delete,
  FileText,
  Globe,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  Phone,
  PhoneOff,
  Plane,
  Send,
  Settings,
  Signal,
  Square,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { MEETING_DEADLINE_SECONDS } from '../logic/simulationRules';
import type { SimulationMemory } from '../types/simulation';

interface AndroidPhoneProps {
  memory: SimulationMemory;
  activeCallLabel: string | null;
  isCallerSpeaking: boolean;
  onPlaceCall: (number: string) => void;
  onHangUp: () => void;
  onUpdateNotes: (notes: string) => void;
  onClose: () => void;
}

type AndroidAppId =
  | 'home'
  | 'phone'
  | 'messages'
  | 'notes'
  | 'contacts'
  | 'clock'
  | 'calculator'
  | 'chrome'
  | 'settings';

interface ChatMessage {
  id: string;
  sender: 'them' | 'me';
  text: string;
  time: string;
}

const DIAL_KEYS = [
  { d: '1', s: '' },
  { d: '2', s: 'ABC' },
  { d: '3', s: 'DEF' },
  { d: '4', s: 'GHI' },
  { d: '5', s: 'JKL' },
  { d: '6', s: 'MNO' },
  { d: '7', s: 'PQRS' },
  { d: '8', s: 'TUV' },
  { d: '9', s: 'WXYZ' },
  { d: '*', s: '' },
  { d: '0', s: '+' },
  { d: '#', s: '' },
];

export function AndroidPhone({
  memory,
  activeCallLabel,
  isCallerSpeaking,
  onPlaceCall,
  onHangUp,
  onUpdateNotes,
  onClose,
}: AndroidPhoneProps) {
  const [locked, setLocked] = useState(false);
  const [app, setApp] = useState<AndroidAppId>('home');
  const [recentAppsOpen, setRecentAppsOpen] = useState(false);

  // Android System Settings
  const [darkTheme, setDarkTheme] = useState(true);
  const [wifiOn, setWifiOn] = useState(true);
  const [mobileDataOn, setMobileDataOn] = useState(true);
  const [airplaneMode, setAirplaneMode] = useState(false);
  const [dndOn, setDndOn] = useState(false);

  // Android Phone Dialer
  const [dialValue, setDialValue] = useState('');
  const [callHistory, setCallHistory] = useState<{ num: string; time: string }[]>([]);

  // Android Messages (WhatsApp-style)
  const [activeThread, setActiveThread] = useState<'elena' | 'alex' | 'boss' | 'mom'>('elena');
  const [chatDraft, setChatDraft] = useState('');
  const [customReplies, setCustomReplies] = useState<Record<string, ChatMessage[]>>({});

  // Android Clock Stopwatch
  const [swRunning, setSwRunning] = useState(false);
  const [swTenths, setSwTenths] = useState(0);

  // Android Calculator
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [calcPrev, setCalcPrev] = useState<number | null>(null);
  const [calcOp, setCalcOp] = useState<string | null>(null);
  const [calcFresh, setCalcFresh] = useState(true);

  // Android Chrome
  const [chromeTab, setChromeTab] = useState<'portal' | 'weather' | 'tips'>('portal');

  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => setSwTenths((t) => t + 1), 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const remainingMeetingSec = Math.max(0, MEETING_DEADLINE_SECONDS - memory.elapsedSeconds);
  const meetingMM = String(Math.floor(remainingMeetingSec / 60)).padStart(2, '0');
  const meetingSS = String(remainingMeetingSec % 60).padStart(2, '0');

  const clockLabel = useMemo(() => {
    const baseMin = 9 * 60 + 5 + Math.floor(memory.elapsedSeconds / 60);
    const h = Math.floor(baseMin / 60);
    const m = String(baseMin % 60).padStart(2, '0');
    return `${h}:${m}`;
  }, [memory.elapsedSeconds]);

  const threads = useMemo(() => {
    const elenaMsgs: ChatMessage[] = [
      {
        id: 'e1',
        sender: 'them',
        text:
          memory.role === 'sales'
            ? 'Hey! Welcome to Day 1 😄 Remember: phone calls are voice-only, and carry your laptop into the glass room when Boss Richard calls the meeting!'
            : 'Hey! Welcome to Day 1 😄 Open client_requests.txt on your laptop, jot your plan in notes.txt, and bring your laptop to plug into HDMI for the pitch!',
        time: '9:02 AM',
      },
    ];
    if (memory.agencyDirectoryUnlocked) {
      elenaMsgs.push({
        id: 'e2',
        sender: 'them',
        text: 'Nice work getting Batch 2 (#26–#50) from Apex Agency! Check your laptop directory.',
        time: clockLabel,
      });
    }
    if (memory.walkInsBooked.bakery || memory.walkInsBooked.cafe) {
      elenaMsgs.push({
        id: 'e3',
        sender: 'them',
        text: `Awesome! ${[
          memory.walkInsBooked.bakery ? 'Bakery Auntie Mei Lin' : '',
          memory.walkInsBooked.cafe ? 'Cafe Owner Marcus' : '',
        ]
          .filter(Boolean)
          .join(' & ')} heading over to our office! Don't keep them waiting too long!`,
        time: clockLabel,
      });
    }

    const alexMsgs: ChatMessage[] = [
      {
        id: 'a1',
        sender: 'them',
        text:
          memory.role === 'sales'
            ? 'Bro good luck with Batch 1 😂 Half of those numbers just yell at me or stay totally silent.'
            : 'Yo I dropped all 3 wild client requests into client_requests.txt on your laptop. Wait till you read about the fat cat Mochi and the 3-meter sofa lol.',
        time: '9:04 AM',
      },
    ];

    const bossMsgs: ChatMessage[] = [
      {
        id: 'b1',
        sender: 'them',
        text: 'Meeting in the glass room in 20 mins. Bring your laptop and plug it into the HDMI cable on the conference table. Keep your pitch simple—no fancy buzzwords.',
        time: '9:00 AM',
      },
    ];

    const momMsgs: ChatMessage[] = [
      {
        id: 'm1',
        sender: 'them',
        text: 'Have a great first day at work!! Remember to eat lunch and drink water ❤️',
        time: '8:45 AM',
      },
    ];

    return {
      elena: { name: 'Manager Elena', role: 'Manager', messages: [...elenaMsgs, ...(customReplies.elena || [])] },
      alex: { name: 'Sales Alex', role: 'Sales Colleague', messages: [...alexMsgs, ...(customReplies.alex || [])] },
      boss: { name: 'Boss Richard', role: 'Boss', messages: [...bossMsgs, ...(customReplies.boss || [])] },
      mom: { name: 'Mom', role: 'Family', messages: [...momMsgs, ...(customReplies.mom || [])] },
    };
  }, [
    memory.role,
    memory.agencyDirectoryUnlocked,
    memory.walkInsBooked.bakery,
    memory.walkInsBooked.cafe,
    clockLabel,
    customReplies,
  ]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim() || airplaneMode) return;
    const msg: ChatMessage = {
      id: `me-${Date.now()}`,
      sender: 'me',
      text: chatDraft.trim(),
      time: clockLabel,
    };
    setCustomReplies((prev) => ({
      ...prev,
      [activeThread]: [...(prev[activeThread] || []), msg],
    }));
    setChatDraft('');
  };

  const handleMobileDial = (num: string) => {
    const clean = num.trim();
    if (!clean || airplaneMode) return;
    setCallHistory((prev) => [{ num: clean, time: clockLabel }, ...prev.slice(0, 12)]);
    onPlaceCall(clean);
  };

  const handleCalcPress = (token: string) => {
    if (token === 'C') {
      setCalcDisplay('0');
      setCalcPrev(null);
      setCalcOp(null);
      setCalcFresh(true);
      return;
    }
    if (['+', '-', '×', '÷'].includes(token)) {
      setCalcPrev(parseFloat(calcDisplay));
      setCalcOp(token);
      setCalcFresh(true);
      return;
    }
    if (token === '=') {
      if (calcPrev === null || !calcOp) return;
      const cur = parseFloat(calcDisplay);
      let res = cur;
      if (calcOp === '+') res = calcPrev + cur;
      if (calcOp === '-') res = calcPrev - cur;
      if (calcOp === '×') res = calcPrev * cur;
      if (calcOp === '÷') res = cur === 0 ? 0 : calcPrev / cur;
      setCalcDisplay(String(Number(res.toFixed(4))));
      setCalcPrev(null);
      setCalcOp(null);
      setCalcFresh(true);
      return;
    }
    if (calcFresh) {
      setCalcDisplay(token === '.' ? '0.' : token);
      setCalcFresh(false);
    } else {
      if (token === '.' && calcDisplay.includes('.')) return;
      setCalcDisplay((prev) => (prev.length < 11 ? prev + token : prev));
    }
  };

  const bgSurface = darkTheme ? 'bg-[#111418] text-stone-100' : 'bg-[#f4f6f9] text-stone-900';
  const cardSurface = darkTheme
    ? 'bg-[#1c2128] border-white/10 text-stone-100'
    : 'bg-white border-stone-200 text-stone-900';

  return (
    <aside
      aria-label="Holdable Android Smartphone"
      className="fixed left-5 bottom-24 z-35 w-[312px] h-[590px] max-h-[78vh] rounded-[36px] bg-[#0b0d10] p-[9px] border-2 border-[#353b45] shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col select-none"
    >
      {/* Inner Android Display Bezel */}
      <div className={`relative flex-1 rounded-[28px] overflow-hidden flex flex-col ${bgSurface}`}>
        {/* Top Android Status Bar + Punch-Hole Camera */}
        <div className="px-4 pt-2 pb-1.5 flex items-center justify-between text-[10px] font-medium shrink-0 bg-black/25">
          <span className="font-mono font-semibold">{clockLabel}</span>
          <div className="w-3 h-3 rounded-full bg-black border border-white/10" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            {airplaneMode ? (
              <Plane className="w-3 h-3 text-amber-400" />
            ) : (
              <>
                {wifiOn && <Wifi className="w-3 h-3" />}
                {mobileDataOn && <Signal className="w-3 h-3" />}
              </>
            )}
            {dndOn && <Moon className="w-3 h-3 text-purple-400" />}
            <span className="flex items-center gap-0.5 font-mono">
              <Battery className="w-3.5 h-3.5" />
              88%
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Put phone away"
              title="Put phone away"
              className="ml-1 w-4 h-4 rounded-full bg-white/15 hover:bg-red-500 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>

        {/* Active Call Banner Across All Android Apps */}
        {activeCallLabel && (
          <div className="px-3 py-1.5 bg-emerald-600 text-white text-[11px] font-semibold flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setApp('phone')}
              className="truncate flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Call: {activeCallLabel}</span>
            </button>
            <button
              type="button"
              onClick={onHangUp}
              className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-[10px] font-bold cursor-pointer"
            >
              End
            </button>
          </div>
        )}

        {/* Screen Body */}
        <div className="flex-1 overflow-y-auto relative">
          {locked ? (
            <div className="h-full bg-gradient-to-b from-[#0f1d35] via-[#132645] to-[#0a1324] text-white flex flex-col items-center justify-between py-12 px-6">
              <div className="text-center space-y-1">
                <p className="text-5xl font-light tracking-tight font-mono">{clockLabel}</p>
                <p className="text-xs text-sky-200/80">Day 1 · CareerSim Office</p>
              </div>
              <div className="w-full rounded-2xl bg-white/10 border border-white/15 p-3 text-xs space-y-1">
                <p className="font-semibold text-sky-200">Boss Richard · Meeting</p>
                <p className="text-white/80">Pitch meeting starts in {meetingMM}:{meetingSS}</p>
              </div>
              <button
                type="button"
                onClick={() => setLocked(false)}
                className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Tap to Unlock</span>
              </button>
            </div>
          ) : recentAppsOpen ? (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">Recent Apps</p>
                <button
                  type="button"
                  onClick={() => {
                    setRecentAppsOpen(false);
                    setApp('home');
                  }}
                  className="text-[11px] text-sky-400 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['phone', 'messages', 'notes', 'clock', 'chrome', 'settings'] as AndroidAppId[]).map(
                  (id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setApp(id);
                        setRecentAppsOpen(false);
                      }}
                      className={`p-3 rounded-xl border text-left capitalize text-xs font-medium cursor-pointer ${cardSurface}`}
                    >
                      {id}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : app === 'home' ? (
            <div className="h-full bg-gradient-to-b from-[#0d1f3c] via-[#132b50] to-[#0a1629] text-white p-4 flex flex-col justify-between">
              {/* Top Clock & Meeting Countdown Widget */}
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-sky-200/80">
                      Meeting Countdown
                    </p>
                    <p className="font-mono text-2xl font-bold text-white">
                      {meetingMM}:{meetingSS}
                    </p>
                  </div>
                  <div className="text-right text-[10px] text-sky-200/85">
                    <p>Glass Room</p>
                    <p>{memory.laptopState === 'meeting_table' ? 'HDMI Ready' : 'Bring Laptop'}</p>
                  </div>
                </div>

                {/* Search Pill */}
                <button
                  type="button"
                  onClick={() => setApp('chrome')}
                  className="w-full px-3.5 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 text-left text-xs text-white/75 flex items-center gap-2 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-sky-300" />
                  <span>Search CareerSim Intranet...</span>
                </button>
              </div>

              {/* Android Home App Grid */}
              <div className="grid grid-cols-4 gap-y-4 gap-x-2 py-2">
                {[
                  { id: 'notes' as const, label: 'Notes', icon: FileText, color: 'bg-amber-500' },
                  { id: 'contacts' as const, label: 'Contacts', icon: Users, color: 'bg-blue-500' },
                  { id: 'clock' as const, label: 'Clock', icon: Clock, color: 'bg-indigo-500' },
                  { id: 'calculator' as const, label: 'Calc', icon: CalcIcon, color: 'bg-teal-600' },
                  { id: 'settings' as const, label: 'Settings', icon: Settings, color: 'bg-slate-600' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setApp(item.id)}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <span
                      className={`w-11 h-11 rounded-2xl ${item.color} flex items-center justify-center shadow-md group-hover:scale-105 transition-transform`}
                    >
                      <item.icon className="w-5 h-5 text-white" />
                    </span>
                    <span className="text-[10px] text-white/90">{item.label}</span>
                  </button>
                ))}
              </div>

              {/* Android Bottom Dock */}
              <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 grid grid-cols-4 gap-2">
                {[
                  { id: 'phone' as const, label: 'Phone', icon: Phone, color: 'bg-emerald-500' },
                  { id: 'messages' as const, label: 'Chat', icon: MessageCircle, color: 'bg-green-600' },
                  { id: 'chrome' as const, label: 'Chrome', icon: Globe, color: 'bg-sky-500' },
                  { id: 'notes' as const, label: 'Notes', icon: FileText, color: 'bg-amber-500' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setApp(item.id)}
                    aria-label={`Android ${item.label}`}
                    className="flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span
                      className={`w-10 h-10 rounded-xl ${item.color} flex items-center justify-center shadow`}
                    >
                      <item.icon className="w-5 h-5 text-white" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : app === 'phone' ? (
            <div className="p-3.5 space-y-3 h-full flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Phone</h3>
                {airplaneMode && (
                  <span className="text-[10px] text-amber-400 font-semibold">Airplane Mode ON</span>
                )}
              </div>

              {activeCallLabel ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center">
                    <Phone className="w-7 h-7 text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-base font-bold">{activeCallLabel}</p>
                    <p className="text-xs text-emerald-400 mt-0.5">
                      {isCallerSpeaking ? 'Speaking...' : 'Voice Call Active'}
                    </p>
                  </div>
                  <p className="text-[11px] text-amber-300 bg-amber-500/15 border border-amber-500/35 rounded-xl px-3 py-2">
                    Phone calls are Voice Only — tap the bottom Mic button to speak!
                  </p>
                  <button
                    type="button"
                    onClick={onHangUp}
                    className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg cursor-pointer"
                  >
                    <PhoneOff className="w-6 h-6" />
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    inputMode="tel"
                    aria-label="Android phone number input"
                    value={dialValue}
                    onChange={(e) =>
                      setDialValue(e.target.value.replace(/[^0-9\-*#+\s]/g, '').slice(0, 15))
                    }
                    placeholder="Enter number..."
                    className={`w-full rounded-xl border px-3 py-2 text-center font-mono text-lg tracking-widest focus:outline-none select-text ${cardSurface}`}
                  />

                  <div className="grid grid-cols-3 gap-1.5">
                    {DIAL_KEYS.map((k) => (
                      <button
                        key={k.d}
                        type="button"
                        onClick={() => setDialValue((p) => (p.length < 15 ? p + k.d : p))}
                        className={`h-11 rounded-xl border flex flex-col items-center justify-center leading-none cursor-pointer ${cardSurface}`}
                      >
                        <span className="font-mono text-base font-bold">{k.d}</span>
                        {k.s && <span className="text-[8px] opacity-60 mt-0.5">{k.s}</span>}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-center gap-4 pt-1">
                    <button
                      type="button"
                      disabled={!dialValue.trim() || airplaneMode}
                      onClick={() => handleMobileDial(dialValue)}
                      aria-label="Place mobile call"
                      className="w-12 h-12 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center shadow-lg cursor-pointer"
                    >
                      <Phone className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDialValue((p) => p.slice(0, -1))}
                      aria-label="Backspace digit"
                      className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer ${cardSurface}`}
                    >
                      <Delete className="w-4 h-4" />
                    </button>
                  </div>

                  {callHistory.length > 0 && (
                    <div className="pt-1 space-y-1">
                      <p className="text-[10px] opacity-60 uppercase tracking-wider">Recent</p>
                      {callHistory.slice(0, 3).map((item, idx) => (
                        <button
                          key={`${item.num}-${idx}`}
                          type="button"
                          onClick={() => setDialValue(item.num)}
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer ${cardSurface}`}
                        >
                          <span className="font-mono">{item.num}</span>
                          <span className="text-[10px] opacity-60">{item.time}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : app === 'messages' ? (
            <div className="h-full flex flex-col">
              <div className="px-3 py-2 border-b border-white/10 flex gap-1.5 overflow-x-auto shrink-0">
                {(Object.keys(threads) as ('elena' | 'alex' | 'boss' | 'mom')[]).map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setActiveThread(tid)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      activeThread === tid
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {threads[tid].name}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {threads[activeThread].messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      m.sender === 'me'
                        ? 'ml-auto bg-emerald-600 text-white'
                        : cardSurface + ' border'
                    }`}
                  >
                    <p>{m.text}</p>
                    <p className="text-[9px] opacity-60 mt-1 text-right">{m.time}</p>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleSendChat}
                className="p-2 border-t border-white/10 flex items-center gap-1.5 shrink-0"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  disabled={airplaneMode}
                  placeholder={airplaneMode ? 'Turn off Airplane Mode...' : 'Message...'}
                  className={`flex-1 rounded-full border px-3 py-1.5 text-xs focus:outline-none select-text ${cardSurface}`}
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || airplaneMode}
                  aria-label="Send chat message"
                  className="w-8 h-8 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : app === 'notes' ? (
            <div className="p-3.5 h-full flex flex-col space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Keep Notes</h3>
                <span className="text-[10px] text-amber-400">Synced with PC notes.txt</span>
              </div>
              <textarea
                aria-label="Android synced notes"
                value={memory.notes}
                onChange={(e) => onUpdateNotes(e.target.value)}
                placeholder="Type notes on your phone—auto-saves straight to notes.txt on your Windows laptop..."
                className={`flex-1 w-full rounded-xl border p-3 text-xs leading-relaxed resize-none focus:outline-none select-text ${cardSurface}`}
              />
            </div>
          ) : app === 'contacts' ? (
            <div className="p-3.5 space-y-2.5">
              <h3 className="text-sm font-bold">Company Contacts</h3>
              {[
                { name: 'Boss Richard', role: 'Big Boss · Corner Office', ext: 'EXT 4001' },
                { name: 'Manager Elena', role: 'Team Manager', ext: 'EXT 4005' },
                { name: 'Sales Alex', role: 'Sales Teammate', ext: 'EXT 4009' },
              ].map((c) => (
                <div key={c.name} className={`p-3 rounded-xl border flex items-center justify-between ${cardSurface}`}>
                  <div>
                    <p className="text-xs font-bold">{c.name}</p>
                    <p className="text-[10px] opacity-70">{c.role}</p>
                  </div>
                  <span className="font-mono text-[10px] text-sky-400">{c.ext}</span>
                </div>
              ))}
              <p className="text-[11px] opacity-70 px-1 pt-1">
                Tip: Cold-call numbers &amp; Agency numbers are in your Handbook and Laptop Directory.
              </p>
            </div>
          ) : app === 'clock' ? (
            <div className="p-4 space-y-4">
              <h3 className="text-sm font-bold">Clock &amp; Timers</h3>
              <div className={`p-4 rounded-2xl border text-center space-y-1 ${cardSurface}`}>
                <p className="text-[10px] uppercase tracking-wider opacity-70">
                  Meeting Starts In
                </p>
                <p className="font-mono text-3xl font-bold text-amber-400">
                  {meetingMM}:{meetingSS}
                </p>
              </div>
              <div className={`p-4 rounded-2xl border text-center space-y-3 ${cardSurface}`}>
                <p className="text-[10px] uppercase tracking-wider opacity-70">Stopwatch</p>
                <p className="font-mono text-2xl font-bold">
                  {String(Math.floor(swTenths / 600)).padStart(2, '0')}:
                  {String(Math.floor((swTenths % 600) / 10)).padStart(2, '0')}.{swTenths % 10}
                </p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSwRunning((r) => !r)}
                    className="px-3.5 py-1.5 rounded-full bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {swRunning ? 'Pause' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwRunning(false);
                      setSwTenths(0);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 text-xs cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>
          ) : app === 'calculator' ? (
            <div className="p-3.5 h-full flex flex-col justify-between">
              <div className={`rounded-2xl border p-4 text-right font-mono text-2xl font-bold truncate ${cardSurface}`}>
                {calcDisplay}
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-3">
                {['C', '÷', '×', '-', '7', '8', '9', '+', '4', '5', '6', '=', '1', '2', '3', '0'].map(
                  (btn) => (
                    <button
                      key={btn}
                      type="button"
                      onClick={() => handleCalcPress(btn)}
                      className={`h-11 rounded-xl font-mono text-sm font-bold cursor-pointer ${
                        ['÷', '×', '-', '+', '='].includes(btn)
                          ? 'bg-sky-600 text-white'
                          : btn === 'C'
                            ? 'bg-amber-600 text-white'
                            : cardSurface + ' border'
                      }`}
                    >
                      {btn}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : app === 'chrome' ? (
            <div className="p-3 space-y-3">
              <div className="flex gap-1.5">
                {(['portal', 'weather', 'tips'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setChromeTab(tab)}
                    className={`px-2.5 py-1 rounded-full text-[11px] capitalize cursor-pointer ${
                      chromeTab === tab ? 'bg-sky-600 text-white font-semibold' : 'bg-white/10'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              {airplaneMode || (!wifiOn && !mobileDataOn) ? (
                <div className={`p-4 rounded-xl border text-center space-y-1 ${cardSurface}`}>
                  <p className="text-xs font-bold">You&apos;re Offline</p>
                  <p className="text-[11px] opacity-70">Turn on Wi-Fi or 5G in Android Settings.</p>
                </div>
              ) : chromeTab === 'portal' ? (
                <div className={`p-3.5 rounded-xl border space-y-2 text-xs ${cardSurface}`}>
                  <p className="font-bold text-sky-400">intranet.careersim.corp</p>
                  <p className="opacity-85">
                    Welcome, New Intern! Today&apos;s pitch meeting with Boss Richard &amp; Manager Elena is in the left glass room.
                  </p>
                  <p className="opacity-75">
                    Remember to bring your laptop and plug it into the HDMI cable on the conference table.
                  </p>
                </div>
              ) : chromeTab === 'weather' ? (
                <div className={`p-3.5 rounded-xl border space-y-1 text-xs ${cardSurface}`}>
                  <p className="font-bold">Kuala Lumpur · 31°C</p>
                  <p className="opacity-75">Partly Sunny · Great day for iced coffee &amp; durian puffs!</p>
                </div>
              ) : (
                <div className={`p-3.5 rounded-xl border space-y-1.5 text-xs ${cardSurface}`}>
                  <p className="font-bold">Quick Intern Tips</p>
                  <p className="opacity-80">1. Keep talk plain &amp; human—no big jargon.</p>
                  <p className="opacity-80">2. Don&apos;t leave walk-in guests waiting!</p>
                  <p className="opacity-80">3. Carry laptop -&gt; plug HDMI in Meeting Room.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 space-y-2">
              <h3 className="text-sm font-bold mb-1">Android Settings</h3>
              {[
                { label: 'Dark Theme', val: darkTheme, toggle: () => setDarkTheme((v) => !v) },
                { label: 'Wi-Fi (CareerSim-Corp-5G)', val: wifiOn && !airplaneMode, toggle: () => setWifiOn((v) => !v) },
                { label: '5G Mobile Data', val: mobileDataOn && !airplaneMode, toggle: () => setMobileDataOn((v) => !v) },
                { label: 'Airplane Mode', val: airplaneMode, toggle: () => setAirplaneMode((v) => !v) },
                { label: 'Do Not Disturb', val: dndOn, toggle: () => setDndOn((v) => !v) },
              ].map((row) => (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.toggle}
                  className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs cursor-pointer ${cardSurface}`}
                >
                  <span>{row.label}</span>
                  <span
                    className={`w-9 h-5 rounded-full flex items-center px-0.5 transition-colors ${
                      row.val ? 'bg-emerald-500 justify-end' : 'bg-stone-600 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow" />
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLocked(true)}
                className="w-full mt-2 py-2 rounded-xl bg-amber-600/20 border border-amber-500/40 text-amber-300 text-xs font-semibold cursor-pointer"
              >
                Lock Screen
              </button>
              <div className={`p-2.5 rounded-xl border text-[10px] opacity-75 space-y-0.5 ${cardSurface}`}>
                <p className="font-semibold">Android 15 · CareerSim Pixel Work</p>
                <p>MDM Sync: Active · notes.txt Linked</p>
              </div>
            </div>
          )}
        </div>

        {/* Classic Android 3-Button Navigation Bar */}
        <div className="h-10 bg-black/35 border-t border-white/10 flex items-center justify-around shrink-0">
          <button
            type="button"
            aria-label="Android Back"
            onClick={() => {
              if (recentAppsOpen) setRecentAppsOpen(false);
              else if (app !== 'home') setApp('home');
            }}
            className="p-2 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Android Home"
            onClick={() => {
              setRecentAppsOpen(false);
              setLocked(false);
              setApp('home');
            }}
            className="p-2 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <Circle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Android Recents"
            onClick={() => setRecentAppsOpen((v) => !v)}
            className="p-2 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
