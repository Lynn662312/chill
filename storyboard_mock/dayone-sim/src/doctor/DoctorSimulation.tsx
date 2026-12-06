import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Check,
  ClipboardCheck,
  Eye,
  HelpCircle,
  Mic,
  MicOff,
  RotateCw,
  Send,
  ShieldCheck,
  Stethoscope,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { createOfficeEnvironment } from '../../../../background/src/index.js';
import { voiceEngine } from '../audio/voiceEngine';
import { clinicalSfx } from './clinicalSfx';
import { hospitalAssets, hospitalPlaceholders } from './hospitalAssets';
import { DOORS, hospitalLayout, WARD_BEDS, WARD_PATIENTS, WARD_ROUND } from './hospitalLayout';
import {
  addHospitalTablePatient,
  addWardBedPatient,
  createHospitalPerson,
  type HospitalCharFile,
  type HospitalPerson,
} from './hospitalCharacters';
import {
  addHospitalWallTrim,
  applyHalfHeightCutaways,
  applyHospitalPbrAndLighting,
  createHospitalDoors,
  hidePlayerFootRing,
} from './hospitalPolish';
import { DoctorSurgeryViewport } from './DoctorSurgeryViewport';
import { ScrubHandsOnModal } from './ScrubHandsOnModal';
import { VitalsMonitorCard } from './VitalsMonitorCard';
import {
  BASE_VITALS,
  FATAL_BLOOD_LOSS,
  SURGERY_STEPS,
  TOOL_META,
  TOOL_ORDER,
  emptySurgeryMetrics,
  type DoctorSpeakerId,
  type HospitalProgress,
  type SurgeryMetrics,
  type SurgeryMistake,
  type SurgeryVitals,
  type SurgicalToolId,
} from './types';

type OfficeEnv = ReturnType<typeof createOfficeEnvironment>;

interface DoctorSimulationProps {
  onExitToRoles: () => void;
}

interface ActiveConversation {
  speaker: DoctorSpeakerId;
  speakerName: string;
  speakerRole: string;
  text: string;
  audioId?: string;
  isSpeaking: boolean;
  quickReplies: string[];
}

const STAFF_CAST: Record<
  string,
  { character: HospitalCharFile; dress: { scrubs: string; capMask?: boolean } }
> = {
  'nurse-aina': { character: 'sales', dress: { scrubs: '#3e9fb3' } },
  'nurse-ward': { character: 'boss', dress: { scrubs: '#3e9fb3' } },
  surgeon: { character: 'manager', dress: { scrubs: '#2f4f7a' } },
  anaesthetist: { character: 'customer-cafe', dress: { scrubs: '#3c8f72', capMask: true } },
  'scrub-nurse': { character: 'customer-bakery', dress: { scrubs: '#3c8f72', capMask: true } },
};

const INTERACT_TO_NPC: Record<string, string> = {
  'nurse-aina': 'nurse-aina',
  'nurse-ravi': 'nurse-ward',
  'dr-farah': 'anaesthetist',
  'nurse-mei': 'scrub-nurse',
  'dr-tan': 'surgeon',
};

const QUICK_PROMPTS: Record<DoctorSpeakerId, string[]> = {
  'nurse-aina': ['Any allergies or fasting notes?', 'Where is the Scrub Room?'],
  'dr-tan': ['Any tips before I make the incision?', 'How do I keep the cyst capsule intact?'],
  'dr-farah': ['How are Mr. Lim’s vitals?', 'Confirm local anaesthetic allergy check?'],
  'nurse-ravi': ['Tell me about Mr. Lim in Bed 4', 'How are the post-op ward patients?'],
  'nurse-mei': ['Confirm the Mayo tray instrument order', 'Is the sterile count verified?'],
  'patient-lim': ['Are you feeling any pain right now?', 'Can you confirm your allergies and fasting?'],
};

function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function DoctorSimulation({ onExitToRoles }: DoctorSimulationProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const envRef = useRef<OfficeEnv | null>(null);
  const peopleRef = useRef(new Map<string, HospitalPerson>());
  const talkingNpcRef = useRef<string | null>(null);
  const playerCapRef = useRef<THREE.Object3D | null>(null);

  const [mode, setMode] = useState<'hospital' | 'surgery' | 'results'>('hospital');
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [cameraMode, setCameraMode] = useState<'follow' | 'overview'>('follow');
  const [progress, setProgress] = useState<HospitalProgress>({
    checkedIn: false,
    chartReviewed: false,
    scrubbed: false,
    timeoutDone: false,
    operations: 0,
  });
  const progressRef = useRef(progress);
  progressRef.current = progress;

  // Interactive hospital modals
  const [scrubModalOpen, setScrubModalOpen] = useState(false);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [timeoutModalOpen, setTimeoutModalOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [timeoutChecks, setTimeoutChecks] = useState({
    identity: false,
    allergies: false,
    site: false,
    consent: false,
  });

  // Live AI + ElevenLabs conversation state (works both in Hospital & inside Surgery OR!)
  const [conversation, setConversation] = useState<ActiveConversation | null>(null);
  const [recentTurns, setRecentTurns] = useState<Array<{ speaker: string; text: string }>>([]);
  const [typedMessage, setTypedMessage] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [consultTarget, setConsultTarget] = useState<DoctorSpeakerId>('dr-tan');

  // Surgery state
  const [runId, setRunId] = useState(1);
  const [stepIndex, setStepIndex] = useState(0);
  const [activeTool, setActiveTool] = useState<SurgicalToolId | null>(null);
  const [metrics, setMetrics] = useState<SurgeryMetrics>(() => emptySurgeryMetrics());
  const [score, setScore] = useState(100);
  const [mistakes, setMistakes] = useState<SurgeryMistake[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [endedAt, setEndedAt] = useState(0);
  const [outcome, setOutcome] = useState<'success' | 'failed' | null>(null);
  const [vitals, setVitals] = useState<SurgeryVitals>(() => ({ ...BASE_VITALS }));
  const [bleedRate, setBleedRate] = useState(0);
  const [anesthetized, setAnesthetized] = useState(false);
  const [hintsEnabled, setHintsEnabled] = useState(true);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; kind: 'good' | 'bad' | 'info' } | null>(null);
  const [traction, setTraction] = useState<{ active: boolean; progress: number; tension: number } | null>(null);
  const [clockTick, setClockTick] = useState(0);

  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const vitalsRef = useRef(vitals);
  vitalsRef.current = vitals;
  const bleedRateRef = useRef(bleedRate);
  bleedRateRef.current = bleedRate;
  const anesthetizedRef = useRef(anesthetized);
  anesthetizedRef.current = anesthetized;
  const mistakesRef = useRef(mistakes);
  mistakesRef.current = mistakes;
  const bleedWarnedRef = useRef(false);
  const toastIdRef = useRef(0);

  const notify = useCallback((text: string, kind: 'good' | 'bad' | 'info' = 'info') => {
    const id = ++toastIdRef.current;
    setToast({ id, text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const setHospitalInput = useCallback((enabled: boolean) => {
    envRef.current?.setInputEnabled(enabled);
  }, []);

  // Immediate ElevenLabs voice callout for milestones & alarms (zero LLM latency!)
  const speakClinicalCue = useCallback(async (speaker: DoctorSpeakerId, text: string, showBanner = true) => {
    const names: Record<DoctorSpeakerId, { name: string; role: string }> = {
      'dr-tan': { name: 'Dr. Tan', role: 'Consultant Surgeon' },
      'dr-farah': { name: 'Dr. Farah', role: 'Consultant Anaesthetist' },
      'nurse-aina': { name: 'Nurse Aina', role: 'Charge Nurse' },
      'nurse-ravi': { name: 'Nurse Ravi', role: 'Ward Nurse' },
      'nurse-mei': { name: 'Nurse Mei', role: 'Scrub Nurse' },
      'patient-lim': { name: 'Mr. Lim Wei Jie', role: 'Surgical Patient (42)' },
    };
    const meta = names[speaker];
    let audioId: string | undefined;
    try {
      const res = await fetch('/api/doctor/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker, text }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioId?: string };
        audioId = data.audioId;
      }
    } catch {
      // fallback to browser speech if server unreachable
    }
    if (showBanner) {
      setConversation({
        speaker,
        speakerName: meta.name,
        speakerRole: meta.role,
        text,
        audioId,
        isSpeaking: true,
        quickReplies: QUICK_PROMPTS[speaker],
      });
    }
    voiceEngine.speakAsCharacter(speaker, text, {
      audioId,
      onStart: () => setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: true } : prev)),
      onEnd: () => setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: false } : prev)),
      onInterrupt: () => setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: false } : prev)),
    });
  }, []);

  // Full AI + ElevenLabs conversation turn via /api/doctor/respond
  const askHospitalSpeaker = useCallback(
    async (speaker: DoctorSpeakerId, userMessage = '', triggerEvent = '') => {
      setIsThinking(true);
      setVoiceError(null);
      const p = progressRef.current;
      const inSurgery = modeRef.current === 'surgery';
      const step = SURGERY_STEPS[stepIndexRef.current];
      const nextHistory = userMessage.trim()
        ? [...recentTurns.slice(-6), { speaker: 'Doctor (You)', text: userMessage.trim() }]
        : recentTurns.slice(-6);
      if (userMessage.trim()) setRecentTurns(nextHistory);

      try {
        const res = await fetch('/api/doctor/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            speaker,
            userMessage,
            triggerEvent,
            context: {
              checkedIn: p.checkedIn,
              chartReviewed: p.chartReviewed,
              scrubbed: p.scrubbed,
              timeoutDone: p.timeoutDone,
              operations: p.operations,
              inSurgery,
              stepId: inSurgery ? step?.id : undefined,
              stepTitle: inSurgery ? step?.title : undefined,
              vitals: vitalsRef.current,
              mistakesCount: mistakesRef.current.length,
              recentTurns: nextHistory,
            },
          }),
        });
        const data = (await res.json()) as {
          speakerName?: string;
          speakerRole?: string;
          spokenResponse?: string;
          audioId?: string;
        };
        const spoken = (data.spokenResponse || '').trim() || 'Ready whenever you are, Doctor.';
        const speakerName = data.speakerName || speaker;
        const speakerRole = data.speakerRole || 'Hospital Staff';

        setRecentTurns((prev) => [...prev.slice(-7), { speaker: speakerName, text: spoken }]);
        setConversation({
          speaker,
          speakerName,
          speakerRole,
          text: spoken,
          audioId: data.audioId,
          isSpeaking: true,
          quickReplies: QUICK_PROMPTS[speaker],
        });

        voiceEngine.speakAsCharacter(speaker, spoken, {
          audioId: data.audioId,
          onStart: () =>
            setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: true } : prev)),
          onEnd: () =>
            setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: false } : prev)),
          onInterrupt: () =>
            setConversation((prev) => (prev?.speaker === speaker ? { ...prev, isSpeaking: false } : prev)),
        });
      } catch {
        setVoiceError('Could not reach clinical AI server right now.');
      } finally {
        setIsThinking(false);
      }
    },
    [recentTurns]
  );

  // Close hospital dialog
  const closeConversation = useCallback(() => {
    voiceEngine.stopSpeaking();
    voiceEngine.stopListening(false);
    setIsListening(false);
    setIsTranscribing(false);
    setInterimSpeech('');
    if (talkingNpcRef.current) {
      peopleRef.current.get(talkingNpcRef.current)?.play('Nod_Agree');
      talkingNpcRef.current = null;
    }
    setConversation(null);
    if (modeRef.current === 'hospital') setHospitalInput(true);
  }, [setHospitalInput]);

  // Turn NPC to face player & gesture
  const faceAndTalkNpc = useCallback((npcId: string) => {
    const office = envRef.current;
    const npc = office?.getNpc(npcId);
    if (!office || !npc) return;
    talkingNpcRef.current = npcId;
    const [px, , pz] = office.getPlayerPosition();
    const deg = (Math.atan2(px - npc.position.x, pz - npc.position.z) * 180) / Math.PI;
    office.placeNpc(npcId, [npc.position.x, npc.position.z], deg);
    peopleRef.current.get(npcId)?.play('Talk_Gesture');
  }, []);

  const handleHospitalInteractRef = useRef<(id: string) => void>(() => {});
  handleHospitalInteractRef.current = (id: string) => {
    clinicalSfx.unlock();
    const p = progressRef.current;

    if (id === 'scrub-sink') {
      if (p.scrubbed) {
        notify('You are already surgically scrubbed in — keep hands above elbows!', 'good');
        return;
      }
      setHospitalInput(false);
      setScrubModalOpen(true);
      return;
    }

    if (id === 'bed-4') {
      setHospitalInput(false);
      setChartModalOpen(true);
      setProgress((prev) => ({ ...prev, chartReviewed: true }));
      return;
    }

    if (id === 'operating-table') {
      if (!p.scrubbed) {
        faceAndTalkNpc('anaesthetist');
        setHospitalInput(false);
        void askHospitalSpeaker('dr-farah', '', 'unscrubbed_warning');
        return;
      }
      setHospitalInput(false);
      setTimeoutChecks({ identity: false, allergies: false, site: false, consent: false });
      setTimeoutModalOpen(true);
      void speakClinicalCue(
        'dr-farah',
        'Ready for our WHO Surgical Safety Time-Out, Doctor. Please verify patient identity, allergy status, surgical site, and signed consent before we begin.',
        false
      );
      return;
    }

    const bedMatch = /^bed-([1-3])$/.exec(id);
    if (bedMatch) {
      const pt = WARD_PATIENTS[Number(bedMatch[1])];
      if (pt) {
        setHospitalInput(false);
        void speakClinicalCue('patient-lim', `${pt.name}: ${pt.intro}`, true);
        setConversation({
          speaker: 'patient-lim',
          speakerName: pt.name,
          speakerRole: pt.info,
          text: pt.intro,
          isSpeaking: true,
          quickReplies: ['Glad you are recovering well!', 'Any pain or nausea today?'],
        });
      }
      return;
    }

    const npcId = INTERACT_TO_NPC[id];
    if (npcId) {
      faceAndTalkNpc(npcId);
      setHospitalInput(false);
      if (id === 'nurse-aina') {
        setProgress((prev) => ({ ...prev, checkedIn: true }));
      }
      void askHospitalSpeaker(id as DoctorSpeakerId, '', 'greeting');
    }
  };

  // Mount the 3D Hospital World once (paused cleanly while operating in OT 1)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const baseUrl = import.meta.env.BASE_URL || '/';

    const office = createOfficeEnvironment(stage, {
      layout: hospitalLayout,
      assets: hospitalAssets,
      placeholderBuilders: hospitalPlaceholders,
      assetBaseUrl: baseUrl,
      markers: 'none',
      nameTags: false,
      ui: { loading: true, prompt: true, controlsGuide: false, toolbar: false },
      onInteract: (e: { id: string }) => handleHospitalInteractRef.current(e.id),
    });
    envRef.current = office;

    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).hospitalEnv = office;
    }

    let raf = 0;
    let alive = true;
    let doors: ReturnType<typeof createHospitalDoors> | null = null;
    let disposePbr: (() => void) | null = null;

    office.ready
      .then(async () => {
        if (!alive) return;
        const root = office.scene as THREE.Scene;
        disposePbr = applyHospitalPbrAndLighting(root, office.renderer as THREE.WebGLRenderer | undefined, baseUrl);
        addHospitalWallTrim(root, hospitalLayout.walls, hospitalLayout.room.wallThickness);
        applyHalfHeightCutaways(root, hospitalLayout.walls, hospitalLayout.room.wallThickness);
        doors = createHospitalDoors(root, DOORS);

        const playerRoot = office.getPlayer() as THREE.Object3D;
        hidePlayerFootRing(playerRoot);

        const pos = new THREE.Vector3();
        const lastPos = new Map<string, THREE.Vector3>();
        const holderOf = (key: string) =>
          key === 'player' ? playerRoot : key === 'visitor' ? null : (office.getNpc(key) as THREE.Object3D | null);

        let last = performance.now();
        const tick = (now: number) => {
          raf = requestAnimationFrame(tick);
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          if (modeRef.current !== 'hospital') return;
          doors?.update(playerRoot.getWorldPosition(pos), dt);
          for (const [key, person] of peopleRef.current) {
            const holder = holderOf(key);
            let speed = 0;
            if (holder) {
              holder.getWorldPosition(pos);
              const prev = lastPos.get(key);
              if (prev && dt > 0) speed = Math.hypot(pos.x - prev.x, pos.z - prev.z) / dt;
              lastPos.set(key, pos.clone());
            }
            person.update(dt, speed);
          }
        };
        raf = requestAnimationFrame(tick);

        const jobs: Promise<unknown>[] = [];

        // Ward patients tucked cleanly under sculpted blankets
        for (const { n } of WARD_BEDS) {
          const bed = office.getObject(`ward-bed-${n}`) as THREE.Object3D | null;
          if (bed && WARD_PATIENTS[n]) {
            jobs.push(addWardBedPatient(bed, WARD_PATIENTS[n].character, baseUrl));
          }
        }

        // Sculpted Blender draped patient on OT 1 operating table
        const table = office.getObject('or-table') as THREE.Object3D | null;
        if (table) jobs.push(addHospitalTablePatient(table, baseUrl));

        // Staff (embedded animations -> ZERO T-posing!)
        Object.entries(STAFF_CAST).forEach(([npcId, cast], idx) => {
          jobs.push(
            createHospitalPerson(cast.character, baseUrl, cast.dress, idx * 0.85).then(({ person, model }) => {
              if (!alive) return;
              office.setNpcModel(npcId, model);
              peopleRef.current.set(npcId, person);
            })
          );
        });

        // Player doctor avatar (cap & mask visible once scrubbed in)
        jobs.push(
          createHospitalPerson('product-analyst', baseUrl, { scrubs: '#6f9fc8', capMask: true }, 0.25).then(
            ({ person, model }) => {
              if (!alive) return;
              playerCapRef.current = model.getObjectByName('cap-mask') ?? null;
              if (playerCapRef.current) playerCapRef.current.visible = progressRef.current.scrubbed;
              office.setPlayerModel(model);
              hidePlayerFootRing(office.getPlayer() as THREE.Object3D);
              peopleRef.current.set('player', person);
            }
          )
        );

        // Visitor standing beside Bed 2 with clean clearance from bedside table & chair
        const bed2 = office.getObject('ward-bed-2') as THREE.Object3D | null;
        if (bed2) {
          jobs.push(
            createHospitalPerson('sales', baseUrl, {}, 1.4).then(({ person, model }) => {
              if (!alive) return;
              model.position.set(-0.92, 0, 0.55);
              model.rotation.y = Math.PI / 2;
              bed2.add(model);
              peopleRef.current.set('visitor', person);
            })
          );
        }

        await Promise.allSettled(jobs);
        if (!alive) return;
        office.refreshShadows();

        // Nurse Ravi gentle ward rounds
        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
        for (let i = 1; alive; i = (i + 1) % WARD_ROUND.length) {
          await sleep(4800);
          if (!alive) break;
          if (modeRef.current !== 'hospital' || talkingNpcRef.current === 'nurse-ward') continue;
          const stop = WARD_ROUND[i];
          await office.moveNpc('nurse-ward', [stop.at], { speed: 1.05, rotationY: stop.face });
        }
      })
      .catch((err: unknown) => console.error('[doctor-hospital] init failed', err));

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      voiceEngine.stopSpeaking();
      voiceEngine.stopListening(false);
      doors?.dispose();
      disposePbr?.();
      office.dispose();
    };
  }, []);

  // Pause hospital world while operating in OT 1
  useEffect(() => {
    const office = envRef.current;
    if (!office) return;
    if (mode === 'hospital') {
      office.resume();
      const locked = scrubModalOpen || chartModalOpen || timeoutModalOpen || manualOpen || Boolean(conversation);
      office.setInputEnabled(!locked);
    } else {
      office.setInputEnabled(false);
      office.pause();
    }
  }, [mode, scrubModalOpen, chartModalOpen, timeoutModalOpen, manualOpen, conversation]);

  // Begin hands-on operation in OT 1
  const startOperation = useCallback(() => {
    clinicalSfx.unlock();
    bleedWarnedRef.current = false;
    setRunId((n) => n + 1);
    setStepIndex(0);
    setActiveTool('sponge');
    setMetrics(emptySurgeryMetrics());
    setScore(100);
    setMistakes([]);
    setStartedAt(performance.now());
    setEndedAt(0);
    setOutcome(null);
    setVitals({ ...BASE_VITALS });
    setBleedRate(0);
    setAnesthetized(false);
    setTraction(null);
    setConversation(null);
    setTimeoutModalOpen(false);
    setMode('surgery');
    notify('Iodine sponge selected — sweep the dashed sterile field to prep.', 'info');
    void speakClinicalCue(
      'dr-tan',
      'Time-Out confirmed. Start wide with the povidone-iodine sponge, then mark your elliptical incision.',
      true
    );
  }, [notify, speakClinicalCue]);

  const finishOperation = useCallback(
    (result: 'success' | 'failed') => {
      if (result === 'failed') {
        clinicalSfx.error();
        void speakClinicalCue(
          'dr-farah',
          'Blood loss reached critical threshold — senior team taking over resuscitation now.',
          false
        );
      } else {
        clinicalSfx.success();
        setProgress((prev) => ({ ...prev, operations: prev.operations + 1 }));
        void speakClinicalCue(
          'dr-tan',
          'Clean excision and tidy closure, Doctor! Mr. Lim is stable and ready for recovery.',
          false
        );
      }
      setOutcome(result);
      setEndedAt(performance.now());
      setActiveTool(null);
      setTraction(null);
      setMode('results');
    },
    [speakClinicalCue]
  );

  // Surgery vitals + timer tick
  useEffect(() => {
    if (mode !== 'surgery') return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      setClockTick((n) => n + 1);

      setVitals((prev) => {
        const nextBlood = prev.bloodLoss + bleedRateRef.current * dt;
        const stress = anesthetizedRef.current ? 0 : 18;
        const shock = Math.max(0, nextBlood - 150);
        const targetHr = 74 + stress + shock * 0.12;
        const targetSys = 118 + stress * 0.9 - shock * 0.07;
        const targetDia = 76 + stress * 0.5 - shock * 0.04;
        const targetSpo2 = 98 - Math.max(0, nextBlood - 400) * 0.02;
        const k = 1 - Math.exp(-dt * 0.85);
        const next = {
          hr: prev.hr + (targetHr - prev.hr) * k,
          sys: prev.sys + (targetSys - prev.sys) * k,
          dia: prev.dia + (targetDia - prev.dia) * k,
          spo2: prev.spo2 + (targetSpo2 - prev.spo2) * k,
          bloodLoss: nextBlood,
        };
        if (nextBlood >= 220 && !bleedWarnedRef.current) {
          bleedWarnedRef.current = true;
          void speakClinicalCue(
            'dr-farah',
            'Blood loss is climbing, Doctor — press sterile gauze onto the bleeding margin for haemostasis!',
            true
          );
        }
        if (nextBlood >= FATAL_BLOOD_LOSS) {
          finishOperation('failed');
        }
        return next;
      });
    }, 100);
    return () => clearInterval(id);
  }, [mode, finishOperation, speakClinicalCue]);

  // Step metric progression & live ElevenLabs milestone cues
  const handleUpdateMetrics = useCallback(
    (patch: Partial<SurgeryMetrics>) => {
      setMetrics((prev) => {
        const merged = { ...prev, ...patch };
        const step = SURGERY_STEPS[stepIndexRef.current];
        if (!step || !step.check(merged)) return merged;

        clinicalSfx.success();
        if (step.onComplete?.anesthetized) setAnesthetized(true);
        if (step.onComplete?.bleedRate !== undefined) setBleedRate(step.onComplete.bleedRate);

        const nextIdx = stepIndexRef.current + 1;
        if (nextIdx >= SURGERY_STEPS.length) {
          setTimeout(() => finishOperation('success'), 260);
          return merged;
        }

        setStepIndex(nextIdx);
        const nextStep = SURGERY_STEPS[nextIdx];
        notify(`${step.title} complete — next: ${nextStep.title}.`, 'good');

        if (step.id === 'scrub') {
          void speakClinicalCue('nurse-mei', 'Field prepped cleanly. Skin marker is ready on your tray.', true);
        } else if (step.id === 'anesthesia') {
          void speakClinicalCue(
            'patient-lim',
            'The stinging settled down—feels properly numb now, Doctor. I am ready.',
            true
          );
        } else if (step.id === 'incision') {
          void speakClinicalCue(
            'dr-tan',
            'Nice even incision. Switch to forceps and lift the cyst capsule gently upward—use gauze if oozing obscures your view.',
            true
          );
        } else if (step.id === 'remove') {
          void speakClinicalCue(
            'dr-tan',
            'Intact capsule—clean extraction! Take the needle holder and close interrupted left to right.',
            true
          );
        } else if (step.id === 'suture') {
          void speakClinicalCue(
            'nurse-mei',
            'Wound edges nicely approximated and haemostasis achieved. Place the sterile gauze dressing to finish.',
            true
          );
        }

        return emptySurgeryMetrics();
      });
    },
    [finishOperation, notify, speakClinicalCue]
  );

  const handleMistake = useCallback(
    (text: string, penalty: number, bloodLossDelta = 0) => {
      clinicalSfx.error();
      setScore((s) => Math.max(0, s - penalty));
      setMistakes((prev) => [...prev, { atMs: performance.now() - startedAt, text, penalty }]);
      if (bloodLossDelta > 0) {
        setVitals((v) => ({ ...v, bloodLoss: v.bloodLoss + bloodLossDelta }));
      }
      notify(text, 'bad');
    },
    [notify, startedAt]
  );

  const handleHaemostasis = useCallback((reduction: number) => {
    setBleedRate((r) => Math.max(0.4, r - reduction));
  }, []);

  // Keyboard shortcuts during surgery & hospital
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === '?' && !e.repeat) {
        e.preventDefault();
        setManualOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape' && !e.repeat) {
        if (manualOpen) setManualOpen(false);
        else if (scrubModalOpen) setScrubModalOpen(false);
        else if (chartModalOpen) setChartModalOpen(false);
        else if (timeoutModalOpen) setTimeoutModalOpen(false);
        else if (conversation && mode === 'hospital') closeConversation();
        return;
      }
      if (mode === 'hospital' && e.code === 'KeyV' && !e.repeat) {
        setCameraMode((prev) => {
          const next = prev === 'follow' ? 'overview' : 'follow';
          envRef.current?.setCameraMode(next);
          return next;
        });
        return;
      }
      if (mode !== 'surgery') return;
      const num = Number(e.key);
      if (num >= 1 && num <= TOOL_ORDER.length) {
        clinicalSfx.click();
        const t = TOOL_ORDER[num - 1];
        setActiveTool((curr) => (curr === t ? null : t));
      } else if (e.key.toLowerCase() === 'h') {
        setHintsEnabled((v) => !v);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((v) => {
          clinicalSfx.setMuted(!v);
          return !v;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, manualOpen, scrubModalOpen, chartModalOpen, timeoutModalOpen, conversation, closeConversation]);

  // Voice mic toggle for live AI conversations
  const toggleMic = () => {
    if (isListening) {
      voiceEngine.stopListening(true);
      return;
    }
    setVoiceError(null);
    setInterimSpeech('');
    const targetSpeaker = conversation?.speaker ?? consultTarget;
    const started = voiceEngine.startListening({
      continuous: false,
      onInterim: (t) => setInterimSpeech(t),
      onTranscribingChange: (b) => setIsTranscribing(b),
      onFinal: (finalText) => {
        setIsListening(false);
        setInterimSpeech('');
        if (finalText.trim()) {
          void askHospitalSpeaker(targetSpeaker, finalText.trim(), 'doctor_question');
        }
      },
      onError: (_kind, reason) => {
        setIsListening(false);
        setIsTranscribing(false);
        setVoiceError(reason);
      },
      onEnd: () => setIsListening(false),
    });
    if (started) setIsListening(true);
  };

  const submitTyped = () => {
    const clean = typedMessage.trim();
    if (!clean || isThinking) return;
    const targetSpeaker = conversation?.speaker ?? consultTarget;
    setTypedMessage('');
    void askHospitalSpeaker(targetSpeaker, clean, 'doctor_question');
  };

  const objectives = useMemo(
    () => [
      { text: 'Check in with Nurse Aina at Reception', done: progress.checkedIn },
      { text: 'Review Mr. Lim’s chart at Bed 4 (Ward 3A)', done: progress.chartReviewed },
      { text: 'Complete surgical scrub in Scrub Room', done: progress.scrubbed },
      { text: 'Perform WHO Time-Out & operate in OT 1', done: progress.operations > 0 },
    ],
    [progress]
  );

  const currentStep = SURGERY_STEPS[stepIndex];
  const stepPct = currentStep ? Math.round(currentStep.progress(metrics) * 100) : 0;
  const allTimeoutChecked =
    timeoutChecks.identity && timeoutChecks.allergies && timeoutChecks.site && timeoutChecks.consent;

  // Debrief grading math
  const elapsedMs = Math.max(0, endedAt - startedAt);
  const timePenalty = Math.max(0, Math.round((elapsedMs / 1000 - 165) / 10));
  const bloodPenalty = Math.round(vitals.bloodLoss / 28);
  const finalScore = Math.max(0, score - timePenalty - bloodPenalty);
  const grade =
    outcome === 'failed'
      ? 'F'
      : finalScore >= 90
        ? 'S'
        : finalScore >= 75
          ? 'A'
          : finalScore >= 60
            ? 'B'
            : 'C';

  return (
    <div className="fixed inset-0 bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Walkable 3D Hospital World (kept mounted so returning from OR is instant) */}
      <div
        className="absolute inset-0"
        style={{ display: mode === 'hospital' ? 'block' : 'none' }}
      >
        <div ref={stageRef} className="w-full h-full relative" style={{ position: 'absolute', inset: 0 }} />

        {/* Top-left compact Objectives panel (zero clutter, zero redundant keybinds) */}
        <div className="fixed top-4 left-4 z-20 w-[290px] rounded-2xl bg-slate-950/80 backdrop-blur-md border border-white/15 px-4 py-3.5 shadow-xl">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Seri Medika · Surgical Wing</span>
          </div>
          <h2 className="text-sm font-bold text-white mt-0.5 mb-2.5">Clinical Objectives</h2>
          <ul className="space-y-1.5 text-xs">
            {objectives.map((item) => (
              <li
                key={item.text}
                className={`flex items-start gap-2 ${item.done ? 'text-emerald-300/80 line-through' : 'text-slate-200'}`}
              >
                <span className="mt-0.5 shrink-0">
                  {item.done ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <span className="w-3 h-3 rounded-full border border-slate-400 inline-block" />
                  )}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
          {progress.scrubbed && (
            <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Scrubbed In · Sterile Cap &amp; Mask On</span>
            </div>
          )}
        </div>

        {/* Top-right sleek utility controls matching main CareerSim */}
        <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = cameraMode === 'follow' ? 'overview' : 'follow';
              setCameraMode(next);
              envRef.current?.setCameraMode(next);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-900 backdrop-blur-md border border-white/15 text-xs font-semibold text-slate-100 shadow-lg cursor-pointer transition"
          >
            <Eye className="w-3.5 h-3.5 text-teal-300" />
            <span>{cameraMode === 'overview' ? 'Follow View' : 'Floor Overview'}</span>
          </button>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            aria-label="Controls Manual"
            className="w-9 h-9 rounded-xl bg-slate-950/80 hover:bg-slate-900 backdrop-blur-md border border-white/15 flex items-center justify-center text-slate-100 shadow-lg cursor-pointer transition"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              voiceEngine.stopSpeaking();
              voiceEngine.stopListening(false);
              onExitToRoles();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 hover:bg-white text-slate-950 font-bold text-xs shadow-lg cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Roles</span>
          </button>
        </div>
      </div>

      {/* Close-up Hands-On Operating Theatre 1 */}
      {mode === 'surgery' && (
        <div className="absolute inset-0">
          <DoctorSurgeryViewport
            runId={runId}
            stepIndex={stepIndex}
            activeTool={activeTool}
            hintsEnabled={hintsEnabled}
            bleedRate={bleedRate}
            onSelectTool={(t) => setActiveTool(t)}
            onUpdateMetrics={handleUpdateMetrics}
            onMistake={handleMistake}
            onNotify={notify}
            onHaemostasis={handleHaemostasis}
            onTractionState={setTraction}
          />

          {/* Top-left Clean English Procedure Step HUD */}
          {currentStep && (
            <div className="fixed top-4 left-4 z-20 w-[328px] rounded-2xl bg-slate-950/86 backdrop-blur-md border border-white/14 p-4 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
                <span>
                  Step {stepIndex + 1} / {SURGERY_STEPS.length}
                </span>
                <span className="font-mono text-slate-300" data-tick={clockTick}>
                  {formatDuration(performance.now() - startedAt)}
                </span>
              </div>
              <h2 className="text-base font-bold text-white mt-1">{currentStep.title}</h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{currentStep.instruction}</p>

              {hintsEnabled && (
                <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-sky-500/12 border border-sky-400/25 text-[11px] text-sky-200">
                  Recommended: <b>{TOOL_META[currentStep.tool].name}</b> (key{' '}
                  {TOOL_ORDER.indexOf(currentStep.tool) + 1})
                </div>
              )}

              <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${stepPct}%` }}
                />
              </div>

              <div className="flex items-center gap-1 mt-3">
                {SURGERY_STEPS.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`flex-1 text-center py-1 rounded-md text-[10px] font-semibold ${
                      idx < stepIndex
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : idx === stepIndex
                          ? 'bg-sky-500/25 text-white ring-1 ring-sky-400/50'
                          : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {s.shortTitle}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2.5 pt-2 border-t border-white/10">
                <span>
                  Technique <b className="text-white">{score}</b>
                </span>
                <span>
                  Mistakes <b className={mistakes.length ? 'text-rose-400' : 'text-emerald-300'}>{mistakes.length}</b>
                </span>
                <span>
                  Haemostasis <b className="text-sky-300">{metrics.haemostasisBlots}</b>
                </span>
              </div>
            </div>
          )}

          {/* Live Cyst Traction Gauge while dragging upward with forceps */}
          {traction?.active && (
            <div className="fixed top-6 left-1/2 -translate-x-1/2 z-30 w-72 rounded-xl bg-slate-950/90 border border-sky-400/40 px-4 py-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                <span className="text-sky-200">Upward Cyst Traction</span>
                <span className={traction.tension > 0.78 ? 'text-rose-400' : 'text-emerald-300'}>
                  {Math.round(traction.progress * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${traction.progress * 100}%`,
                    backgroundColor: traction.tension > 0.78 ? '#f43f5e' : '#10b981',
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                {traction.tension > 0.78 ? 'Pull gentler to protect capsule!' : 'Steady upward lift — looking clean.'}
              </p>
            </div>
          )}

          {/* Top-right ECG Vitals Monitor + Utility Buttons */}
          <div className="fixed top-4 right-4 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHintsEnabled((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer"
              >
                {hintsEnabled ? 'Hints On' : 'Hints Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMuted((v) => {
                    clinicalSfx.setMuted(!v);
                    return !v;
                  });
                }}
                aria-label="Toggle audio"
                className="p-2 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-200 cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                aria-label="Surgical Controls"
                className="p-2 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-slate-200 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  voiceEngine.stopSpeaking();
                  setActiveTool(null);
                  setMode('hospital');
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-950 font-bold text-[11px] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Hospital</span>
              </button>
            </div>
            <VitalsMonitorCard vitals={vitals} active={mode === 'surgery'} />
          </div>

          {/* Bottom Clean English Instrument Dock (7 Blender instruments) */}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/14 shadow-2xl">
            {TOOL_ORDER.map((toolId, idx) => {
              const isSelected = activeTool === toolId;
              const isSuggested = hintsEnabled && currentStep?.tool === toolId;
              return (
                <button
                  key={toolId}
                  type="button"
                  onClick={() => {
                    clinicalSfx.click();
                    setActiveTool(isSelected ? null : toolId);
                  }}
                  title={TOOL_META[toolId].hint}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 shadow-md'
                      : isSuggested
                        ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/60 hover:bg-sky-500/30'
                        : 'bg-white/5 text-slate-200 hover:bg-white/12'
                  }`}
                >
                  <kbd
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      isSelected ? 'bg-slate-950/20 text-slate-950' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </kbd>
                  <span>{TOOL_META[toolId].short}</span>
                </button>
              );
            })}
          </div>

          {/* Always-Ready Intraoperative Mic + Text Consult Bar (bottom-left above instrument dock) */}
          {!conversation && (
            <div className="fixed bottom-20 left-4 z-20 w-[min(430px,92vw)] rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/14 px-3 py-2.5 shadow-xl space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 font-semibold mr-0.5">OT Team:</span>
                {(['dr-tan', 'dr-farah', 'nurse-mei', 'patient-lim'] as DoctorSpeakerId[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setConsultTarget(sp)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                      consultTarget === sp
                        ? 'bg-teal-400 text-slate-950'
                        : 'bg-white/8 hover:bg-white/16 text-slate-200'
                    }`}
                  >
                    {sp === 'dr-tan'
                      ? 'Dr. Tan'
                      : sp === 'dr-farah'
                        ? 'Dr. Farah'
                        : sp === 'nurse-mei'
                          ? 'Nurse Mei'
                          : 'Mr. Lim'}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMic}
                  disabled={isThinking || isTranscribing}
                  aria-label={isListening ? 'Stop mic' : 'Use mic'}
                  className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                    isListening
                      ? 'bg-rose-500 border-rose-400 text-white animate-pulse'
                      : 'bg-white/8 hover:bg-white/16 border-white/15 text-slate-100'
                  }`}
                >
                  {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <input
                  type="text"
                  aria-label="Speak or type to OT team"
                  value={isListening ? interimSpeech || 'Listening…' : typedMessage}
                  disabled={isListening || isThinking}
                  onChange={(e) => setTypedMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitTyped();
                    }
                  }}
                  placeholder={
                    isTranscribing
                      ? 'Transcribing speech…'
                      : `Speak or type to ${
                          consultTarget === 'dr-tan'
                            ? 'Dr. Tan'
                            : consultTarget === 'dr-farah'
                              ? 'Dr. Farah'
                              : consultTarget === 'nurse-mei'
                                ? 'Nurse Mei'
                                : 'Mr. Lim'
                        }…`
                  }
                  className="flex-1 rounded-xl bg-white/8 border border-white/14 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-400/60 select-text"
                />
                <button
                  type="button"
                  onClick={submitTyped}
                  disabled={!typedMessage.trim() || isThinking}
                  aria-label="Send message to OT team"
                  className="px-2.5 py-1.5 rounded-xl bg-teal-400 hover:bg-teal-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
              {voiceError && <p className="text-[11px] text-amber-300">{voiceError}</p>}
            </div>
          )}
        </div>
      )}

      {/* Live AI + ElevenLabs Voice & Text Conversation Card (Hospital & Surgery) */}
      {conversation && mode !== 'results' && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 w-[min(680px,94vw)] rounded-2xl bg-slate-950/92 backdrop-blur-md border border-white/15 px-5 py-4 shadow-2xl ${
            mode === 'surgery' ? 'bottom-20' : 'bottom-5'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">{conversation.speakerName}</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-400/25">
                  {conversation.speakerRole}
                </span>
                {conversation.isSpeaking && (
                  <span className="flex items-center gap-1 text-[11px] text-emerald-300 font-semibold">
                    <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                    Speaking
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-100 mt-1.5 leading-relaxed">{conversation.text}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  voiceEngine.repeatSpeech(conversation.speaker, conversation.text, conversation.audioId)
                }
                title="Replay voice"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeConversation}
                aria-label="Close conversation"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick clinical follow-ups */}
          {conversation.quickReplies.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {conversation.quickReplies.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isThinking}
                  onClick={() => void askHospitalSpeaker(conversation.speaker, q, 'doctor_question')}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] text-slate-200 cursor-pointer transition"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Voice Mic + Text Input */}
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={toggleMic}
              disabled={isThinking || isTranscribing}
              className={`p-2.5 rounded-xl border transition cursor-pointer ${
                isListening
                  ? 'bg-rose-500 border-rose-400 text-white animate-pulse'
                  : 'bg-white/8 hover:bg-white/15 border-white/15 text-slate-200'
              }`}
              title={isListening ? 'Stop recording' : 'Speak to colleague'}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={isListening ? interimSpeech || 'Listening…' : typedMessage}
              disabled={isListening || isThinking}
              onChange={(e) => setTypedMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitTyped();
                }
              }}
              placeholder={
                isTranscribing
                  ? 'Transcribing voice…'
                  : isThinking
                    ? 'Colleague is responding…'
                    : `Ask ${conversation.speakerName} by voice or text…`
              }
              className="flex-1 rounded-xl bg-white/8 border border-white/14 px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-400/60"
            />
            <button
              type="button"
              onClick={submitTyped}
              disabled={!typedMessage.trim() || isThinking}
              className="px-3.5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>
          {voiceError && <p className="text-[11px] text-amber-300 mt-1.5">{voiceError}</p>}
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl text-xs font-semibold shadow-xl border backdrop-blur-md ${
            toast.kind === 'good'
              ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-200'
              : toast.kind === 'bad'
                ? 'bg-rose-950/90 border-rose-400/40 text-rose-200'
                : 'bg-slate-900/90 border-white/15 text-slate-100'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Hands-On Surgical Hand Scrub Modal */}
      {scrubModalOpen && (
        <ScrubHandsOnModal
          onClose={() => setScrubModalOpen(false)}
          onComplete={() => {
            setScrubModalOpen(false);
            setProgress((prev) => ({ ...prev, scrubbed: true }));
            if (playerCapRef.current) playerCapRef.current.visible = true;
            notify('Surgically scrubbed in — cap, mask, and sterile gown ready.', 'good');
            void speakClinicalCue(
              'nurse-mei',
              'Good scrub technique, Doctor. Keep your hands above waist level and head straight into Operating Theatre 1.',
              true
            );
          }}
        />
      )}

      {/* Hands-On Pre-Op Patient Chart Modal (Bed 4) */}
      {chartModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
                  Ward 3A · Bed 4 Pre-Op Chart
                </p>
                <h2 className="text-lg font-bold text-white">Mr. Lim Wei Jie, 42</h2>
              </div>
              <button
                type="button"
                onClick={() => setChartModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs text-slate-200 leading-relaxed">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Diagnosis</span>
                  <b>2 cm benign epidermoid cyst</b>
                  <span className="block text-slate-400 mt-0.5">Anterior abdominal wall (6 months)</span>
                </div>
                <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Allergies</span>
                  <b className="text-emerald-300">NKDA (No Known Drug Allergies)</b>
                  <span className="block text-slate-400 mt-0.5">Safe for 1% lignocaine local block</span>
                </div>
              </div>
              <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Pre-Op Clearance</span>
                <p className="mt-1">
                  Fasting since midnight. Written surgical consent signed. Baseline vitals: HR 92 bpm, NIBP 134/86,
                  SpO₂ 98%. Transferred to Operating Theatre 1.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setChartModalOpen(false);
                  notify('Bed 4 chart verified — proceed to Scrub Room.', 'good');
                }}
                className="px-4 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Confirm Chart Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hands-On WHO Surgical Safety Time-Out Modal */}
      {timeoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300 flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Operating Theatre 1 · WHO Surgical Safety Time-Out</span>
                </p>
                <h2 className="text-xl font-bold text-white mt-0.5">Abdominal Epidermoid Cyst Excision</h2>
              </div>
              <button
                type="button"
                onClick={() => setTimeoutModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 mt-3 leading-relaxed">
              Before touching the sterile tray, actively verify every WHO Time-Out item with Dr. Farah and Mr. Lim:
            </p>

            <div className="mt-3 space-y-2">
              {(
                [
                  ['identity', 'Patient Identity Verified: Mr. Lim Wei Jie (42, M)'],
                  ['allergies', 'Allergy Status Confirmed: NKDA — cleared for 1% lignocaine local infiltration'],
                  ['site', 'Surgical Site & Procedure: Anterior abdomen, 2 cm epidermoid cyst excision'],
                  ['consent', 'Fasting & Consent: Nil by mouth since midnight, written consent signed'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition ${
                    timeoutChecks[key]
                      ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={timeoutChecks[key]}
                    onChange={(e) => {
                      clinicalSfx.click();
                      setTimeoutChecks((prev) => ({ ...prev, [key]: e.target.checked }));
                    }}
                    className="w-4 h-4 accent-emerald-400"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-white/5 border border-white/10 p-3 text-[11px] text-slate-300">
              <b className="text-white">Hands-On Surgery Guide:</b> Pick instruments off the Mayo tray or press{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white">1</kbd>–
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white">7</kbd>. Hold syringe targets until
              wheals inflate, press gauze on active bleeding for haemostasis, lift the cyst steadily upward, and drag
              across each suture target left to right.
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setTimeoutModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 font-semibold text-xs cursor-pointer"
              >
                Not Yet
              </button>
              <button
                type="button"
                disabled={!allTimeoutChecked}
                onClick={() => {
                  setProgress((prev) => ({ ...prev, timeoutDone: true }));
                  startOperation();
                }}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs transition ${
                  allTimeoutChecked
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg cursor-pointer'
                    : 'bg-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                {allTimeoutChecked ? 'Confirm Time-Out & Begin Surgery' : 'Check All 4 Items First'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Op Clinical Debrief Screen */}
      {mode === 'results' && (
        <div className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl my-auto">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-300">
              {outcome === 'failed' ? 'Critical Blood Loss · Emergency Takeover' : 'Operation Complete · Post-Op Debrief'}
            </p>
            <div className="flex items-center justify-between mt-2">
              <h2 className="text-2xl font-black text-white">
                {outcome === 'failed' ? 'Case Interrupted' : 'Mr. Lim Stable in Recovery'}
              </h2>
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl font-black ${
                  grade === 'F'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                }`}
              >
                {grade}
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-white/5 border border-white/10 divide-y divide-white/10 text-xs">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-300">Surgical Technique Score</span>
                <b className="text-white">{score}</b>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-300">Operating Time ({formatDuration(elapsedMs)})</span>
                <b className="text-slate-200">−{timePenalty}</b>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-slate-300">Estimated Blood Loss ({Math.round(vitals.bloodLoss)} ml)</span>
                <b className="text-slate-200">−{bloodPenalty}</b>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm font-bold">
                <span className="text-white">Final Clinical Score</span>
                <span className="text-teal-300">{outcome === 'failed' ? '—' : `${finalScore} / 100`}</span>
              </div>
            </div>

            {mistakes.length > 0 && (
              <div className="mt-4 rounded-xl bg-rose-950/35 border border-rose-400/25 p-3.5">
                <h3 className="text-xs font-bold text-rose-200 mb-2">
                  Clinical Notes &amp; Deductions ({mistakes.length})
                </h3>
                <ul className="space-y-1 text-[11px] text-rose-100/90 max-h-32 overflow-y-auto">
                  {mistakes.map((m, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-2">
                      <span>
                        <span className="font-mono text-rose-300/80 mr-1.5">{formatDuration(m.atMs)}</span>
                        {m.text}
                      </span>
                      <b className="text-rose-300 shrink-0">−{m.penalty}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={startOperation}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Operate Again
              </button>
              <button
                type="button"
                onClick={() => setMode('hospital')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer"
              >
                Return to Hospital
              </button>
              <button
                type="button"
                onClick={() => {
                  voiceEngine.stopSpeaking();
                  onExitToRoles();
                }}
                className="py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Role Select
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Controls Manual Modal (? icon) */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">Doctor Simulation Controls</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-200">
              <div>
                <p className="font-bold text-teal-300 uppercase text-[10px] tracking-wider mb-1">
                  Hospital Floor
                </p>
                <p>• Move with <b>W A S D</b> / Arrow keys or click the floor to walk.</p>
                <p>• Drag to orbit camera · Scroll to zoom · Press <b>V</b> for Floor Overview.</p>
                <p>• Press <b>E</b> (or click prompts) near staff, Bed 4 chart, Scrub Sink, or OT 1 table.</p>
                <p>• Use Voice Mic or text to consult any doctor, nurse, or patient live.</p>
              </div>
              <div>
                <p className="font-bold text-teal-300 uppercase text-[10px] tracking-wider mb-1">
                  Operating Theatre 1
                </p>
                <p>• Click tools on the 3D Mayo tray or press keys <b>1–7</b>.</p>
                <p>• <b>Hold</b> syringe on targets to raise lignocaine wheals.</p>
                <p>• <b>Hold Gauze (7)</b> on pooled blood anytime during bleeding for haemostasis.</p>
                <p>• <b>Drag upward</b> gently with Forceps (5) to extract the cyst intact.</p>
                <p>• <b>Drag across</b> each suture target (6) left to right to stitch closed.</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-4 py-2 rounded-xl bg-white text-slate-950 font-bold text-xs cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
