import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  FileText,
  HelpCircle,
  Laptop,
  Mic,
  MicOff,
  RotateCw,
  Send,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import { voiceEngine } from './audio/voiceEngine';
import { DialogueTurns } from './logic/dialogueTurns';
import { AndroidPhone } from './components/AndroidPhone';
import { CareerSelect } from './components/CareerSelect';
import { ControlsManualModal } from './components/ControlsManualModal';
import { DeskPhoneHUD } from './components/DeskPhoneHUD';
import { EvaluationReportView } from './components/EvaluationReportView';
import { HandbookModal } from './components/HandbookModal';
import { MeetingOverlay } from './components/MeetingOverlay';
import { WindowsOS } from './components/WindowsOS';
import {
  AGENCY_PHONE_NUMBER,
  MEETING_DEADLINE_SECONDS,
  createInitialMemory,
  evaluateTaskProgress,
  getMeetingSlideDeck,
  isResultsRecommended,
} from './logic/simulationRules';
import { CHARACTER_APPEARANCES } from './scene/characterBuilder';
import {
  OfficeViewport,
  type SceneCharacterDirective,
  type SceneInteractTarget,
} from './scene/OfficeViewport';
import type { PcScreenRenderState } from './scene/textures';
import type {
  ActiveSpeakerState,
  CameraPreset,
  CharacterId,
  CrmEntry,
  EvaluationReport,
  LeadRecord,
  NpcResponsePayload,
  PcId,
  RoleType,
  SceneCharacterId,
  SimulationMemory,
  ViewMode,
} from './types/simulation';

function createInitialDirectives(role: RoleType): Record<SceneCharacterId, SceneCharacterDirective> {
  return {
    boss: { location: 'office', action: 'stay', emotion: 'neutral', isSpeaking: false },
    manager: { location: 'standby', action: 'stay', emotion: 'encouraging', isSpeaking: false },
    customer_handicraft: {
      location: 'hidden',
      action: 'stay',
      emotion: 'neutral',
      isSpeaking: false,
    },
    customer_cafe: {
      location: 'hidden',
      action: 'stay',
      emotion: 'neutral',
      isSpeaking: false,
    },
    mock_sales: {
      location: role === 'analyst' ? 'standby' : 'hidden',
      action: 'stay',
      emotion: 'encouraging',
      isSpeaking: false,
    },
  };
}

export default function App() {
  // Support ?autostart=1&role=sales|analyst for direct entry
  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return { autostart: false, role: 'sales' as RoleType };
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const roleParam = params.get('role') === 'analyst' ? 'analyst' : 'sales';
    return { autostart, role: roleParam as RoleType };
  }, []);

  const [phase, setPhase] = useState<'select' | 'office' | 'evaluating' | 'report'>(
    initialQuery.autostart ? 'office' : 'select'
  );
  const [memory, setMemory] = useState<SimulationMemory>(() =>
    createInitialMemory(initialQuery.role)
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('desk');
  const [viewMode, setViewMode] = useState<ViewMode>('first');

  // By default user starts in workspace with PCs powered off!
  const [pcPoweredOn, setPcPoweredOn] = useState<Record<PcId, boolean>>({
    desk: false,
    colleague: false,
  });
  const [pcActiveApp, setPcActiveApp] = useState<Record<PcId, string | null>>({
    desk: 'Notepad — notes.txt',
    colleague: 'This PC',
  });
  const [activePcId, setActivePcId] = useState<PcId | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [androidOpen, setAndroidOpen] = useState(false);
  const [handbookOpen, setHandbookOpen] = useState(false);
  const [notesPanelOpen, setNotesPanelOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);

  const [directives, setDirectives] = useState<Record<SceneCharacterId, SceneCharacterDirective>>(() =>
    createInitialDirectives(initialQuery.role)
  );
  const [activeSpeaker, setActiveSpeaker] = useState<ActiveSpeakerState | null>(null);

  // Desk & Mobile Phone State
  const [dialedNumber, setDialedNumber] = useState('');
  const [lastDialedNumber, setLastDialedNumber] = useState('');
  const [activePhoneTarget, setActivePhoneTarget] = useState<{
    id: CharacterId;
    label: string;
  } | null>(null);

  // Voice + Text Input Bar
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [sttFallbackTypingUnlocked, setSttFallbackTypingUnlocked] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [isNpcThinking, setIsNpcThinking] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Meeting & Evaluation State
  const [meetingSpeakerTurn, setMeetingSpeakerTurn] = useState<'boss' | 'manager'>('boss');
  const [evaluationReport, setEvaluationReport] = useState<EvaluationReport | null>(null);

  const memoryRef = useRef(memory);
  memoryRef.current = memory;
  const firedEventsRef = useRef<Set<string>>(new Set());
  const dialogueTurns = useRef(new DialogueTurns()).current;
  const selectedColleagueRef = useRef<CharacterId | null>(null);
  const recentColleagueTurns = useRef(new Map<CharacterId, number>());
  const toastTimerRef = useRef<number | null>(null);

  const cancelDialogue = useCallback(() => {
    dialogueTurns.cancel();
    voiceEngine.stopSpeaking();
    setIsNpcThinking(false);
  }, [dialogueTurns]);

  // Dynamic visitor patience tracking (if a walk-in waits too long, they get angry!)
  const visitorWaitRef = useRef<{
    id: 'customer_handicraft' | 'customer_cafe' | null;
    sinceSec: number;
    warned: boolean;
  }>({ id: null, sinceSec: 0, warned: false });

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastNotice(null), 3400);
  }, []);

  const tasks = useMemo(() => evaluateTaskProgress(memory), [memory]);
  const meetingSlides = useMemo(() => getMeetingSlideDeck(memory), [memory]);
  const canGenerateResults = isResultsRecommended(memory);
  const pcOpen = activePcId !== null;
  const controlsLocked = pcOpen || handbookOpen || finalizeConfirmOpen || manualOpen;
  const isOnPhoneCall = activePhoneTarget !== null;

  const collectedWordsCount = useMemo(() => {
    return memory.meetingTranscript
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }, [memory.meetingTranscript]);

  // Live 3D Monitor Screen States (mirrored directly onto 3D Laptop & Colleague PC)
  const deskPcScreen = useMemo<PcScreenRenderState>(
    () => ({
      pcId: 'desk',
      role: memory.role,
      poweredOn: pcPoweredOn.desk,
      unlocked: memory.pcUnlocked.desk,
      activeAppTitle: pcActiveApp.desk,
      notesPreview: memory.notes,
      crmCount: memory.crmEntries.length,
      leadsUnlocked: memory.agencyDirectoryUnlocked,
    }),
    [
      memory.role,
      pcPoweredOn.desk,
      memory.pcUnlocked.desk,
      pcActiveApp.desk,
      memory.notes,
      memory.crmEntries.length,
      memory.agencyDirectoryUnlocked,
    ]
  );

  const sidePcScreen = useMemo<PcScreenRenderState>(
    () => ({
      pcId: 'colleague',
      role: memory.role,
      poweredOn: pcPoweredOn.colleague,
      unlocked: memory.pcUnlocked.colleague,
      activeAppTitle: pcActiveApp.colleague,
      notesPreview: 'Sales Alex Quick Tips & Client List',
      crmCount: 3,
      leadsUnlocked: true,
    }),
    [memory.role, pcPoweredOn.colleague, memory.pcUnlocked.colleague, pcActiveApp.colleague]
  );

  const handleActiveAppTitleChange = useCallback((pcId: PcId, title: string | null) => {
    setPcActiveApp((prev) => (prev[pcId] === title ? prev : { ...prev, [pcId]: title }));
  }, []);

  // Press V to toggle 1st/3rd view, ? for Controls Manual, Esc to put down/close active overlay
  useEffect(() => {
    if (phase !== 'office') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (manualOpen) {
          setManualOpen(false);
          return;
        }
        if (finalizeConfirmOpen) {
          setFinalizeConfirmOpen(false);
          return;
        }
        if (handbookOpen) {
          setHandbookOpen(false);
          return;
        }
        if (activePcId) {
          setActivePcId(null);
          if (cameraPreset !== 'meeting') setCameraPreset('desk');
          return;
        }
        if (phoneOpen) {
          setPhoneOpen(false);
          setCameraPreset('desk');
          return;
        }
        if (androidOpen) {
          setAndroidOpen(false);
          return;
        }
        if (notesPanelOpen) {
          setNotesPanelOpen(false);
          return;
        }
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === '?' && !pcOpen && !handbookOpen && !finalizeConfirmOpen) {
        e.preventDefault();
        setManualOpen((v) => !v);
        return;
      }

      if (controlsLocked) return;

      if (e.code === 'KeyV') {
        setViewMode((prev) => (prev === 'first' ? 'third' : 'first'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    controlsLocked,
    manualOpen,
    finalizeConfirmOpen,
    handbookOpen,
    activePcId,
    cameraPreset,
    phoneOpen,
    androidOpen,
    notesPanelOpen,
    pcOpen,
  ]);

  // Helper to update a single 3D character directive
  const patchDirective = useCallback(
    (id: SceneCharacterId, patch: Partial<SceneCharacterDirective>) => {
      setDirectives((prev) => ({
        ...prev,
        [id]: { ...prev[id], ...patch },
      }));
    },
    []
  );

  // Trigger 3D Walk-in Arrival after Sales player convinces Bakery or Cafe over the phone!
  const triggerConvincedWalkIn = useCallback(
    (which: 'bakery' | 'cafe', triggerQuery: (id: SceneCharacterId, event: string) => void) => {
      const charId: 'customer_handicraft' | 'customer_cafe' =
        which === 'bakery' ? 'customer_handicraft' : 'customer_cafe';
      const otherId: 'customer_handicraft' | 'customer_cafe' =
        which === 'bakery' ? 'customer_cafe' : 'customer_handicraft';
      const eventKey = `convinced_walkin_${which}`;
      if (firedEventsRef.current.has(eventKey)) return;
      firedEventsRef.current.add(eventKey);

      showToast(
        which === 'bakery'
          ? 'Bakery Auntie Mei Lin is walking into the office now!'
          : 'Cafe Owner Marcus is jogging over to the office now!'
      );

      window.setTimeout(() => {
        const nowSec = memoryRef.current.elapsedSeconds;
        visitorWaitRef.current = { id: charId, sinceSec: nowSec, warned: false };
        patchDirective('manager', { location: 'standby' });
        patchDirective(otherId, { location: 'hidden', action: 'exit_office' });
        patchDirective(charId, { location: 'visitor_chair', action: 'walk_to_desk' });
        setMemory((prev) => ({
          ...prev,
          visitedBy: { ...prev.visitedBy, [charId]: true },
        }));
        triggerQuery(charId, which === 'bakery' ? 'walk_in_arrival' : 'hurried_arrival');
      }, 3600);
    },
    [patchDirective, showToast]
  );

  // Forward ref so playNpcReply can trigger walk-in greeting cleanly
  const queryNpcRef = useRef<
    (
      characterId: CharacterId,
      channel: 'desk' | 'phone',
      userMessage: string,
      triggerEvent?: string,
      labelOverride?: string,
      visitorWaitSeconds?: number
    ) => Promise<void>
  >(async () => {});

  const speakNpcLine = useCallback((line: ActiveSpeakerState, onComplete?: () => void) => {
    const setSpeaking = (isSpeaking: boolean, voiceSource?: ActiveSpeakerState['voiceSource']) => {
      if (line.channel !== 'phone' && Object.hasOwn(CHARACTER_APPEARANCES, line.id)) {
        patchDirective(line.id as SceneCharacterId, { isSpeaking });
      }
      setActiveSpeaker((current) =>
        current?.id === line.id && current.lastSpokenText === line.lastSpokenText
          ? { ...current, isSpeaking, voiceSource: voiceSource ?? current.voiceSource }
          : current
      );
    };
    voiceEngine.speakAsCharacter(line.id, line.lastSpokenText, {
      isPhone: line.channel === 'phone',
      audioId: line.audioId,
      onStart: (source) => setSpeaking(true, source),
      onEnd: (completed) => {
        setSpeaking(false);
        if (completed) onComplete?.();
      },
    });
  }, [patchDirective]);

  // Speak NPC response with live captions and 3D character animation
  const playNpcReply = useCallback(
    (
      characterId: CharacterId,
      channel: 'desk' | 'phone' | 'meeting',
      payload: NpcResponsePayload,
      labelOverride?: string
    ) => {
      const sceneChar = (['boss', 'manager', 'customer_handicraft', 'customer_cafe', 'mock_sales'] as const).includes(
        characterId as SceneCharacterId
      )
        ? (characterId as SceneCharacterId)
        : null;

      const speakerName =
        labelOverride ||
        (sceneChar
          ? CHARACTER_APPEARANCES[sceneChar].name
          : characterId === 'agency'
            ? 'Agency Rep Sarah (Apex Agency)'
            : characterId === 'lead_44' || characterId === 'customer_furniture'
              ? 'Furniture Boss Tan (TimberKing)'
              : 'Caller');
      const roleLabel = sceneChar
        ? CHARACTER_APPEARANCES[sceneChar].roleLabel
        : channel === 'phone'
          ? 'Phone'
          : 'Colleague';

      setMemory((prev) => {
        const nextLeads =
          payload.leadOutcome && characterId.startsWith('lead_')
            ? prev.leads.map((l) =>
                l.id === characterId ? { ...l, status: payload.leadOutcome! } : l
              )
            : prev.leads;

        const nextWalkIns = { ...prev.walkInsBooked };
        if (payload.scheduleWalkIn === 'bakery') nextWalkIns.bakery = true;
        if (payload.scheduleWalkIn === 'cafe') nextWalkIns.cafe = true;

        const nextFurnitureHeard =
          prev.furnitureDealHeard ||
          characterId === 'lead_44' ||
          characterId === 'customer_furniture';

        return {
          ...prev,
          agencyDirectoryUnlocked: prev.agencyDirectoryUnlocked || Boolean(payload.unlockDirectory),
          walkInsBooked: nextWalkIns,
          furnitureDealHeard: nextFurnitureHeard,
          leads: nextLeads,
          dialogueLog: [
            ...prev.dialogueLog,
            {
              id: `dlg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              speaker: characterId,
              speakerLabel: speakerName,
              channel,
              text: payload.spokenResponse,
              timestamp: Date.now(),
            },
          ],
        };
      });

      if (payload.unlockDirectory) {
        showToast('Batch 2 unlocked! 25 fresh numbers (#26–#50) are now in your Laptop Directory.');
      }

      if (payload.scheduleWalkIn === 'bakery' || payload.scheduleWalkIn === 'cafe') {
        triggerConvincedWalkIn(payload.scheduleWalkIn, (id, evt) => {
          void queryNpcRef.current(id, 'desk', '', evt);
        });
      }

      if (sceneChar) {
        setDirectives((prev) => {
          const curr = prev[sceneChar];
          let nextLocation = curr.location;
          if (payload.action === 'walk_to_desk') {
            nextLocation =
              sceneChar === 'customer_handicraft' || sceneChar === 'customer_cafe'
                ? 'visitor_chair'
                : 'desk';
          } else if (payload.action === 'return_to_office') {
            nextLocation = sceneChar === 'boss' ? 'office' : 'standby';
          } else if (payload.action === 'walk_to_meeting') {
            nextLocation = 'meeting';
          } else if (payload.action === 'exit_office') {
            nextLocation = 'hidden';
          }
          return {
            ...prev,
            [sceneChar]: {
              ...curr,
              location: nextLocation,
              action: payload.action,
              emotion: payload.emotion,
              isSpeaking: false,
              motion: payload.motion,
            },
          };
        });
      }

      const line: ActiveSpeakerState = {
        id: characterId,
        name: speakerName,
        roleLabel,
        channel,
        emotion: payload.emotion,
        lastSpokenText: payload.spokenResponse,
        audioId: payload.audioId,
        isSpeaking: false,
      };
      setActiveSpeaker(line);
      speakNpcLine(line, () => {
        if (channel === 'phone' && payload.action === 'hang_up') {
          voiceEngine.playPhoneConnectClick(true);
          setActivePhoneTarget(null);
          setSttFallbackTypingUnlocked(false);
        }
      });
    },
    [showToast, speakNpcLine, triggerConvincedWalkIn]
  );

  // Call backend AI NPC endpoint
  const queryNpc = useCallback(
    async (
      characterId: CharacterId,
      channel: 'desk' | 'phone',
      userMessage: string,
      triggerEvent?: string,
      labelOverride?: string,
      visitorWaitSeconds = 0
    ) => {
      const message = userMessage.trim();
      const clicked = triggerEvent === 'player_clicked_character';
      const kind = message ? 'player' : clicked || channel === 'phone' ? 'interaction' : 'ambient';
      const now = performance.now();
      const lastDirect = recentColleagueTurns.current.get(characterId) ?? -Infinity;
      const officeCheckIn = triggerEvent === 'shift_start' || triggerEvent === 'casual_sales_checkin' || triggerEvent === 'pre_meeting_checkin';
      if ((clicked || officeCheckIn) && now - lastDirect < 30_000) return;
      const turn = dialogueTurns.begin(kind, JSON.stringify([channel, characterId, message.toLowerCase() || triggerEvent]), voiceEngine.isDialogueBusy(), now);
      if (!turn) return;
      if (kind !== 'ambient') voiceEngine.stopSpeaking();
      if (channel === 'desk' && kind !== 'ambient') recentColleagueTurns.current.set(characterId, now);

      setErrorBanner(null);
      setIsNpcThinking(true);

      if (message) {
        // Student replied -> reset visitor wait anger clock!
        if (characterId === visitorWaitRef.current.id) {
          visitorWaitRef.current.sinceSec = memoryRef.current.elapsedSeconds;
          visitorWaitRef.current.warned = false;
        }
        setMemory((prev) => ({
          ...prev,
          dialogueLog: [
            ...prev.dialogueLog,
            {
              id: `usr-${Date.now()}`,
              speaker: 'student',
              speakerLabel: 'Student',
              channel,
              text: message,
              timestamp: Date.now(),
            },
          ],
        }));
      }

      try {
        const res = await fetch('/api/npc/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: turn.controller.signal,
          body: JSON.stringify({
            characterId,
            userMessage: message,
            triggerEvent,
            visitorWaitSeconds,
            memory: memoryRef.current,
          }),
        });
        const data = await res.json();
        if (!dialogueTurns.isCurrent(turn)) return;
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach AI colleague.');
        }
        if (channel === 'desk') recentColleagueTurns.current.set(characterId, performance.now());
        playNpcReply(characterId, channel, data as NpcResponsePayload, labelOverride);
      } catch (err) {
        if (!dialogueTurns.isCurrent(turn)) return;
        const msg = err instanceof Error ? err.message : 'Unable to connect to simulation service.';
        setErrorBanner(msg);
      } finally {
        if (dialogueTurns.finish(turn)) setIsNpcThinking(false);
      }
    },
    [dialogueTurns, playNpcReply]
  );

  queryNpcRef.current = queryNpc;

  // Start a new role session (Laptop starts on desk & OFF, user starts right in workspace)
  const startRole = useCallback((role: RoleType) => {
    voiceEngine.preparePlayback();
    cancelDialogue();
    dialogueTurns.reset();
    voiceEngine.stopListening();
    selectedColleagueRef.current = null;
    recentColleagueTurns.current.clear();
    firedEventsRef.current = new Set();
    visitorWaitRef.current = { id: null, sinceSec: 0, warned: false };
    setMemory(createInitialMemory(role));
    setDirectives(createInitialDirectives(role));
    setActiveSpeaker(null);
    setActivePhoneTarget(null);
    setDialedNumber('');
    setLastDialedNumber('');
    setPcPoweredOn({ desk: false, colleague: false });
    setPcActiveApp({ desk: 'Notepad — notes.txt', colleague: 'This PC' });
    setActivePcId(null);
    setPhoneOpen(false);
    setAndroidOpen(false);
    setHandbookOpen(false);
    setNotesPanelOpen(false);
    setManualOpen(false);
    setFinalizeConfirmOpen(false);
    setIsListening(false);
    setIsTranscribing(false);
    setSttFallbackTypingUnlocked(false);
    setInterimSpeech('');
    setCameraPreset('desk');
    setViewMode('first');
    setEvaluationReport(null);
    setErrorBanner(null);
    setToastNotice(null);
    setPhase('office');
  }, [cancelDialogue, dialogueTurns]);

  // Shift timer
  useEffect(() => {
    if (phase !== 'office') return;

    const interval = window.setInterval(() => {
      setMemory((prev) => ({ ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [phase]);

  // Scheduled office events + dynamic visitor waiting/anger trigger + 20-min meeting call
  useEffect(() => {
    if (phase !== 'office') return;
    const t = memory.elapsedSeconds;
    const fired = firedEventsRef.current;

    if (t >= 2 && !fired.has('manager_brief')) {
      fired.add('manager_brief');
      patchDirective('manager', { location: 'desk', action: 'walk_to_desk' });
      setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, manager: true } }));
      queryNpc('manager', 'desk', '', 'shift_start');
    }

    if (memory.role === 'sales') {
      // Casual Boss Richard check-in after 3 minutes (walk-ins ONLY happen after player convinces Bakery/Cafe on the phone!)
      if (t >= 180 && !fired.has('boss_checkin') && cameraPreset !== 'meeting') {
        fired.add('boss_checkin');
        patchDirective('boss', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, boss: true } }));
        if (!activePhoneTarget) {
          queryNpc('boss', 'desk', '', 'casual_sales_checkin');
        }
      }

      // Dynamic visitor impatience: if a convinced walk-in waits too long without reply, speak up annoyed!
      const waiter = visitorWaitRef.current;
      if (
        waiter.id &&
        !waiter.warned &&
        !isNpcThinking &&
        cameraPreset !== 'meeting' &&
        !activePhoneTarget
      ) {
        const waited = t - waiter.sinceSec;
        const threshold = waiter.id === 'customer_cafe' ? 18 : 22;
        if (waited >= threshold) {
          waiter.warned = true;
          patchDirective(waiter.id, { emotion: 'impatient', action: 'gesture_explain' });
          queryNpc(waiter.id, 'desk', '', 'waiting_too_long', undefined, waited);
        }
      }
    } else {
      if (t >= 20 && !fired.has('mock_sales_handoff') && cameraPreset !== 'meeting') {
        fired.add('mock_sales_handoff');
        patchDirective('manager', { location: 'standby' });
        patchDirective('mock_sales', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, mock_sales: true } }));
        queryNpc('mock_sales', 'desk', '', 'arrival');
      }

      if (t >= 110 && !fired.has('boss_checkin') && cameraPreset !== 'meeting') {
        fired.add('boss_checkin');
        patchDirective('mock_sales', { location: 'standby' });
        patchDirective('boss', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, boss: true } }));
        queryNpc('boss', 'desk', '', 'pre_meeting_checkin');
      }
    }

    // 20-Minute Meeting Time: User goes to Meeting Room on their own (NEVER forced!).
    // Boss Richard & Manager Elena take their seats in the Meeting Room and wait.
    if (t >= MEETING_DEADLINE_SECONDS && !fired.has('meeting_20min_wait') && cameraPreset !== 'meeting') {
      fired.add('meeting_20min_wait');
      patchDirective('boss', { location: 'meeting', action: 'stay', emotion: 'neutral' });
      patchDirective('manager', { location: 'meeting', action: 'stay', emotion: 'neutral' });
      showToast('Meeting time (20 mins)! Carry your laptop to the left glass Meeting Room and plug in the HDMI cable.');
    }

    // If user is LATE (+30s past meeting start and still NOT in the Meeting Room):
    // Boss Richard storms out of the Meeting Room straight to the desk and SCOLDS them!
    if (
      t >= MEETING_DEADLINE_SECONDS + 30 &&
      !fired.has('meeting_late_scold_1') &&
      cameraPreset !== 'meeting'
    ) {
      fired.add('meeting_late_scold_1');
      patchDirective('boss', { location: 'desk', action: 'gesture_explain', emotion: 'impatient' });
      if (!activePhoneTarget) {
        queryNpc('boss', 'desk', '', 'late_for_meeting_scold');
      }
    }

    // Still late (+75s past meeting start): Boss Richard scolds a second time (still never forces teleport!)
    if (
      t >= MEETING_DEADLINE_SECONDS + 75 &&
      !fired.has('meeting_late_scold_2') &&
      cameraPreset !== 'meeting'
    ) {
      fired.add('meeting_late_scold_2');
      patchDirective('boss', { location: 'desk', action: 'gesture_explain', emotion: 'impatient' });
      if (!activePhoneTarget) {
        queryNpc('boss', 'desk', '', 'very_late_for_meeting_scold');
      }
    }
  }, [
    memory.elapsedSeconds,
    memory.role,
    phase,
    cameraPreset,
    activePhoneTarget,
    isNpcThinking,
    patchDirective,
    queryNpc,
    showToast,
  ]);

  // Laptop Carry & Physical HDMI Plug-In Handlers
  const handlePickUpLaptop = useCallback(() => {
    setActivePcId(null);
    setCameraPreset('desk');
    setMemory((prev) => ({ ...prev, laptopState: 'carrying' }));
    showToast('Picked up your laptop! Walk to the left glass Meeting Room and click the HDMI cable to plug it in.');
  }, [showToast]);

  const handlePutLaptopOnDesk = useCallback(() => {
    voiceEngine.playPhoneConnectClick(false);
    setMemory((prev) => ({ ...prev, laptopState: 'desk' }));
    showToast('Placed your laptop back on your desk.');
  }, [showToast]);

  const handlePlugLaptopIntoHdmi = useCallback(() => {
    if (memoryRef.current.laptopState !== 'carrying') {
      showToast('Carry your laptop from your desk first before plugging into the HDMI cable!');
      return;
    }
    voiceEngine.playPhoneConnectClick(false);
    setPcPoweredOn((prev) => ({ ...prev, desk: true }));
    setMemory((prev) => ({ ...prev, laptopState: 'meeting_table' }));
    showToast('HDMI cable plugged in! Your presentation slides are now live on the big screen.');
  }, [showToast]);

  const handleUnplugLaptopFromHdmi = useCallback(() => {
    voiceEngine.playPhoneConnectClick(true);
    setMemory((prev) => ({ ...prev, laptopState: 'carrying' }));
    showToast('Unplugged HDMI cable — carrying your laptop.');
  }, [showToast]);

  // Enter Meeting Room (walking through left glass doorway or clicking Meeting Room door)
  const handleEnterMeeting = useCallback(() => {
    cancelDialogue();
    voiceEngine.stopListening();
    setIsListening(false);
    setIsTranscribing(false);
    setActivePcId(null);
    setPhoneOpen(false);
    setHandbookOpen(false);
    setManualOpen(false);
    setActivePhoneTarget(null);
    setSttFallbackTypingUnlocked(false);
    setCameraPreset('meeting');
    patchDirective('boss', { location: 'meeting', action: 'walk_to_meeting' });
    patchDirective('manager', { location: 'meeting', action: 'walk_to_meeting' });
  }, [cancelDialogue, patchDirective]);

  // Meeting Room live pitch Q&A
  const submitMeetingPitch = useCallback(
    async (spokenText: string) => {
      const trimmed = spokenText.trim();
      const turn = dialogueTurns.begin('player', JSON.stringify(['meeting', trimmed.toLowerCase()]));
      if (!turn) return;
      voiceEngine.stopSpeaking();
      setErrorBanner(null);
      setIsNpcThinking(true);
      const speakerToAsk = meetingSpeakerTurn;
      setMeetingSpeakerTurn((prev) => (prev === 'boss' ? 'manager' : 'boss'));

      if (trimmed) {
        setMemory((prev) => ({
          ...prev,
          meetingStarted: true,
          meetingTranscript: [...prev.meetingTranscript, `[Slide ${prev.activeSlideIndex + 1}] ${trimmed}`],
          meetingExchangeCount: prev.meetingExchangeCount + 1,
          dialogueLog: [
            ...prev.dialogueLog,
            {
              id: `mtg-${Date.now()}`,
              speaker: 'student',
              speakerLabel: 'Student',
              channel: 'meeting',
              text: trimmed,
              timestamp: Date.now(),
            },
          ],
        }));
      }

      try {
        const nextMem: SimulationMemory = trimmed
          ? {
              ...memoryRef.current,
              meetingStarted: true,
              meetingTranscript: [
                ...memoryRef.current.meetingTranscript,
                `[Slide ${memoryRef.current.activeSlideIndex + 1}] ${trimmed}`,
              ],
            }
          : memoryRef.current;

        const res = await fetch('/api/meeting/question', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: turn.controller.signal,
          body: JSON.stringify({
            speaker: speakerToAsk,
            studentPitchText: trimmed,
            memory: nextMem,
            currentSlideIndex: nextMem.activeSlideIndex,
          }),
        });
        const data = await res.json();
        if (!dialogueTurns.isCurrent(turn)) return;
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach meeting panel.');
        }
        playNpcReply(speakerToAsk, 'meeting', data as NpcResponsePayload);
      } catch (err) {
        if (dialogueTurns.isCurrent(turn)) setErrorBanner(err instanceof Error ? err.message : 'Meeting panel error.');
      } finally {
        if (dialogueTurns.finish(turn)) setIsNpcThinking(false);
      }
    },
    [dialogueTurns, meetingSpeakerTurn, playNpcReply]
  );

  // Desk/Phone spoken or typed submission (Phone calls enforce Voice-Only!)
  const handleStudentSpeech = useCallback(
    (utterance: string, viaVoice: boolean) => {
      const clean = utterance.trim();
      if (!clean) return;

      if (cameraPreset === 'meeting') {
        submitMeetingPitch(clean);
        return;
      }

      if (activePhoneTarget) {
        if (!viaVoice && !sttFallbackTypingUnlocked) {
          setErrorBanner('Phone calls are Voice Mode Only! Tap the mic icon to talk.');
          return;
        }
        queryNpc(activePhoneTarget.id, 'phone', clean, undefined, activePhoneTarget.label);
        return;
      }

      let targetChar: CharacterId = 'manager';
      const addressed = clean.match(/^(?:(?:hi|hello|hey|oi)[,!\s]+)?(boss\b|richard\b|elena\b|manager\b)/i)?.[1].toLowerCase();
      if (addressed) {
        targetChar = addressed === 'boss' || addressed === 'richard' ? 'boss' : 'manager';
        selectedColleagueRef.current = targetChar;
      } else if (selectedColleagueRef.current) {
        targetChar = selectedColleagueRef.current;
      } else if (activeSpeaker && activeSpeaker.channel === 'desk') {
        targetChar = activeSpeaker.id;
      } else if (directives.boss.location === 'desk') {
        targetChar = 'boss';
      } else if (directives.customer_cafe.location === 'visitor_chair') {
        targetChar = 'customer_cafe';
      } else if (directives.customer_handicraft.location === 'visitor_chair') {
        targetChar = 'customer_handicraft';
      } else if (directives.mock_sales.location === 'desk') {
        targetChar = 'mock_sales';
      }

      const waited =
        visitorWaitRef.current.id === targetChar
          ? Math.max(0, memoryRef.current.elapsedSeconds - visitorWaitRef.current.sinceSec)
          : 0;
      queryNpc(targetChar, 'desk', clean, undefined, undefined, waited);
    },
    [cameraPreset, activePhoneTarget, sttFallbackTypingUnlocked, activeSpeaker, directives, queryNpc, submitMeetingPitch]
  );

  // Toggle Speech-to-Text mic (Web Speech API + looser getUserMedia/MediaRecorder fallback)
  const handleToggleMic = useCallback(() => {
    if (isListening) {
      voiceEngine.stopListening(true);
      setIsListening(false);
      return;
    }

    cancelDialogue();
    setErrorBanner(null);
    setInterimSpeech('');
    setIsTranscribing(false);

    const started = voiceEngine.startListening({
      continuous: cameraPreset === 'meeting',
      onInterim: (text) => setInterimSpeech(text),
      onModeChange: (mode) => {
        setIsTranscribing(mode === 'transcribing');
      },
      onFinal: (finalText) => {
        setInterimSpeech('');
        setIsListening(false);
        setIsTranscribing(false);
        handleStudentSpeech(finalText, true);
      },
      onNotice: (msg) => {
        showToast(msg);
      },
      onError: (reason) => {
        setIsListening(false);
        setIsTranscribing(false);
        setInterimSpeech('');
        if (activePhoneTarget) {
          setSttFallbackTypingUnlocked(true);
        }
        setErrorBanner(reason);
      },
      onEnd: () => {
        setIsListening(false);
        setIsTranscribing(false);
      },
    });
    if (started) {
      setIsListening(true);
    }
  }, [isListening, cameraPreset, activePhoneTarget, handleStudentSpeech, cancelDialogue, showToast]);

  // Pure Manual Phone Dialing (supports Desk Phone & Holdable Android Phone across all 50 leads + Agency!)
  const handlePlaceCall = useCallback(
    (rawNumber: string, explicitLead?: LeadRecord, openDeskPhone = true) => {
      const normalized = rawNumber.replace(/\s+/g, '');
      if (!normalized) return;

      cancelDialogue();
      setLastDialedNumber(rawNumber.trim());
      if (openDeskPhone) {
        setPhoneOpen(true);
        setCameraPreset('phone');
      }
      setActivePcId(null);
      setHandbookOpen(false);
      setSttFallbackTypingUnlocked(false);
      setErrorBanner(null);
      voiceEngine.playPhoneRing();

      if (normalized === AGENCY_PHONE_NUMBER || normalized === '5550100') {
        setActivePhoneTarget({ id: 'agency', label: 'Apex Agency (555-0100)' });
        window.setTimeout(() => {
          voiceEngine.playPhoneConnectClick(false);
          queryNpc('agency', 'phone', '', 'incoming_call_pickup', 'Agency Rep Sarah (Apex Agency)');
        }, 700);
        return;
      }

      const matchedLead =
        explicitLead ||
        memoryRef.current.leads.find(
          (l) => l.phone === normalized || l.phone.replace(/-/g, '') === normalized
        );

      if (!matchedLead) {
        setErrorBanner(`No line connected for ${rawNumber}. Check your Handbook or Laptop Directory.`);
        return;
      }

      const label = `#${String(matchedLead.index).padStart(2, '0')} ${matchedLead.name} (${matchedLead.business})`;

      // 1) Silent / no-answer lead (part of the 47 non-applicable numbers)
      if (matchedLead.kind === 'silent') {
        setActivePhoneTarget({ id: matchedLead.id, label });
        setMemory((prev) => ({
          ...prev,
          leads: prev.leads.map((l) =>
            l.id === matchedLead.id ? { ...l, status: 'no_answer' } : l
          ),
        }));
        window.setTimeout(() => {
          voiceEngine.playPhoneConnectClick(false);
          setActiveSpeaker({
            id: matchedLead.id,
            name: label,
            roleLabel: 'Phone',
            channel: 'phone',
            emotion: 'neutral',
            lastSpokenText: '... (Dead silence on the line. Nobody is talking at all.)',
            isSpeaking: false,
          });
          window.setTimeout(() => {
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
          }, 2600);
        }, 750);
        return;
      }

      // 2) Instant hilarious rejector lead (part of the 47 non-applicable numbers)
      if (matchedLead.kind === 'rejector') {
        setActivePhoneTarget({ id: matchedLead.id, label });
        window.setTimeout(() => {
          voiceEngine.playPhoneConnectClick(false);
          playNpcReply(
            matchedLead.id,
            'phone',
            {
              audioId: matchedLead.id,
              spokenResponse:
                matchedLead.quickExcuse ||
                'Sorry wrong number, super busy right now—bye!',
              action: 'hang_up',
              emotion: 'impatient',
              leadOutcome: 'rejected',
            },
            label
          );
        }, 700);
        return;
      }

      // 3) Real Buyer Leads (#29 Bakery, #37 Cafe, #44 Harsh RM 5,000 Furniture Boss!)
      setMemory((prev) => ({
        ...prev,
        leads: prev.leads.map((l) =>
          l.id === matchedLead.id && l.status === 'uncontacted'
            ? { ...l, status: 'called' }
            : l
        ),
      }));
      setActivePhoneTarget({ id: matchedLead.id, label });
      window.setTimeout(() => {
        voiceEngine.playPhoneConnectClick(false);
        queryNpc(matchedLead.id, 'phone', '', 'cold_call_pickup', label);
      }, 700);
    },
    [cancelDialogue, playNpcReply, queryNpc]
  );

  // Clicking 3D interactive objects in the scene
  const handleSelect3DObject = useCallback(
    (target: SceneInteractTarget) => {
      if (target === 'pc_desk') {
        setPhoneOpen(false);
        setHandbookOpen(false);
        setPcPoweredOn((prev) => ({ ...prev, desk: true }));
        if (cameraPreset !== 'meeting') {
          setCameraPreset('pc');
        }
        setActivePcId('desk');
        return;
      }
      if (target === 'pc_colleague') {
        setPhoneOpen(false);
        setHandbookOpen(false);
        setPcPoweredOn((prev) => ({ ...prev, colleague: true }));
        setActivePcId('colleague');
        return;
      }
      if (target === 'desk_dock') {
        if (memoryRef.current.laptopState === 'carrying') {
          handlePutLaptopOnDesk();
        }
        return;
      }
      if (target === 'meeting_hdmi') {
        handlePlugLaptopIntoHdmi();
        return;
      }
      if (target === 'handbook') {
        setPhoneOpen(false);
        setActivePcId(null);
        setMemory((prev) => ({ ...prev, handbookOpened: true }));
        setHandbookOpen(true);
        return;
      }
      if (target === 'phone') {
        setActivePcId(null);
        setHandbookOpen(false);
        setCameraPreset('phone');
        setPhoneOpen(true);
        return;
      }
      if (target === 'mobile_phone') {
        setActivePcId(null);
        setHandbookOpen(false);
        setAndroidOpen((v) => !v);
        return;
      }
      if (target === 'meeting') {
        handleEnterMeeting();
        return;
      }

      // Clicked a 3D character -> focus & talk to them
      selectedColleagueRef.current = target;
      setActivePcId(null);
      setPhoneOpen(false);
      setHandbookOpen(false);
      setCameraPreset('visitor');
      if (target === 'boss' && directives.boss.location === 'office') {
        patchDirective('boss', { location: 'desk', action: 'walk_to_desk' });
      } else if (target === 'manager' && directives.manager.location === 'standby') {
        patchDirective('manager', { location: 'desk', action: 'walk_to_desk' });
      } else if (target === 'mock_sales' && directives.mock_sales.location === 'standby') {
        patchDirective('mock_sales', { location: 'desk', action: 'walk_to_desk' });
      }
      const waited =
        visitorWaitRef.current.id === target
          ? Math.max(0, memoryRef.current.elapsedSeconds - visitorWaitRef.current.sinceSec)
          : 0;
      queryNpc(target, 'desk', '', 'player_clicked_character', undefined, waited);
    },
    [
      cameraPreset,
      directives,
      handleEnterMeeting,
      handlePlugLaptopIntoHdmi,
      handlePutLaptopOnDesk,
      patchDirective,
      queryNpc,
    ]
  );

  // Ask confirmation before finalizing score
  const requestFinalizeScore = useCallback(() => {
    setFinalizeConfirmOpen(true);
  }, []);

  // Confirmed End-of-Day Evaluation
  const handleConfirmFinalize = useCallback(async () => {
    setFinalizeConfirmOpen(false);
    cancelDialogue();
    voiceEngine.stopListening();
    setIsListening(false);
    setActivePcId(null);
    setPhoneOpen(false);
    setAndroidOpen(false);
    setHandbookOpen(false);
    setNotesPanelOpen(false);
    setManualOpen(false);
    setIsTranscribing(false);
    setPhase('evaluating');
    setErrorBanner(null);

    try {
      const res = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memory: memoryRef.current }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate score.');
      }
      setEvaluationReport(data as EvaluationReport);
      setPhase('report');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Score failed.');
      setPhase('office');
    }
  }, [cancelDialogue]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      dialogueTurns.cancel();
      voiceEngine.dispose();
    };
  }, [dialogueTurns]);

  // =========================================================================
  // SCREEN ROUTING
  // =========================================================================
  if (phase === 'report' && evaluationReport) {
    return (
      <EvaluationReportView
        role={memory.role}
        report={evaluationReport}
        onTryOtherRole={startRole}
        onReplay={() => startRole(memory.role)}
      />
    );
  }

  return (
    <div
      data-state={phase}
      data-role={memory.role}
      data-view={viewMode}
      data-laptop={memory.laptopState}
      className="relative w-screen h-screen overflow-hidden bg-stone-200 select-none"
    >
      {/* 100% Full-Viewport 3D Office Canvas (Visible behind semi-transparent start screen too!) */}
      <OfficeViewport
        role={memory.role}
        cameraPreset={cameraPreset}
        viewMode={viewMode}
        controlsLocked={phase !== 'office' || controlsLocked}
        characterDirectives={directives}
        phoneActive={Boolean(activePhoneTarget)}
        slides={meetingSlides}
        activeSlideIndex={memory.activeSlideIndex}
        deskPcScreen={deskPcScreen}
        sidePcScreen={sidePcScreen}
        laptopState={memory.laptopState}
        onSelectObject={handleSelect3DObject}
        onWalkIntoMeeting={handleEnterMeeting}
      />

      {/* Semi-Transparent Start Screen Overlay ("CAREER SIM" + 2 Buttons) */}
      {phase === 'select' && <CareerSelect onSelectRole={startRole} />}

      {/* Minimal Top-Right Controls: Manual (?) + 1st/3rd View + End Day */}
      {phase === 'office' && (
        <header className="fixed top-4 right-4 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            aria-label="Controls Manual"
            aria-expanded={manualOpen}
            title="Controls Manual (?)"
            className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer transition-colors ${
              manualOpen
                ? 'bg-amber-400 border-amber-200 text-stone-950'
                : 'bg-stone-900/80 hover:bg-stone-900 border-white/15 text-stone-100'
            }`}
          >
            <HelpCircle className={`w-3.5 h-3.5 ${manualOpen ? 'text-stone-950' : 'text-sky-300'}`} />
            <span>?</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'first' ? 'third' : 'first'))}
            aria-label="Switch 1st or 3rd person view"
            title="Switch 1st / 3rd Person (Key V)"
            className="px-3.5 py-2 rounded-lg bg-stone-900/80 hover:bg-stone-900 border border-white/15 text-stone-100 text-xs font-medium flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-amber-400" />
            <span>{viewMode === 'first' ? '1st View' : '3rd View'}</span>
          </button>

          <button
            type="button"
            onClick={requestFinalizeScore}
            className="px-3.5 py-2 rounded-lg bg-stone-900/85 hover:bg-stone-900 border border-white/20 text-stone-100 text-xs font-semibold shadow-lg whitespace-nowrap cursor-pointer"
          >
            End Day
          </button>
        </header>
      )}

      {/* Subtle Held-Laptop Indicator when Carrying Laptop (in 1st & 3rd person!) */}
      {phase === 'office' && memory.laptopState === 'carrying' && !pcOpen && (
        <div className="fixed top-4 left-4 z-30 bg-stone-900/88 border border-sky-400/50 text-sky-100 rounded-xl px-3.5 py-2 shadow-xl flex items-center gap-2.5 text-xs">
          <Laptop className="w-4 h-4 text-sky-400 shrink-0" />
          <span>
            Carrying Laptop ·{' '}
            {cameraPreset === 'meeting'
              ? 'Click HDMI Cable on table'
              : 'Walk to Meeting Room (left glass door)'}
          </span>
          {cameraPreset !== 'meeting' && (
            <button
              type="button"
              onClick={handlePutLaptopOnDesk}
              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-semibold cursor-pointer"
            >
              Put on Desk
            </button>
          )}
        </div>
      )}

      {/* Live Captions Banner for ALL NPC Responses */}
      {activeSpeaker && !pcOpen && (
        <div
          aria-live="polite"
          data-testid="live-caption-bar"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-30 w-[min(90vw,640px)] bg-stone-950/78 text-stone-100 rounded-xl border border-white/15 px-4 py-2.5 shadow-xl space-y-1"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {activeSpeaker.isSpeaking ? (
                <div className="flex items-end gap-0.5 h-3.5 shrink-0" aria-label="Speaking audio">
                  <span className="w-0.5 h-2.5 bg-amber-400 voice-bar" />
                  <span className="w-0.5 h-3.5 bg-amber-400 voice-bar [animation-delay:0.15s]" />
                  <span className="w-0.5 h-2 bg-amber-400 voice-bar [animation-delay:0.3s]" />
                </div>
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              )}
              <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                {activeSpeaker.name}
              </span>
              {activeSpeaker.voiceSource && (
                <span className="text-xs text-stone-300">
                  {activeSpeaker.voiceSource === 'elevenlabs' ? 'ElevenLabs' : activeSpeaker.voiceSource === 'browser' ? 'Browser voice' : 'Captions only'}
                </span>
              )}
            </div>

            <button
              type="button"
              aria-label="Repeat audio"
              title="Repeat audio"
              disabled={!activeSpeaker.audioId && !activeSpeaker.isSpeaking && activeSpeaker.lastSpokenText.startsWith('... (Dead silence')}
              onClick={() => speakNpcLine(activeSpeaker)}
              className="p-1 rounded hover:bg-white/10 text-stone-300 hover:text-white cursor-pointer shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeSpeaker.lastSpokenText && (
            <p className="text-sm text-stone-100 leading-relaxed select-text">
              {activeSpeaker.lastSpokenText}
            </p>
          )}
        </div>
      )}

      {/* Brief Action Toast */}
      {toastNotice && !pcOpen && (
        <div
          role="status"
          className="fixed top-16 left-4 z-40 max-w-sm bg-emerald-950/92 border border-emerald-500/50 text-emerald-100 rounded-lg px-3.5 py-2 text-xs shadow-xl"
        >
          {toastNotice}
        </div>
      )}

      {/* Compact Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="fixed top-16 right-4 z-50 max-w-sm bg-red-950/92 border border-red-700 text-red-100 rounded-lg px-3.5 py-2.5 text-xs shadow-xl flex items-center justify-between gap-3"
        >
          <span>{errorBanner}</span>
          <button
            type="button"
            aria-label="Close alert"
            onClick={() => setErrorBanner(null)}
            className="text-red-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Quick Notes Drawer (Synced directly with notes.txt inside PC OS Notepad & Android Notes!) */}
      {notesPanelOpen && !pcOpen && (
        <aside
          aria-label="Notes"
          className={`fixed z-40 bg-stone-950/92 text-stone-100 rounded-2xl border border-white/20 shadow-2xl p-4 space-y-2.5 ${
            cameraPreset === 'meeting'
              ? 'bottom-40 right-4 sm:right-5 w-[min(92vw,420px)]'
              : 'bottom-20 left-1/2 -translate-x-1/2 w-[min(92vw,520px)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-stone-100">notes.txt</span>
              <span className="text-[11px] text-stone-400">Synced with Laptop &amp; Android Phone</span>
            </div>
            <button
              type="button"
              aria-label="Close notes"
              onClick={() => setNotesPanelOpen(false)}
              className="text-stone-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            aria-label="Your notes"
            rows={5}
            value={memory.notes}
            onChange={(e) => setMemory((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Jot down anything here—it saves straight to notes.txt on your Laptop & Phone..."
            className="w-full rounded-xl bg-stone-900/90 border border-white/15 p-3 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-400/70 resize-none select-text"
          />
        </aside>
      )}

      {/* Holdable Android Smartphone OS Overlay */}
      {phase === 'office' && androidOpen && !pcOpen && (
        <AndroidPhone
          memory={memory}
          activeCallLabel={activePhoneTarget?.label || null}
          isCallerSpeaking={Boolean(activeSpeaker?.channel === 'phone' && activeSpeaker.isSpeaking)}
          onPlaceCall={(num) => handlePlaceCall(num, undefined, false)}
          onHangUp={() => {
            cancelDialogue();
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
            setSttFallbackTypingUnlocked(false);
            setActiveSpeaker(null);
          }}
          onUpdateNotes={(notes) => setMemory((prev) => ({ ...prev, notes }))}
          onClose={() => setAndroidOpen(false)}
        />
      )}

      {/* Realistic Physical Desk Phone Overlay (Pure Manual Input — NO Shortcut Buttons!) */}
      {phoneOpen && !pcOpen && cameraPreset !== 'meeting' && (
        <DeskPhoneHUD
          dialedNumber={dialedNumber}
          onDialInput={(digit) => {
            voiceEngine.playDtmfTone(digit);
            setDialedNumber((prev) => (prev.length < 15 ? prev + digit : prev));
          }}
          onSetDialedNumber={(val) => setDialedNumber(val)}
          onBackspace={() => setDialedNumber((prev) => prev.slice(0, -1))}
          onClearDigit={() => setDialedNumber('')}
          onPlaceCall={(num) => handlePlaceCall(num, undefined, true)}
          onHangUp={() => {
            cancelDialogue();
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
            setSttFallbackTypingUnlocked(false);
            setActiveSpeaker(null);
          }}
          onClose={() => {
            setPhoneOpen(false);
            setCameraPreset('desk');
          }}
          activeCallLabel={activePhoneTarget?.label || null}
          isCallerSpeaking={Boolean(activeSpeaker?.channel === 'phone' && activeSpeaker.isSpeaking)}
          lastDialedNumber={lastDialedNumber}
        />
      )}

      {/* Simple Semi-Transparent Bottom Input Bar + Notes + Hold Android Phone */}
      {phase === 'office' && cameraPreset !== 'meeting' && !pcOpen && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,660px)] flex flex-col gap-1.5">
          {isOnPhoneCall && (
            <div
              role="status"
              data-testid="voice-only-call-banner"
              className="mx-auto px-3.5 py-1 rounded-full bg-amber-500/95 text-stone-950 text-xs font-bold flex items-center gap-1.5 shadow-lg"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>
                {sttFallbackTypingUnlocked
                  ? 'Phone Call Active — Voice Mode preferred (typing unlocked as fallback).'
                  : 'Phone Call Active — Must use Voice Mode! Tap the mic button to speak (typing is disabled).'}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const typingLocked = isOnPhoneCall && !sttFallbackTypingUnlocked;
                if (typingLocked || !typedInput.trim()) return;
                const text = typedInput.trim();
                voiceEngine.stopListening();
                setIsListening(false);
                setIsTranscribing(false);
                setInterimSpeech('');
                setTypedInput('');
                handleStudentSpeech(text, false);
              }}
              className={`flex-1 flex items-center gap-1.5 rounded-full border-2 pl-4 pr-2 py-1.5 shadow-xl transition-colors ${
                isOnPhoneCall
                  ? 'bg-stone-950/80 border-amber-400/80'
                  : 'bg-stone-950/65 border-white/30 focus-within:border-white/60'
              }`}
            >
              <input
                type="text"
                aria-label="Say or type something"
                disabled={isOnPhoneCall && !sttFallbackTypingUnlocked}
                value={
                  isOnPhoneCall && !sttFallbackTypingUnlocked
                    ? isListening && interimSpeech
                      ? interimSpeech
                      : ''
                    : isListening && interimSpeech
                      ? interimSpeech
                      : typedInput
                }
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder={
                  isTranscribing
                    ? 'Transcribing your voice...'
                    : isListening
                      ? 'Listening... speak now (tap mic to stop)'
                      : isOnPhoneCall && !sttFallbackTypingUnlocked
                        ? 'Voice Mode Only on calls — tap mic to talk...'
                        : isOnPhoneCall
                          ? 'Type phone reply (mic fallback)...'
                          : isNpcThinking
                            ? 'Thinking...'
                            : 'Say or type something...'
                }
                className="flex-1 bg-transparent text-sm text-white placeholder:text-stone-300/75 focus:outline-none select-text disabled:cursor-not-allowed disabled:opacity-75"
              />

              <button
                type="button"
                onClick={handleToggleMic}
                disabled={isTranscribing && !isListening}
                aria-label={isListening ? 'Stop mic' : 'Use mic'}
                title={isListening ? 'Stop mic' : 'Speak with mic'}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-45 ${
                  isListening
                    ? 'bg-red-600 text-white'
                    : isOnPhoneCall
                      ? 'bg-amber-400 hover:bg-amber-300 text-stone-950 shadow'
                      : 'text-stone-100 hover:bg-white/15'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="submit"
                disabled={(isOnPhoneCall && !sttFallbackTypingUnlocked) || !typedInput.trim()}
                aria-label="Send message"
                title={isOnPhoneCall && !sttFallbackTypingUnlocked ? 'Typing disabled on phone calls' : 'Send'}
                className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-stone-900 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setNotesPanelOpen((v) => !v)}
              aria-label="Toggle notes"
              title="Notes (synced with Laptop notes.txt)"
              className={`h-12 px-3.5 rounded-full border-2 text-xs font-semibold flex items-center gap-1.5 shadow-xl shrink-0 cursor-pointer transition-colors ${
                notesPanelOpen
                  ? 'bg-amber-400 border-amber-200 text-stone-950'
                  : 'bg-stone-950/65 border-white/30 text-stone-100 hover:bg-stone-900/80'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Notes</span>
            </button>

            <button
              type="button"
              onClick={() => setAndroidOpen((v) => !v)}
              aria-label="Hold Android mobile phone"
              title="Hold your Android Mobile Phone"
              className={`h-12 px-3.5 rounded-full border-2 text-xs font-semibold flex items-center gap-1.5 shadow-xl shrink-0 cursor-pointer transition-colors ${
                androidOpen
                  ? 'bg-emerald-400 border-emerald-200 text-stone-950'
                  : 'bg-stone-950/65 border-white/30 text-stone-100 hover:bg-stone-900/80'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Phone</span>
            </button>
          </div>
        </div>
      )}

      {/* Meeting Room Live Presentation Overlay */}
      {cameraPreset === 'meeting' && !pcOpen && (
        <MeetingOverlay
          slides={meetingSlides}
          activeSlideIndex={memory.activeSlideIndex}
          laptopState={memory.laptopState}
          onPlugHdmi={handlePlugLaptopIntoHdmi}
          onUnplugLaptop={handleUnplugLaptopFromHdmi}
          onChangeSlide={(idx) =>
            setMemory((prev) => ({ ...prev, activeSlideIndex: idx }))
          }
          pitchStarted={memory.meetingStarted}
          onStartPitch={() => {
            setMemory((prev) => ({ ...prev, meetingStarted: true }));
            submitMeetingPitch('');
          }}
          isListening={isListening}
          isTranscribing={isTranscribing}
          onToggleMic={handleToggleMic}
          liveTranscriptPreview={interimSpeech}
          collectedWordsCount={collectedWordsCount}
          isProcessing={isNpcThinking}
          onSendTypedPitch={(text) => submitMeetingPitch(text)}
          notesOpen={notesPanelOpen}
          onToggleNotes={() => setNotesPanelOpen((v) => !v)}
          canGenerateResults={canGenerateResults}
          onGenerateResults={requestFinalizeScore}
          onReturnToDesk={() => {
            setCameraPreset('desk');
            patchDirective('boss', { location: 'office' });
            patchDirective('manager', { location: 'standby' });
          }}
        />
      )}

      {/* Controls Manual Modal (?) */}
      {phase === 'office' && manualOpen && (
        <ControlsManualModal onClose={() => setManualOpen(false)} />
      )}

      {/* Clickable 3D Handwritten Handbook Modal */}
      {handbookOpen && (
        <HandbookModal
          role={memory.role}
          tasks={tasks}
          onClose={() => setHandbookOpen(false)}
        />
      )}

      {/* Windows 11 Enterprise OS (Portable Work Laptop & Sales Alex Side PC) */}
      {activePcId && (
        <WindowsOS
          pcId={activePcId}
          memory={memory}
          laptopState={memory.laptopState}
          onUnlockPc={(pcId) =>
            setMemory((prev) => ({
              ...prev,
              pcUnlocked: { ...prev.pcUnlocked, [pcId]: true },
            }))
          }
          onLockPc={(pcId) =>
            setMemory((prev) => ({
              ...prev,
              pcUnlocked: { ...prev.pcUnlocked, [pcId]: false },
            }))
          }
          onClose={() => {
            setActivePcId(null);
            if (cameraPreset !== 'meeting') {
              setCameraPreset('desk');
            }
          }}
          onPickUpLaptop={handlePickUpLaptop}
          onActiveAppTitleChange={handleActiveAppTitleChange}
          onReadClientRequests={() =>
            setMemory((prev) => ({ ...prev, clientRequestsRead: true }))
          }
          onUpdateNotes={(notes) => setMemory((prev) => ({ ...prev, notes }))}
          onAddCrmEntry={(entry: CrmEntry) =>
            setMemory((prev) => ({
              ...prev,
              crmEntries: [entry, ...prev.crmEntries],
            }))
          }
          onUpdateCrmEntry={(id, patch) =>
            setMemory((prev) => ({
              ...prev,
              crmEntries: prev.crmEntries.map((c) =>
                c.id === id ? { ...c, ...patch } : c
              ),
            }))
          }
          onUpdateSalesSummary={(text, submit) =>
            setMemory((prev) => ({
              ...prev,
              salesSummaryReport: text,
              salesReportSubmitted: submit ? true : prev.salesReportSubmitted,
            }))
          }
          onUpdateTechSpec={(patch) =>
            setMemory((prev) => ({
              ...prev,
              techSpec: { ...prev.techSpec, ...patch },
            }))
          }
          onQuickDial={(num) => {
            setDialedNumber(num);
            handlePlaceCall(num, undefined, true);
          }}
        />
      )}

      {/* Finalize Score Confirmation Modal */}
      {finalizeConfirmOpen && (
        <div
          role="dialog"
          aria-label="Finalize score confirmation"
          className="fixed inset-0 z-50 bg-stone-950/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 text-stone-100 rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-white">Finalize Score?</h2>
            </div>
            <p className="text-sm text-stone-200 leading-relaxed">
              If you choose to finalize score, this session will end and you have to start a new simulation!
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFinalizeConfirmOpen(false)}
                className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
              >
                Keep Working
              </button>
              <button
                type="button"
                onClick={handleConfirmFinalize}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
              >
                Finalize Score
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Evaluating Spinner Modal */}
      {phase === 'evaluating' && (
        <div
          role="dialog"
          aria-label="Calculating score"
          className="fixed inset-0 z-50 bg-stone-950/80 flex items-center justify-center p-6"
        >
          <div className="bg-stone-900 border border-stone-700 text-stone-100 rounded-xl px-8 py-6 text-center space-y-2 shadow-2xl">
            <p className="text-sm font-semibold">Calculating Your Score...</p>
            <p className="text-xs text-stone-400">
              Checking your notes, laptop work, calls, and pitch.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
