import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
// The teammates' shared walkable environment engine (background/README.md).
import { createOfficeEnvironment } from '../../../background/src/index.js';
import { useGame } from '../procedure/store';
import { sfx } from '../fx/audio';
import { hospitalAssets, hospitalPlaceholders } from './assets';
import { DOORS, hospitalLayout, WARD_BEDS } from './layout';
import { addWallTrim, createDoors, halfHeightCutaways } from './doors';
import { addBedPatient, addTablePatient } from './patients';
import { createPerson, type Person } from './characters';
import { dialogFor, objectives, PLAYER, SCRUB_STEPS, SPEAKER_NPC, STAFF, SURGICAL_PATIENT, VISITOR, WARD_PATIENTS, WARD_ROUND, type Dialog } from './script';
import { Briefing } from '../ui/Screens';

type Env = ReturnType<typeof createOfficeEnvironment>;
const BASE = import.meta.env.BASE_URL;

/**
 * Clinical colours over the engine's office palette. Its materials are unnamed, so walls are
 * matched by their original colour (background/src/world/materials.js) and floors by mesh name.
 */
function hospitalPalette(scene: THREE.Object3D) {
  const byColor: Record<string, string> = {
    eceae4: '#f3f6f4', // wall -> clean white (the teal dado band gives the contrast)
    '3e5a57': '#2f8fa3', // wallAccent -> hospital teal (feature wall behind the nurse station)
    '7c7f80': '#6f8a87', // skirting
  };
  const floors: Record<string, string> = { 'floor:floor': '#cfd8d8', 'floor:ward-floor': '#e3cfa9', 'floor:or-floor': '#b9d3ca' };
  const done = new Set<THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (floors[mesh.name]) m.color.set(floors[mesh.name]);
    else if (m?.color && !done.has(m) && byColor[m.color.getHexString()]) m.color.set(byColor[m.color.getHexString()]);
    done.add(m);
  });
}

/** The first page: walk around Seri Medika Hospital; the operating table starts the operation. */
export function HospitalWorld({ active }: { active: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const env = useRef<Env | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [scrubStep, setScrubStep] = useState<number | null>(null);
  const progress = useGame((s) => s.hospital);
  const activeRef = useRef(active);
  activeRef.current = active;
  /** Animated people: engine NPC id (or 'player' / 'visitor') -> person. */
  const people = useRef(new Map<string, Person>());
  const talkingTo = useRef<string | null>(null);
  const playerCap = useRef<THREE.Object3D | null>(null);

  // Create the environment once; it stays alive (paused) during the operation.
  useEffect(() => {
    const office = createOfficeEnvironment(stage.current!, {
      layout: hospitalLayout,
      assets: hospitalAssets,
      placeholderBuilders: hospitalPlaceholders,
      assetBaseUrl: BASE,
      markers: 'nearby',
      onInteract: (e: { id: string }) => handleInteract(e.id),
    });
    env.current = office;
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { hospitalEnv: office, hospitalPeople: people.current });

    let raf = 0;
    let alive = true;
    let doors: ReturnType<typeof createDoors> | null = null;
    office.ready
      .then(async () => {
        const root = office.scene;
        root.background = new THREE.Color('#c3d3dc');
        hospitalPalette(root);
        addWallTrim(root, hospitalLayout.walls, hospitalLayout.room.wallThickness);
        halfHeightCutaways(root, hospitalLayout.walls, hospitalLayout.room.wallThickness);
        doors = createDoors(root, DOORS);

        // Frame loop: doors, and idle/walk animation from each person's ground speed.
        const player = office.getPlayer();
        const pos = new THREE.Vector3();
        const lastPos = new Map<string, THREE.Vector3>();
        const holderOf = (key: string) => (key === 'player' ? player : key === 'visitor' ? null : office.getNpc(key));
        let last = performance.now();
        const tick = (now: number) => {
          raf = requestAnimationFrame(tick);
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          if (!activeRef.current) return;
          doors?.update(player.getWorldPosition(pos), dt);
          for (const [key, person] of people.current) {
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
        // Patients: lying in bed and on the operating table.
        for (const { n } of WARD_BEDS) {
          const bed = office.getObject(`ward-bed-${n}`);
          if (bed && WARD_PATIENTS[n]) jobs.push(addBedPatient(bed, WARD_PATIENTS[n].character, BASE));
        }
        const table = office.getObject('or-table');
        if (table) jobs.push(addTablePatient(table, SURGICAL_PATIENT.character, BASE));
        // Staff: real, animated characters in scrubs in place of the engine's simple figures.
        Object.entries(STAFF).forEach(([npcId, cast], i) =>
          jobs.push(
            createPerson(cast.character, BASE, cast.dress, i * 0.7).then(({ person, model }) => {
              office.setNpcModel(npcId, model);
              people.current.set(npcId, person);
            }),
          ),
        );
        // You.
        jobs.push(
          createPerson(PLAYER.character, BASE, { ...PLAYER.dress, capMask: true }).then(({ person, model }) => {
            playerCap.current = model.getObjectByName('cap-mask') ?? null;
            if (playerCap.current) playerCap.current.visible = useGame.getState().hospital.scrubbed;
            office.setPlayerModel(model);
            people.current.set('player', person);
          }),
        );
        // A visitor at bed 2, in everyday clothes.
        const visitorBed = office.getObject(`ward-bed-${VISITOR.bed}`);
        if (visitorBed)
          jobs.push(
            createPerson(VISITOR.character, BASE, {}, 1.3).then(({ person, model }) => {
              model.position.set(-0.95, 0, 0.1);
              model.rotation.y = Math.PI / 2;
              visitorBed.add(model);
              people.current.set('visitor', person);
            }),
          );
        const results = await Promise.allSettled(jobs);
        results.forEach((r) => r.status === 'rejected' && console.warn('[hospital] character failed to load', r.reason));
        office.refreshShadows();

        // Nurse Ravi does his rounds in the ward (pauses while you talk to him).
        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
        for (let i = 1; alive; i = (i + 1) % WARD_ROUND.length) {
          await sleep(4500);
          if (!alive) break;
          if (!activeRef.current || talkingTo.current === 'nurse-ward') continue;
          const stop = WARD_ROUND[i];
          await office.moveNpc('nurse-ward', [stop.at], { speed: 1.1, rotationY: stop.face });
        }
      })
      .catch((err: unknown) => console.error('[hospital] environment failed', err));

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      doors?.dispose();
      office.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause rendering and input while the operation screen is up.
  useEffect(() => {
    const office = env.current;
    if (!office) return;
    if (active) {
      office.resume();
      office.setInputEnabled(true);
    } else {
      office.setInputEnabled(false);
      office.pause();
    }
  }, [active]);

  const lockInput = (locked: boolean) => env.current?.setInputEnabled(!locked);

  function handleInteract(id: string) {
    const p = useGame.getState().hospital;
    if (id === 'scrub-sink') {
      if (p.scrubbed) return openDialog({ speaker: 'Scrub sink', lines: ['You are already scrubbed. Keep your hands above your elbows!'] });
      return startScrub();
    }
    if (id === 'operating-table') {
      if (!p.scrubbed) return openDialog(dialogFor('dr-farah', p)!);
      lockInput(true);
      setBriefing(true);
      return;
    }
    const d = dialogFor(id, p);
    if (!d) return;
    const npcId = SPEAKER_NPC[id];
    if (npcId) faceAndTalk(npcId);
    openDialog(d);
  }

  /** Turn an NPC towards you and start a talking gesture. */
  function faceAndTalk(npcId: string) {
    const office = env.current;
    const npc = office?.getNpc(npcId);
    if (!office || !npc) return;
    talkingTo.current = npcId;
    const [px, , pz] = office.getPlayerPosition();
    const deg = (Math.atan2(px - npc.position.x, pz - npc.position.z) * 180) / Math.PI;
    office.placeNpc(npcId, [npc.position.x, npc.position.z], deg);
    people.current.get(npcId)?.play('Talk_Gesture');
  }

  function openDialog(d: Dialog) {
    sfx.unlock();
    lockInput(true);
    setDialog(d);
  }

  function closeDialog() {
    if (talkingTo.current) people.current.get(talkingTo.current)?.play('Nod_Agree');
    talkingTo.current = null;
    if (dialog?.effect) useGame.getState().setHospital(dialog.effect);
    setDialog(null);
    lockInput(false);
  }

  function startScrub() {
    sfx.unlock();
    lockInput(true);
    setScrubStep(0);
  }

  // Scrub sequence: one step every 0.9 s.
  useEffect(() => {
    if (scrubStep === null) return;
    if (scrubStep >= SCRUB_STEPS.length) {
      sfx.success();
      useGame.getState().setHospital({ scrubbed: true });
      if (playerCap.current) playerCap.current.visible = true; // cap and mask on
      const t = setTimeout(() => {
        setScrubStep(null);
        lockInput(false);
      }, 700);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      sfx.click();
      setScrubStep(scrubStep + 1);
    }, 900);
    return () => clearTimeout(t);
  }, [scrubStep]);

  // Keyboard: Enter / Space / Esc closes the dialog.
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (['Enter', ' ', 'Escape', 'e', 'E'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        closeDialog();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="hospital" style={{ display: active ? 'block' : 'none' }}>
      {/* inline position: the engine adds .cs-office { position: relative } to this element */}
      <div ref={stage} className="hospital-stage" style={{ position: 'absolute', inset: 0 }} />

      <div className="panel objectives">
        <p className="eyebrow">Seri Medika Hospital · Day one</p>
        <h3>Objectives</h3>
        <ul>
          {objectives(progress).map((o) => (
            <li key={o.text} className={o.done ? 'done' : ''}>
              <span>{o.done ? '✓' : '○'}</span> {o.text}
            </li>
          ))}
        </ul>
        <p className="keys">
          <kbd>W A S D</kbd> walk · <kbd>E</kbd> interact · drag to look · <kbd>V</kbd> overview
        </p>
      </div>

      {dialog && (
        <div className="dialog" onClick={closeDialog}>
          <div className="who">
            <b>{dialog.speaker}</b>
            {dialog.role && <span>{dialog.role}</span>}
          </div>
          {dialog.lines.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          <small>Click or press Enter to continue</small>
        </div>
      )}

      {scrubStep !== null && (
        <div className="overlay">
          <div className="card scrub">
            <p className="eyebrow">Surgical hand wash · 外科洗手</p>
            <h2>{scrubStep >= SCRUB_STEPS.length ? 'Scrubbed in ✓' : 'Scrubbing in…'}</h2>
            <ol>
              {SCRUB_STEPS.map((s, i) => (
                <li key={s} className={i < scrubStep ? 'done' : i === scrubStep ? 'now' : ''}>
                  {s}
                </li>
              ))}
            </ol>
            <div className="bar">
              <i style={{ width: `${(Math.min(scrubStep, SCRUB_STEPS.length) / SCRUB_STEPS.length) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {briefing && (
        <Briefing
          onBegin={() => {
            setBriefing(false);
            useGame.getState().start();
          }}
          onClose={() => {
            setBriefing(false);
            lockInput(false);
          }}
        />
      )}
    </div>
  );
}
