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
  Settings,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import { voiceEngine } from './audio/voiceEngine';
import { AndroidPhone } from './components/AndroidPhone';
import { CareerSelect } from './components/CareerSelect';
import { DoctorSimulation } from './doctor/DoctorSimulation';
import { DeskPhoneHUD } from './components/DeskPhoneHUD';
import { EvaluationReportView } from './components/EvaluationReportView';
import { LearningJournal } from './components/LearningJournal';
import { LEARN_CARDS, trackMemoryChange } from './logic/simulationEvents';
import { SessionScope } from './logic/sessionScope';
import { PauseMenu } from './components/PauseMenu';
import { fallbackNpc, fallbackMeeting, deterministicEvaluation } from './logic/fallbacks';
import { ControlsManualModal } from './components/ControlsManualModal';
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
import { getActiveObjective } from './logic/objectives';
import { INTERACTION_RANGE_M, walkCloserHint } from './logic/interactionRules';
import { recoveryDeskSpace } from './scene/workplace';
import { WALK_CLOSER, selectConversationTarget, type ConversationSpace } from './logic/conversationRouting';
import { CHARACTER_APPEARANCES } from './scene/characterBuilder';
import {
  OfficeViewport,
  type OfficeWorldApi,
  type ReachTarget,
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
    // Sales customers walk in only after a good call. Product Analyst clients wait in the lounge.
    customer_handicraft: {
      location: role === 'analyst' ? 'standby' : 'hidden',
      action: 'stay',
      emotion: 'neutral',
      isSpeaking: false,
    },
    customer_cafe: {
      location: role === 'analyst' ? 'standby' : 'hidden',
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
  // Support ?autostart=1&role=sales|analyst|doctor for direct entry
  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return { autostart: false, role: 'sales' as RoleType, startDoctor: false };
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const rawRole = params.get('role');
    const startDoctor = autostart && rawRole === 'doctor';
    const roleParam = rawRole === 'analyst' ? 'analyst' : 'sales';
    return { autostart, role: roleParam as RoleType, startDoctor };
  }, []);

  const [phase, setPhase] = useState<'select' | 'office' | 'doctor' | 'evaluating' | 'report'>(
    initialQuery.startDoctor ? 'doctor' : initialQuery.autostart ? 'office' : 'select'
  );
  const [memory, setMemoryState] = useState<SimulationMemory>(() =>
    createInitialMemory(initialQuery.role)
  );
  const memoryRef = useRef(memory);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const setMemory = useCallback((update: SimulationMemory | ((prev: SimulationMemory) => SimulationMemory)) => {
    if (pausedRef.current) return;
    const prev = memoryRef.current;
    const next = trackMemoryChange(prev, typeof update === 'function' ? update(prev) : update);
    memoryRef.current = next;
    setMemoryState(next);
  }, []);
  const sessionScope = useMemo(() => new SessionScope(), []);
  const callScope = useMemo(() => new SessionScope(), []);
  const [sessionKey, setSessionKey] = useState(0);
  const [typedCalls, setTypedCalls] = useState(true);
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
  // HDMI cable: one end always stays in the meeting-room hub. The player can hold the other end.
  const [hdmiHeld, setHdmiHeld] = useState(false);
  // Read by click handlers, which can run a frame before the scene picks up the new callbacks.
  const hdmiHeldRef = useRef(false);
  hdmiHeldRef.current = hdmiHeld;
  // Laptop set down on the meeting table but not plugged in yet. Frontend-only: memory.laptopState
  // stays 'carrying' (the API's enum) until the cable goes in.
  const [laptopPlaced, setLaptopPlaced] = useState(false);
  const laptopPlacedRef = useRef(false);
  laptopPlacedRef.current = laptopPlaced;
  // The smartphone starts on the desk; picking it up puts it in your pocket.
  const [smartphoneHeld, setSmartphoneHeld] = useState(false);
  const worldRef = useRef<OfficeWorldApi | null>(null);

  const [directives, setDirectives] = useState<Record<SceneCharacterId, SceneCharacterDirective>>(() =>
    createInitialDirectives(initialQuery.role)
  );
  const [activeSpeaker, setActiveSpeaker] = useState<ActiveSpeakerState | null>(null);

  // Desk & Mobile Phone State
  const [dialedNumber, setDialedNumber] = useState('');
  const [lastDialedNumber, setLastDialedNumber] = useState('');
  const [activePhoneTarget, setActivePhoneTargetState] = useState<{
    id: CharacterId;
    label: string;
  } | null>(null);
  const activePhoneRef = useRef(activePhoneTarget);
  const setActivePhoneTarget = useCallback((target: typeof activePhoneTarget) => {
    if (target) voiceEngine.stopSpeaking();
    callScope.reset();
    activePhoneRef.current = target;
    setActivePhoneTargetState(target);
    setIsNpcThinking(false);
  }, [callScope]);

  // Voice + Text Input Bar
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [isNpcThinking, setIsNpcThinking] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Meeting & Evaluation State
  const [meetingSpeakerTurn, setMeetingSpeakerTurn] = useState<'boss' | 'manager'>('boss');
  const [evaluationReport, setEvaluationReport] = useState<EvaluationReport | null>(null);

  const firedEventsRef = useRef<Set<string>>(new Set());
  const staffVisits = useRef(new Map<SceneCharacterId, { trigger: string; returnTo?: 'office' | 'meeting'; spokenAt?: number }>());
  const toastTimerRef = useRef<number | null>(null);

  // Dynamic visitor patience tracking (if a walk-in waits too long, they get angry!)
  const visitorWaitRef = useRef<{
    id: 'customer_handicraft' | 'customer_cafe' | null;
    sinceSec: number;
    warned: boolean;
  }>({ id: null, sinceSec: 0, warned: false });

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    if (toastTimerRef.current) sessionScope.cancel(toastTimerRef.current);
    toastTimerRef.current = sessionScope.later(() => setToastNotice(null), 3400);
  }, [sessionScope]);

  const pauseShift = useCallback(() => {
    if (pausedRef.current) return;
    pausedRef.current = true;
    sessionScope.pause();
    callScope.pause();
    voiceEngine.setPaused(true);
    setIsListening(false);
    setIsTranscribing(false);
    setInterimSpeech('');
    setIsNpcThinking(false);
    setActiveSpeaker(previous => previous ? { ...previous, isSpeaking: false } : null);
    setDirectives(previous => Object.fromEntries(Object.entries(previous).map(([id, directive]) =>
      [id, { ...directive, isSpeaking: false }])) as typeof previous);
    setPaused(true);
  }, [sessionScope, callScope]);
  const resumeShift = useCallback(() => {
    sessionScope.resume();
    callScope.resume();
    voiceEngine.setPaused(false);
    pausedRef.current = false;
    setPaused(false);
  }, [sessionScope, callScope]);

  // True when the player stands within reach of a device (or the 3D scene is unavailable).
  const ensureInReach = useCallback(
    (target: ReachTarget, label: string) => {
      const distance = worldRef.current?.distanceTo(target) ?? 0;
      if (distance <= INTERACTION_RANGE_M) return true;
      showToast(walkCloserHint(label, distance));
      return false;
    },
    [showToast]
  );

  const tasks = useMemo(() => evaluateTaskProgress(memory), [memory]);
  const meetingSlides = useMemo(() => getMeetingSlideDeck(memory), [memory]);
  const canGenerateResults = isResultsRecommended(memory);
  const pcOpen = activePcId !== null;
  const board = useMemo(() => memory.role === 'sales' ? [
    { heading: 'Call list', line: (memory.agencyDirectoryUnlocked ? 50 : 25) + ' contacts' },
    { heading: 'Reached out', line: memory.leads.filter(l => l.status !== 'uncontacted').length + ' dialled' },
    { heading: 'Pipeline', line: memory.crmEntries.length + ' entries in CRM' },
  ] : [
    { heading: 'Client requests', line: memory.clientRequestsRead ? 'Files reviewed' : 'Review the handover' },
    { heading: 'Build plan', line: memory.techSpec.proposedSolution.trim() ? 'Solution drafted' : 'Scope the work' },
    { heading: 'Review', line: memory.meetingStarted ? 'Meeting underway' : 'Prepare the pitch' },
  ], [memory.role, memory.agencyDirectoryUnlocked, memory.leads, memory.crmEntries.length,
    memory.clientRequestsRead, memory.techSpec.proposedSolution, memory.meetingStarted]);
  const hdmiStage = memory.laptopState === 'meeting_table' ? 'connected' : hdmiHeld ? 'held' : 'loose';
  const visitorAtDesk = (['customer_handicraft', 'customer_cafe'] as const).find(
    (id) => directives[id].location === 'visitor_chair'
  ) ?? null;
  const objective = useMemo(
    () => getActiveObjective({ memory, hdmiStage, visitorAtDesk, laptopPlaced }),
    [memory, hdmiStage, visitorAtDesk, laptopPlaced]
  );
  const controlsLocked = paused || phase !== 'office' || pcOpen || phoneOpen || androidOpen || handbookOpen || notesPanelOpen || manualOpen || finalizeConfirmOpen;
  const isOnPhoneCall = activePhoneTarget !== null;
  const voiceOnlyCall = isOnPhoneCall && !typedCalls;
  const pendingLearnCardId = memory.learnCardIds.find(id => !memory.dismissedLearnCardIds.includes(id));
  const pendingLearnCard = pendingLearnCardId ? LEARN_CARDS[pendingLearnCardId as keyof typeof LEARN_CARDS] : null;
  useEffect(() => {
    const event = memory.eventLog.at(-1);
    if (event && phase === 'office') showToast(event.npcLine);
  }, [memory.eventLog.length, phase, showToast]);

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

  // Escape closes the top device first, then pauses; menu buttons remain outside the inert game.
  useEffect(() => {
    if (phase !== 'office') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.repeat) {
        if (
          pausedRef.current ||
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        ) {
          return;
        }
        e.preventDefault();
        setManualOpen((v) => !v);
        return;
      }
      if (e.key !== 'Escape' || e.repeat) return;
      if (pausedRef.current) resumeShift();
      else if (finalizeConfirmOpen) setFinalizeConfirmOpen(false);
      else if (activePcId) { setActivePcId(null); if (cameraPreset !== 'meeting') setCameraPreset('desk'); }
      else if (manualOpen) setManualOpen(false);
      else if (handbookOpen) setHandbookOpen(false);
      else if (notesPanelOpen) setNotesPanelOpen(false);
      else if (androidOpen) setAndroidOpen(false);
      else if (phoneOpen) { setPhoneOpen(false); setCameraPreset('desk'); }
      else pauseShift();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, activePcId, cameraPreset, finalizeConfirmOpen, manualOpen, handbookOpen, notesPanelOpen, androidOpen, phoneOpen, pauseShift, resumeShift]);

  // Press V to toggle 1st / 3rd person view when walking in office
  useEffect(() => {
    if (phase !== 'office') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        controlsLocked ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'KeyV') {
        setViewMode((prev) => (prev === 'first' ? 'third' : 'first'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, controlsLocked]);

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
          ? 'Auntie Mei Lin is on her way to the office.'
          : 'Marcus is rushing over to the office.'
      );

      sessionScope.later(() => {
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
    [patchDirective, showToast, sessionScope]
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

  // Speak NPC response with live captions and 3D character animation
  const playNpcReply = useCallback(
    (
      characterId: CharacterId,
      channel: 'desk' | 'phone' | 'meeting',
      payload: NpcResponsePayload,
      labelOverride?: string
    ) => {
      const sessionToken = sessionScope.token();
      const callToken = callScope.token();
      const sceneChar = (['boss', 'manager', 'customer_handicraft', 'customer_cafe', 'mock_sales'] as const).includes(
        characterId as SceneCharacterId
      )
        ? (characterId as SceneCharacterId)
        : null;
      voiceEngine.stopSpeaking();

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
        showToast('Batch 2 is in. Numbers #26 to #50 are now in your laptop phone list.');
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
          // One visitor chair: whoever was sitting there goes back to the lounge (Product) or leaves (Sales).
          const otherVisitor = sceneChar === 'customer_handicraft' ? 'customer_cafe'
            : sceneChar === 'customer_cafe' ? 'customer_handicraft' : null;
          const freeChair = nextLocation === 'visitor_chair' && otherVisitor && prev[otherVisitor].location === 'visitor_chair'
            ? { [otherVisitor]: { ...prev[otherVisitor], location: memoryRef.current.role === 'analyst' ? 'standby' as const : 'hidden' as const } }
            : {};
          return {
            ...prev,
            ...freeChair,
            [sceneChar]: {
              ...curr,
              location: nextLocation,
              action: payload.action,
              emotion: payload.emotion,
              isSpeaking: true,
            },
          };
        });
      }

      setActiveSpeaker({
        id: characterId,
        name: speakerName,
        roleLabel,
        channel,
        emotion: payload.emotion,
        lastSpokenText: payload.spokenResponse,
        audioId: payload.audioId,
        isSpeaking: true,
      });

      const updateSpeaking = (speaking: boolean) => {
        if (!sessionScope.isCurrent(sessionToken) || (channel === 'phone' && !callScope.isCurrent(callToken))) return;
        if (sceneChar) patchDirective(sceneChar, { isSpeaking: speaking });
        setActiveSpeaker(prev => prev?.id === characterId ? { ...prev, isSpeaking: speaking } : prev);
      };
      voiceEngine.speakAsCharacter(characterId, payload.spokenResponse, {
        audioId: payload.audioId,
        isPhone: channel === 'phone',
        onStart: () => updateSpeaking(true),
        onInterrupt: () => updateSpeaking(false),
        onEnd: () => {
          if (!sessionScope.isCurrent(sessionToken) || (channel === 'phone' && !callScope.isCurrent(callToken))) return;
          updateSpeaking(false);
          if (channel === 'phone' && payload.action === 'hang_up') {
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
          }
        },
      });
    },
    [patchDirective, showToast, triggerConvincedWalkIn, sessionScope, callScope, setActivePhoneTarget]
  );

  // Call backend AI NPC endpoint
  const queryNpc = useCallback(
    async (
      characterId: CharacterId | null,
      channel: 'desk' | 'phone',
      userMessage: string,
      triggerEvent?: string,
      labelOverride?: string,
      visitorWaitSeconds = 0,
      space?: ConversationSpace
    ) => {
      if (pausedRef.current) return;
      if (channel === 'desk' && activePhoneRef.current) return;
      const sessionToken = sessionScope.token();
      const callToken = callScope.token();
      const isCurrent = () => sessionScope.isCurrent(sessionToken) && callScope.isCurrent(callToken)
        && (channel === 'phone' || !activePhoneRef.current);
      setErrorBanner(null);
      setIsNpcThinking(true);

      const timestamp = Date.now();
      const recordStudentTurn = (listener: CharacterId) => {
        if (!userMessage.trim()) return;
        // Student replied -> reset visitor wait anger clock!
        if (listener === visitorWaitRef.current.id) {
          visitorWaitRef.current.sinceSec = memoryRef.current.elapsedSeconds;
          visitorWaitRef.current.warned = false;
        }
        setMemory((prev) => ({
          ...prev,
          dialogueLog: [
            ...prev.dialogueLog,
            {
              id: `usr-${timestamp}`,
              speaker: 'student',
              speakerLabel: 'Student',
              channel,
              text: userMessage.trim(),
              timestamp,
              conversationWith: listener,
            },
          ],
        }));
      };

      try {
        const res = await (channel === 'phone' ? callScope : sessionScope).fetch('/api/npc/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            characterId: characterId ?? undefined,
            channel,
            userMessage,
            triggerEvent,
            visitorWaitSeconds,
            memory: memoryRef.current,
            // Player, NPC and wall positions for the backend routing layer (ConversationSpace).
            ...(space ? { space } : {}),
          }),
        });
        const data = await res.json();
        if (!isCurrent()) return;
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach AI colleague.');
        }
        const reply = data as NpcResponsePayload;
        if (reply.routing === 'walk_closer') {
          showToast(reply.spokenResponse || WALK_CLOSER);
          return;
        }
        const listener = reply.targetId ?? characterId;
        if (!listener) { showToast(WALK_CLOSER); return; }
        recordStudentTurn(listener);
        playNpcReply(listener, channel, reply, labelOverride);
        if (reply.fallback) showToast('AI is unavailable, so this reply is scripted.');
      } catch (err) {
        if (!isCurrent()) return;
        const listener = channel === 'desk' && space ? selectConversationTarget(space)?.id : characterId;
        if (!listener) { showToast(WALK_CLOSER); return; }
        recordStudentTurn(listener);
        playNpcReply(listener, channel, fallbackNpc(listener, userMessage, memoryRef.current, triggerEvent, visitorWaitSeconds), labelOverride);
        showToast('The server is unavailable, so this reply is scripted.');
      } finally {
        if (isCurrent()) setIsNpcThinking(false);
      }
    },
    [playNpcReply, showToast, sessionScope, callScope, setMemory]
  );

  queryNpcRef.current = queryNpc;

  // Start a new role session (Laptop starts on desk & OFF, user starts right in workspace)
  // Fresh session for a role. 'select' returns to the career chooser with the office behind it.
  const startRole = useCallback((role: RoleType, nextPhase: 'office' | 'select' = 'office') => {
    pausedRef.current = false;
    setPaused(false);
    voiceEngine.setPaused(false);
    sessionScope.reset();
    callScope.reset();
    voiceEngine.stopSpeaking();
    voiceEngine.stopListening();
    firedEventsRef.current = new Set();
    staffVisits.current.clear();
    visitorWaitRef.current = { id: null, sinceSec: 0, warned: false };
    const cleanMemory = createInitialMemory(role);
    memoryRef.current = cleanMemory;
    setMemoryState(cleanMemory);
    setSessionKey(key => key + 1);
    setIsNpcThinking(false);
    setIsListening(false);
    setIsTranscribing(false);
    setInterimSpeech('');
    setTypedInput('');
    setMeetingSpeakerTurn('boss');
    toastTimerRef.current = null;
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
    setHdmiHeld(false);
    setLaptopPlaced(false);
    setSmartphoneHeld(false);
    setTypedCalls(true);
    hdmiHeldRef.current = false;
    laptopPlacedRef.current = false;
    worldRef.current = null;
    setCameraPreset('desk');
    setViewMode('first');
    setEvaluationReport(null);
    setErrorBanner(null);
    setToastNotice(null);
    setPhase(nextPhase);
  }, [sessionScope, callScope, setActivePhoneTarget]);

  // Shift timer
  useEffect(() => {
    if (phase !== 'office') return;

    let timer: number;
    const tick = () => {
      setMemory((prev) => ({ ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }));
      timer = sessionScope.later(tick, 1000);
    };
    timer = sessionScope.later(tick, 1000);

    return () => sessionScope.cancel(timer);
  }, [phase, sessionKey, sessionScope, setMemory]);

  // Scheduled office events + dynamic visitor waiting/anger trigger + 20-min meeting call
  useEffect(() => {
    if (phase !== 'office' || pausedRef.current) return;
    const t = memory.elapsedSeconds;
    const fired = firedEventsRef.current;

    if (t >= 2 && !fired.has('manager_brief')) {
      fired.add('manager_brief');
      patchDirective('manager', { location: 'desk', action: 'walk_to_desk' });
      setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, manager: true } }));
      staffVisits.current.set('manager', { trigger: 'shift_start' });
    }

    if (memory.role === 'sales') {
      // Casual Boss Richard check-in after 3 minutes (walk-ins ONLY happen after player convinces Bakery/Cafe on the phone!)
      if (t >= 180 && !fired.has('boss_checkin') && cameraPreset !== 'meeting') {
        fired.add('boss_checkin');
        patchDirective('boss', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, boss: true } }));
        staffVisits.current.set('boss', { trigger: 'casual_sales_checkin', returnTo: 'office' });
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
          patchDirective(waiter.id, { emotion: 'impatient', action: 'cross_arms' });
          queryNpc(waiter.id, 'desk', '', 'waiting_too_long', undefined, waited);
        }
      }
    } else {
      if (t >= 20 && !fired.has('mock_sales_handoff') && cameraPreset !== 'meeting') {
        fired.add('mock_sales_handoff');
        patchDirective('manager', { location: 'standby' });
        patchDirective('mock_sales', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, mock_sales: true } }));
        staffVisits.current.set('mock_sales', { trigger: 'arrival' });
      }

      if (t >= 110 && !fired.has('boss_checkin') && cameraPreset !== 'meeting') {
        fired.add('boss_checkin');
        patchDirective('mock_sales', { location: 'standby' });
        patchDirective('boss', { location: 'desk', action: 'walk_to_desk' });
        setMemory((prev) => ({ ...prev, visitedBy: { ...prev.visitedBy, boss: true } }));
        staffVisits.current.set('boss', { trigger: 'pre_meeting_checkin', returnTo: 'office' });
      }
    }

    // 20-Minute Meeting Time: User goes to Meeting Room on their own (NEVER forced!).
    // Boss Richard & Manager Elena walk to the Meeting Room and wait there, also when you are
    // already inside setting up.
    if (t >= MEETING_DEADLINE_SECONDS && !fired.has('meeting_20min_wait')) {
      fired.add('meeting_20min_wait');
      staffVisits.current.clear();
      patchDirective('boss', { location: 'meeting', action: 'stay', emotion: 'neutral' });
      patchDirective('manager', { location: 'meeting', action: 'stay', emotion: 'neutral' });
      showToast(cameraPreset === 'meeting'
        ? "It's meeting time. Boss Richard and Manager Elena are on their way."
        : "It's meeting time. Bring your laptop to the glass meeting room and plug in the HDMI cable.");
    }

    // If user is LATE (+30s past meeting start and still NOT in the Meeting Room):
    // Boss Richard storms out of the Meeting Room straight to the desk and SCOLDS them!
    if (
      t >= MEETING_DEADLINE_SECONDS + 30 &&
      !fired.has('meeting_late_scold_1') &&
      cameraPreset !== 'meeting'
    ) {
      fired.add('meeting_late_scold_1');
      patchDirective('boss', { location: 'desk', action: 'cross_arms', emotion: 'impatient' });
      staffVisits.current.set('boss', { trigger: 'late_for_meeting_scold', returnTo: 'meeting' });
    }

    // Still late (+75s past meeting start): Boss Richard scolds a second time (still never forces teleport!)
    if (
      t >= MEETING_DEADLINE_SECONDS + 75 &&
      !fired.has('meeting_late_scold_2') &&
      !staffVisits.current.has('boss') &&
      cameraPreset !== 'meeting'
    ) {
      fired.add('meeting_late_scold_2');
      patchDirective('boss', { location: 'desk', action: 'cross_arms', emotion: 'impatient' });
      staffVisits.current.set('boss', { trigger: 'very_late_for_meeting_scold', returnTo: 'meeting' });
    }
    if (cameraPreset === 'meeting') { staffVisits.current.clear(); return; }
    for (const [id, visit] of staffVisits.current) {
      if (visit.spokenAt !== undefined) {
        if (t - visit.spokenAt >= 20) {
          staffVisits.current.delete(id);
          if (visit.returnTo) {
            const location = visit.returnTo;
            setDirectives(prev => prev[id].location === 'desk'
              ? { ...prev, [id]: { ...prev[id], location, action: location === 'office' ? 'return_to_office' : 'walk_to_meeting' } } : prev);
          }
        }
        continue;
      }
      if (isNpcThinking || activePhoneTarget) continue;
      const space = worldRef.current?.conversationSpace();
      if (space) {
        const visitor = selectConversationTarget({ ...space, npcs: space.npcs.filter(npc => npc.id === id) });
        if (!visitor || Math.hypot(space.userPos.x - visitor.position.x, space.userPos.z - visitor.position.z) > 3) continue;
      }
      visit.spokenAt = t;
      void queryNpc(id, 'desk', '', visit.trigger);
      break;
    }
  }, [
    memory.elapsedSeconds,
    memory.role,
    phase,
    paused,
    cameraPreset,
    activePhoneTarget,
    isNpcThinking,
    patchDirective,
    queryNpc,
    showToast,
  ]);

  // Laptop carry & physical HDMI handlers
  const handlePickUpLaptop = useCallback(() => {
    setActivePcId(null);
    if (cameraPreset !== 'meeting') setCameraPreset('desk');
    if (memoryRef.current.laptopState === 'meeting_table') {
      voiceEngine.playPhoneConnectClick(true);
      setHdmiHeld(false);
    }
    setMemory((prev) => ({ ...prev, laptopState: 'carrying' }));
    showToast(
      memoryRef.current.laptopState === 'meeting_table'
        ? 'Unplugged. Your laptop is in your hands.'
        : 'Your laptop is in your hands. Take it to the glass meeting room.'
    );
  }, [cameraPreset, showToast]);

  const handlePutLaptopOnDesk = useCallback(() => {
    voiceEngine.playPhoneConnectClick(false);
    setMemory((prev) => ({ ...prev, laptopState: 'desk' }));
    showToast('Your laptop is back on your desk.');
  }, [showToast]);

  const handleTakeHdmiCable = useCallback(() => {
    if (memoryRef.current.laptopState === 'meeting_table') return;
    voiceEngine.playPhoneConnectClick(false);
    setHdmiHeld(true);
    showToast(
      memoryRef.current.laptopState !== 'carrying'
        ? 'You have the HDMI cable, but it only reaches around the meeting table. Bring your laptop here.'
        : laptopPlacedRef.current
          ? 'You have the HDMI cable. Click your laptop to plug it in.'
          : 'You have the HDMI cable. Now click the meeting table to set your laptop down.'
    );
  }, [showToast]);

  // Step 1 at the table: put the laptop down. The cable goes in as a separate step.
  const handlePlaceLaptopOnTable = useCallback(() => {
    if (memoryRef.current.laptopState !== 'carrying' || laptopPlacedRef.current) return;
    voiceEngine.playPhoneConnectClick(false);
    setLaptopPlaced(true);
    showToast(hdmiHeldRef.current
      ? 'Your laptop is on the meeting table. Click it to plug the HDMI cable in.'
      : 'Your laptop is on the meeting table. Now pick up the loose end of the HDMI cable.');
  }, [showToast]);

  const handlePickUpPlacedLaptop = useCallback(() => {
    if (!ensureInReach('meeting_laptop', 'Your laptop')) return;
    setLaptopPlaced(false);
    showToast('Your laptop is back in your hands.');
  }, [ensureInReach, showToast]);

  const handleHdmiDropped = useCallback(() => {
    setHdmiHeld(false);
    showToast('The HDMI cable only reaches around the meeting table, so you put it back down.');
  }, [showToast]);

  const handlePlugLaptopIntoHdmi = useCallback(() => {
    if (memoryRef.current.laptopState !== 'carrying') {
      showToast('Bring your laptop from your desk first.');
      return;
    }
    if (!laptopPlacedRef.current) {
      showToast('Set your laptop down on the meeting table first.');
      return;
    }
    if (!hdmiHeldRef.current) {
      showToast('Pick up the loose end of the HDMI cable first. It lies next to the hub.');
      return;
    }
    voiceEngine.playPhoneConnectClick(false);
    setHdmiHeld(false);
    setLaptopPlaced(false);
    setPcPoweredOn((prev) => ({ ...prev, desk: true }));
    setMemory((prev) => ({ ...prev, laptopState: 'meeting_table' }));
    showToast('Plugged in. Your slides are on the big screen.');
  }, [showToast]);

  const handleUnplugLaptopFromHdmi = useCallback(() => {
    if (!ensureInReach('meeting_laptop', 'Your laptop')) return;
    voiceEngine.playPhoneConnectClick(true);
    setHdmiHeld(false);
    setLaptopPlaced(false);
    setMemory((prev) => ({ ...prev, laptopState: 'carrying' }));
    showToast('Unplugged. Your laptop is in your hands.');
  }, [ensureInReach, showToast]);

  // Enter Meeting Room (walking through left glass doorway or clicking Meeting Room door)
  const handleEnterMeeting = useCallback(() => {
    // Walking in mid-call ends the call. Say so, rather than dropping the caller silently.
    const call = activePhoneRef.current;
    voiceEngine.stopSpeaking();
    voiceEngine.stopListening();
    setIsListening(false);
    setActivePcId(null);
    setPhoneOpen(false);
    setHandbookOpen(false);
    setManualOpen(false);
    if (call) {
      voiceEngine.playPhoneConnectClick(true);
      showToast(`Call with ${call.label} ended: you walked into the meeting room.`);
    }
    setActivePhoneTarget(null);
    setCameraPreset('meeting');
    // Setting up early (laptop, HDMI cable) calls nobody in. The panel comes at meeting time or
    // when you start your pitch.
    if (memoryRef.current.elapsedSeconds >= MEETING_DEADLINE_SECONDS || memoryRef.current.meetingStarted) {
      patchDirective('boss', { location: 'meeting', action: 'walk_to_meeting' });
      patchDirective('manager', { location: 'meeting', action: 'walk_to_meeting' });
    }
  }, [patchDirective, setActivePhoneTarget, showToast]);

  // Walking back out through the meeting-room door. Before meeting time the panel goes back to work.
  const handleLeaveMeeting = useCallback(() => {
    voiceEngine.stopListening();
    setIsListening(false);
    setCameraPreset('desk');
    if (memoryRef.current.elapsedSeconds < MEETING_DEADLINE_SECONDS) {
      // Only people waiting in the meeting room go back. A boss mid check-in stays at your desk.
      setDirectives(prev => ({
        ...prev,
        boss: prev.boss.location === 'meeting' ? { ...prev.boss, location: 'office', action: 'return_to_office' } : prev.boss,
        manager: prev.manager.location === 'meeting' ? { ...prev.manager, location: 'standby' } : prev.manager,
      }));
    }
  }, []);

  // Meeting Room live pitch Q&A
  const submitMeetingPitch = useCallback(
    async (spokenText: string) => {
      if (pausedRef.current) return;
      const sessionToken = sessionScope.token();
      setErrorBanner(null);
      setIsNpcThinking(true);
      const speakerToAsk = meetingSpeakerTurn;
      setMeetingSpeakerTurn((prev) => (prev === 'boss' ? 'manager' : 'boss'));

      const trimmed = spokenText.trim();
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
        const nextMem = memoryRef.current;

        const res = await sessionScope.fetch('/api/meeting/question', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            speaker: speakerToAsk,
            studentPitchText: trimmed,
            memory: nextMem,
            currentSlideIndex: nextMem.activeSlideIndex,
          }),
        });
        const data = await res.json();
        if (!sessionScope.isCurrent(sessionToken)) return;
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach meeting panel.');
        }
        playNpcReply(speakerToAsk, 'meeting', data as NpcResponsePayload);
      } catch (err) {
        if (!sessionScope.isCurrent(sessionToken)) return;
        playNpcReply(speakerToAsk, 'meeting', fallbackMeeting(memoryRef.current, memoryRef.current.activeSlideIndex));
        showToast('AI is unavailable, so this meeting question is scripted.');
      } finally {
        if (sessionScope.isCurrent(sessionToken)) setIsNpcThinking(false);
      }
    },
    [meetingSpeakerTurn, playNpcReply, sessionScope, showToast, setMemory]
  );

  const readConversationSpace = useCallback(() => worldRef.current?.conversationSpace() ??
    recoveryDeskSpace(memoryRef.current.role, (Object.keys(directives) as SceneCharacterId[]).filter(id =>
      directives[id].location === 'desk' || directives[id].location === 'visitor_chair')), [directives]);

  // Calls use speech by default, with optional typed-call accessibility.
  const handleStudentSpeech = useCallback(
    (utterance: string, viaVoice: boolean) => {
      const clean = utterance.trim();
      if (!clean) return;

      if (activePhoneTarget) {
        if (!viaVoice && !typedCalls) {
          setErrorBanner('Calls are voice only. Tap the mic to talk.');
          return;
        }
        queryNpc(activePhoneTarget.id, 'phone', clean, undefined, activePhoneTarget.label);
        return;
      }

      if (cameraPreset === 'meeting') {
        if (!memoryRef.current.meetingStarted) {
          patchDirective('boss', { location: 'meeting', action: 'walk_to_meeting' });
          patchDirective('manager', { location: 'meeting', action: 'walk_to_meeting' });
          setMemory((prev) => ({ ...prev, meetingStarted: true }));
        }
        submitMeetingPitch(clean);
        return;
      }

      // Talk to whoever can actually hear you: nearest NPC in range with no wall in between.
      const space = readConversationSpace();
      const targetChar = selectConversationTarget(space)?.id ?? null;

      const waited =
        targetChar && visitorWaitRef.current.id === targetChar
          ? Math.max(0, memoryRef.current.elapsedSeconds - visitorWaitRef.current.sinceSec)
          : 0;
      queryNpc(targetChar, 'desk', clean, undefined, undefined, waited, space);
    },
    [cameraPreset, activePhoneTarget, readConversationSpace, queryNpc, submitMeetingPitch, typedCalls]
  );

  // Toggle Web Speech API / MediaRecorder STT mic
  const handleToggleMic = useCallback(() => {
    if (pausedRef.current || isTranscribing) return;
    const sessionToken = sessionScope.token();
    const callToken = callScope.token();
    const stillCurrent = () => sessionScope.isCurrent(sessionToken) && callScope.isCurrent(callToken);
    if (isListening) {
      voiceEngine.stopListening(true);
      setIsListening(false);
      return;
    }

    voiceEngine.stopSpeaking();
    setErrorBanner(null);
    setInterimSpeech('');
    const started = voiceEngine.startListening({
      continuous: cameraPreset === 'meeting',
      onModeChange: (mode) => {
        if (!stillCurrent()) return;
        if (mode === 'recorder') {
          setInterimSpeech('Listening… click Mic when finished');
        }
      },
      onTranscribingChange: (busy) => {
        if (stillCurrent()) setIsTranscribing(busy);
      },
      onInterim: (text) => { if (stillCurrent()) setInterimSpeech(text); },
      onFinal: (finalText) => {
        if (!stillCurrent()) return;
        setInterimSpeech('');
        setIsListening(false);
        setIsTranscribing(false);
        handleStudentSpeech(finalText, true);
      },
      onError: (kind, reason) => {
        if (!stillCurrent()) return;
        setIsListening(false);
        setIsTranscribing(false);
        setInterimSpeech('');
        if (kind === 'no-speech') {
          showToast(reason);
          return;
        }
        setErrorBanner(reason);
        if (activePhoneRef.current && !typedCalls) {
          setTypedCalls(true);
          showToast('Voice input is blocked or unavailable here — typing is now enabled for calls.');
        }
      },
      onEnd: () => {
        if (!stillCurrent()) return;
        setIsListening(false);
      },
    });
    if (started) {
      setIsListening(true);
    } else {
      setErrorBanner('Voice input is not available in this browser.');
      if (activePhoneRef.current && !typedCalls) {
        setTypedCalls(true);
        showToast('Voice input is unavailable — typing is now enabled for calls.');
      }
    }
  }, [isListening, isTranscribing, cameraPreset, handleStudentSpeech, sessionScope, callScope, showToast, typedCalls]);

  // Pure Manual Phone Dialing (supports Desk Phone & Holdable Android Phone across all 50 leads + Agency!)
  const handlePlaceCall = useCallback(
    (rawNumber: string, explicitLead?: LeadRecord, openDeskPhone = true) => {
      if (activePhoneRef.current) { showToast('Hang up before calling another number.'); return; }
      const normalized = rawNumber.replace(/\s+/g, '');
      if (!normalized) return;

      setLastDialedNumber(rawNumber.trim());
      if (openDeskPhone) {
        setPhoneOpen(true);
        setCameraPreset('phone');
      }
      setActivePcId(null);
      setHandbookOpen(false);
      setErrorBanner(null);
      voiceEngine.playPhoneRing();

      if (normalized === AGENCY_PHONE_NUMBER || normalized === '5550100') {
        setActivePhoneTarget({ id: 'agency', label: 'Apex Agency (555-0100)' });
        callScope.later(() => {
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
        setErrorBanner(`Nobody answers at ${rawNumber}. Check the number in your laptop phone list.`);
        return;
      }

      if (memoryRef.current.role === 'sales' && matchedLead.batch === 2 && !memoryRef.current.agencyDirectoryUnlocked) {
        showToast('Ask Apex Agency at 555-0100 for Batch 2 first.');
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
        callScope.later(() => {
          voiceEngine.playPhoneConnectClick(false);
          setActiveSpeaker({
            id: matchedLead.id,
            name: label,
            roleLabel: 'Phone',
            channel: 'phone',
            emotion: 'neutral',
            lastSpokenText: '(Silence on the line. Nobody picks up.)',
            isSpeaking: false,
          });
          callScope.later(() => {
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
          }, 2600);
        }, 750);
        return;
      }

      // 2) Two-step rejector: answer first, reject after the student's introduction.
      if (matchedLead.kind === 'rejector') {
        setActivePhoneTarget({ id: matchedLead.id, label });
        callScope.later(() => {
          voiceEngine.playPhoneConnectClick(false);
          void queryNpc(matchedLead.id, 'phone', '', 'cold_call_pickup', label);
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
      callScope.later(() => {
        voiceEngine.playPhoneConnectClick(false);
        queryNpc(matchedLead.id, 'phone', '', 'cold_call_pickup', label);
      }, 700);
    },
    [queryNpc, callScope, setActivePhoneTarget, showToast, setMemory]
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
        handleTakeHdmiCable();
        return;
      }
      if (target === 'meeting_table') {
        handlePlaceLaptopOnTable();
        return;
      }
      if (target === 'meeting_laptop') {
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
        setSmartphoneHeld(true);
        setAndroidOpen(true);
        return;
      }
      if (target === 'meeting') {
        handleEnterMeeting();
        return;
      }

      const space = readConversationSpace();
      const listener = selectConversationTarget(space)?.id;
      if (!listener) { showToast(WALK_CLOSER); return; }
      setActivePcId(null);
      setPhoneOpen(false);
      setHandbookOpen(false);
      if (cameraPreset !== 'meeting') setCameraPreset('visitor');
      const waited =
        visitorWaitRef.current.id === listener
          ? Math.max(0, memoryRef.current.elapsedSeconds - visitorWaitRef.current.sinceSec)
          : 0;
      const trigger = memoryRef.current.role === 'analyst' && (listener === 'customer_handicraft' || listener === 'customer_cafe')
        ? 'analyst_client_followup_visit'
        : 'player_clicked_character';
      queryNpc(listener, 'desk', '', trigger, undefined, waited, space);
    },
    [
      cameraPreset,
      handleEnterMeeting,
      handlePlugLaptopIntoHdmi,
      handlePlaceLaptopOnTable,
      handlePutLaptopOnDesk,
      handleTakeHdmiCable,
      readConversationSpace,
      queryNpc,
      showToast,
    ]
  );

  // Ask confirmation before finalizing score
  const requestFinalizeScore = useCallback(() => {
    setFinalizeConfirmOpen(true);
  }, []);

  // Confirmed End-of-Day Evaluation
  const handleConfirmFinalize = useCallback(async () => {
    sessionScope.reset();
    setActivePhoneTarget(null);
    const sessionToken = sessionScope.token();
    setFinalizeConfirmOpen(false);
    voiceEngine.stopSpeaking();
    voiceEngine.stopListening();
    setIsListening(false);
    setIsTranscribing(false);
    setActivePcId(null);
    setPhoneOpen(false);
    setAndroidOpen(false);
    setHandbookOpen(false);
    setNotesPanelOpen(false);
    setManualOpen(false);
    setPhase('evaluating');
    setErrorBanner(null);

    try {
      const res = await sessionScope.fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memory: memoryRef.current }),
      });
      const data = await res.json();
      if (!sessionScope.isCurrent(sessionToken)) return;
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate score.');
      }
      setEvaluationReport(data as EvaluationReport);
      setPhase('report');
    } catch (err) {
      if (!sessionScope.isCurrent(sessionToken)) return;
      setEvaluationReport(deterministicEvaluation(memoryRef.current));
      setPhase('report');
    }
  }, [sessionScope, setActivePhoneTarget]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      sessionScope.reset();
      callScope.reset();
      voiceEngine.dispose();
    };
  }, [sessionScope, callScope]);

  // =========================================================================
  // SCREEN ROUTING
  // =========================================================================
  if (phase === 'doctor') {
    return <DoctorSimulation onExitToRoles={() => setPhase('select')} />;
  }

  if (phase === 'report' && evaluationReport) {
    return (
      <EvaluationReportView
        role={memory.role}
        report={evaluationReport}
        onTryOtherRole={startRole}
        onBackToSelect={() => startRole(memory.role, 'select')}
        onReplay={() => startRole(memory.role)}
        memory={memory}
        onReflection={reflection => setMemory(prev => ({ ...prev, reflection }))}
      />
    );
  }

  return (
    <div
      data-state={phase}
      data-paused={paused}
      data-role={memory.role}
      data-view={viewMode}
      data-laptop={memory.laptopState}
      data-laptop-placed={laptopPlaced ? 'true' : 'false'}
      className="relative w-screen h-screen overflow-hidden bg-stone-200 select-none"
    >
      <div inert={paused} className="contents">
      {/* 100% Full-Viewport 3D Office Canvas (Visible behind semi-transparent start screen too!) */}
      <OfficeViewport
        key={sessionKey}
        board={board}
        preview={phase === 'select'}
        paused={paused}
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
        laptopPlaced={laptopPlaced}
        hdmiStage={hdmiStage}
        smartphoneHeld={smartphoneHeld}
        objective={phase === 'office' ? objective : null}
        worldRef={worldRef}
        onSelectObject={handleSelect3DObject}
        onInteractionBlocked={showToast}
        onWalkIntoMeeting={handleEnterMeeting}
        onWalkOutOfMeeting={handleLeaveMeeting}
        onHdmiDropped={handleHdmiDropped}
      />

      {/* Semi-Transparent Start Screen Overlay ("CAREER SIM" + 3 Role Buttons) */}
      {phase === 'select' && (
        <CareerSelect
          onSelectRole={startRole}
          onSelectDoctor={() => {
            voiceEngine.stopSpeaking();
            voiceEngine.stopListening(false);
            setPhase('doctor');
          }}
        />
      )}

      {/* Top-Right Controls: Controls Manual (?), Pause/Settings, 1st/3rd View, End Day */}
      {phase === 'office' && (
        <header className="fixed top-4 right-4 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            aria-label="Controls manual"
            title="Controls manual (?)"
            className={`px-3 py-2 h-10 flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-lg whitespace-nowrap cursor-pointer transition-colors ${
              manualOpen
                ? 'bg-amber-500 border-amber-300 text-stone-950'
                : 'bg-stone-900/85 border-white/20 text-stone-100 hover:bg-stone-800'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>?</span>
          </button>
          <button type="button" onClick={pauseShift} aria-label="Pause and settings" title="Pause (Esc)"
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-stone-900/85 border border-white/20 text-stone-100 shadow-lg hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
            <Settings className="w-4 h-4" aria-hidden="true" />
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

      {/* Small carried-laptop chip under the task guide */}
      {phase === 'office' && memory.laptopState === 'carrying' && !laptopPlaced && !pcOpen && (
        <div className="fixed top-[7.25rem] left-4 z-30 bg-stone-950/72 border border-white/10 text-stone-100 rounded-lg pl-2.5 pr-1.5 py-1 shadow flex items-center gap-2 text-[11.5px]">
          <Laptop className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span>Carrying laptop</span>
          {cameraPreset !== 'meeting' && (
            <button
              type="button"
              onClick={() => {
                if (ensureInReach('desk_dock', 'Your desk')) handlePutLaptopOnDesk();
              }}
              className="px-2 py-0.5 rounded bg-white/12 hover:bg-white/22 text-[11px] font-medium cursor-pointer"
            >
              Put on desk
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
            </div>

            <button
              type="button"
              aria-label="Repeat audio"
              title="Repeat audio"
              onClick={() => voiceEngine.repeatSpeech(activeSpeaker.id, activeSpeaker.lastSpokenText, activeSpeaker.audioId, activeSpeaker.channel === 'phone')}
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

      {phase === 'office' && pendingLearnCard && !pcOpen && !notesPanelOpen && !phoneOpen && !androidOpen && (
        <aside aria-label="New learn card" className="fixed left-4 bottom-24 z-30 max-w-xs rounded-lg bg-stone-950/90 text-stone-100 p-3 shadow-xl text-xs">
          <div className="flex items-center justify-between gap-3">
            <strong>You just used: {pendingLearnCard.subject}</strong>
            <button type="button" aria-label="Dismiss learn card" className="p-1 cursor-pointer" onClick={() =>
              setMemory(prev => ({ ...prev, dismissedLearnCardIds: [...prev.dismissedLearnCardIds, pendingLearnCardId!] }))}><X className="w-4 h-4" /></button>
          </div>
          <p className="mt-1">{pendingLearnCard.title}</p><p>Saved in your Notes learning journal.</p>
        </aside>
      )}
      {/* Brief Action Toast */}
      {toastNotice && !pcOpen && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 max-w-md bg-stone-950/85 border border-white/12 text-stone-100 rounded-lg px-3.5 py-2 text-xs shadow-xl text-center"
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
          className={
            cameraPreset === 'meeting'
              ? 'fixed bottom-36 right-4 sm:right-6 z-40 w-[min(92vw,420px)] bg-stone-950/92 text-stone-100 rounded-2xl border border-white/20 shadow-2xl p-4 space-y-2.5'
              : 'fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,520px)] bg-stone-950/88 text-stone-100 rounded-2xl border border-white/20 shadow-2xl p-4 space-y-2.5'
          }
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-stone-100">notes.txt</span>
              <span className="text-[11px] text-stone-400">Syncs with your laptop and phone</span>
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
            placeholder="Type a note…"
            className="w-full rounded-xl bg-stone-900/90 border border-white/15 p-3 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-400/70 resize-none select-text"
          />
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={typedCalls} onChange={event => setTypedCalls(event.target.checked)} />
            Allow typing during phone calls
          </label>
          <details className="max-h-56 overflow-y-auto">
            <summary className="cursor-pointer text-xs font-semibold">Learning journal</summary>
            <LearningJournal memory={memory} />
          </details>
        </aside>
      )}

      {/* Holdable Android Smartphone OS Overlay */}
      {phase === 'office' && androidOpen && !pcOpen && (
        <AndroidPhone
          paused={paused}
          memory={memory}
          typedCalls={typedCalls}
          activeCallLabel={activePhoneTarget?.label || null}
          isCallerSpeaking={Boolean(activeSpeaker?.channel === 'phone' && activeSpeaker.isSpeaking)}
          onPlaceCall={(num) => handlePlaceCall(num, undefined, false)}
          onHangUp={() => {
            voiceEngine.stopSpeaking();
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
            setActiveSpeaker(null);
          }}
          onUpdateNotes={(notes) => setMemory((prev) => ({ ...prev, notes }))}
          onClose={() => setAndroidOpen(false)}
        />
      )}

      {/* Realistic Physical Desk Phone Overlay (Pure Manual Input — NO Shortcut Buttons!) */}
      {phoneOpen && !pcOpen && cameraPreset !== 'meeting' && (
        <DeskPhoneHUD
          paused={paused}
          typedCalls={typedCalls}
          dialedNumber={dialedNumber}
          onDialInput={(digit) => {
            voiceEngine.playDtmfTone(digit);
            // During a call the keys only send tones; they do not edit the number for the next call.
            if (activePhoneRef.current) return;
            setDialedNumber((prev) => (prev.length < 15 ? prev + digit : prev));
          }}
          onSetDialedNumber={(val) => setDialedNumber(val)}
          onBackspace={() => setDialedNumber((prev) => prev.slice(0, -1))}
          onClearDigit={() => setDialedNumber('')}
          onPlaceCall={(num) => handlePlaceCall(num, undefined, true)}
          onHangUp={() => {
            voiceEngine.stopSpeaking();
            voiceEngine.playPhoneConnectClick(true);
            setActivePhoneTarget(null);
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
              data-testid={voiceOnlyCall ? 'voice-only-call-banner' : 'active-call-banner'}
              className="mx-auto px-3.5 py-1 rounded-full bg-amber-500/95 text-stone-950 text-xs font-bold flex items-center gap-1.5 shadow-lg"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>
                {voiceOnlyCall
                  ? 'On a call. Voice only, so tap the mic to talk.'
                  : 'On a call — tap the mic or type below to talk.'}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (voiceOnlyCall || !typedInput.trim() || isNpcThinking) return;
                const text = typedInput.trim();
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
                disabled={voiceOnlyCall}
                value={
                  voiceOnlyCall
                    ? isTranscribing
                      ? 'Transcribing speech…'
                      : isListening && interimSpeech
                        ? interimSpeech
                        : ''
                    : isTranscribing
                      ? 'Transcribing speech…'
                      : isListening && interimSpeech
                        ? interimSpeech
                        : typedInput
                }
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder={
                  voiceOnlyCall
                    ? 'Voice only during calls'
                    : isTranscribing
                      ? 'Transcribing speech…'
                      : isNpcThinking
                        ? 'Waiting for a reply…'
                        : 'Say or type something…'
                }
                className="flex-1 bg-transparent text-sm text-white placeholder:text-stone-300/75 focus:outline-none select-text disabled:cursor-not-allowed disabled:opacity-75"
              />

              <button
                type="button"
                onClick={handleToggleMic}
                disabled={isNpcThinking || isTranscribing}
                aria-label={isListening ? 'Stop mic' : 'Use mic'}
                title={isTranscribing ? 'Transcribing speech…' : isListening ? 'Stop mic' : 'Speak with mic'}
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
                disabled={voiceOnlyCall || isNpcThinking || !typedInput.trim()}
                aria-label="Send message"
                title={voiceOnlyCall ? 'Typing is off during calls' : 'Send'}
                className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-stone-900 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setNotesPanelOpen((v) => !v)}
              aria-label="Toggle notes"
              title="Notes (same as notes.txt on your laptop)"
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
              onClick={() => {
                if (androidOpen) setAndroidOpen(false);
                else if (smartphoneHeld) setAndroidOpen(true);
                else showToast('Your phone is still on your desk. Walk over and pick it up.');
              }}
              aria-label="Hold Android mobile phone"
              title={smartphoneHeld ? 'Your phone' : 'Your phone is on your desk'}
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
          laptopPlaced={laptopPlaced}
          onPickUpLaptop={handlePickUpPlacedLaptop}
          hdmiHeld={hdmiHeld}
          onUnplugLaptop={handleUnplugLaptopFromHdmi}
          onChangeSlide={(idx) =>
            setMemory((prev) => ({ ...prev, activeSlideIndex: idx }))
          }
          pitchStarted={memory.meetingStarted}
          onStartPitch={() => {
            // An early pitch calls the panel in now; at meeting time they are already on their way.
            patchDirective('boss', { location: 'meeting', action: 'walk_to_meeting' });
            patchDirective('manager', { location: 'meeting', action: 'walk_to_meeting' });
            setMemory((prev) => ({ ...prev, meetingStarted: true }));
            submitMeetingPitch('');
          }}
          isListening={isListening}
          isTranscribing={isTranscribing}
          onToggleMic={handleToggleMic}
          liveTranscriptPreview={interimSpeech}
          collectedWordsCount={collectedWordsCount}
          isProcessing={isNpcThinking}
          onSendTypedPitch={(text) => {
            if (!memoryRef.current.meetingStarted) {
              patchDirective('boss', { location: 'meeting', action: 'walk_to_meeting' });
              patchDirective('manager', { location: 'meeting', action: 'walk_to_meeting' });
              setMemory((prev) => ({ ...prev, meetingStarted: true }));
            }
            submitMeetingPitch(text);
          }}
          notesOpen={notesPanelOpen}
          onToggleNotes={() => setNotesPanelOpen((v) => !v)}
          canGenerateResults={canGenerateResults}
        />
      )}

      {/* Controls Manual Modal (? button / ? key) */}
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
            // The Call buttons use the desk phone, so you have to be at your desk.
            if (!ensureInReach('phone', 'The desk phone')) return;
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
            <p className="text-sm font-semibold">Working out your score…</p>
            <p className="text-xs text-stone-400">
              Looking at your calls, notes, laptop work and pitch.
            </p>
          </div>
        </div>
      )}
      </div>
      {paused && <PauseMenu hasProgress={memory.elapsedSeconds > 0 || memory.dialogueLog.length > 0 || memory.actionLog.length > 0}
        onResume={resumeShift} onRestart={() => startRole(memory.role)} onRoleSelection={() => startRole(memory.role, 'select')} />}
    </div>
  );
}
