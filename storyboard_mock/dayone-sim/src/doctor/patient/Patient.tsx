import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CanvasTexture, Mesh, SRGBColorSpace, type Vector2, type Vector3 } from 'three';
import { RoundedBox } from '@react-three/drei';
import { Model } from '../assets/Model';
import { useGame } from '../procedure/store';
import { STEPS, stepIndexOf } from '../procedure/steps';
import { TOOL_LABEL } from '../procedure/tools';
import { blood } from '../fx/BloodFX';
import { sfx } from '../fx/audio';
import {
  ANESTHESIA_POINTS,
  BODY_HEIGHT,
  CANVAS_H,
  CANVAS_W,
  CYST_RADIUS,
  GUIDE_SAMPLES,
  SCRUB_AREA,
  SITE,
  SUTURE_POINTS,
  TABLE_TOP,
  dist,
  distToGuide,
  siteToWorld,
  type P,
} from './site';
import { SCRUB_COLS, SCRUB_DAB_RADIUS, SCRUB_ROWS, drawSkin, newSkin } from './skin';

// Tuning (meters, m/s).
const HIT_TOL = 0.008; // how close a stroke must pass to a guide sample
const MARK_STRAY = 0.014;
const CUT_STRAY = 0.01;
const CUT_MAX_SPEED = 0.35;
const CLICK_TOL = 0.012;

const IDX = {
  incision: stepIndexOf('incision'),
  remove: stepIndexOf('remove'),
};

type Controls = { enabled: boolean } | null;

const DRAPE = '#3d86a8';

export function Patient() {
  const controls = useThree((s) => s.controls) as unknown as Controls;
  const stepIndex = useGame((s) => s.stepIndex);

  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return { canvas, texture };
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const skin = useRef(newSkin());
  const stroke = useRef({
    drawing: false,
    stepId: null as string | null, // the step the current drag started in
    points: null as P[] | null,
    strayed: false,
    tooFast: false,
    speedRef: null as { p: P; t: number } | null,
    lastBloodAt: null as P | null,
    hits: GUIDE_SAMPLES.map(() => false),
  });

  const redraw = useCallback(() => {
    drawSkin(canvas.getContext('2d')!, skin.current, STEPS[useGame.getState().stepIndex]?.id);
    texture.needsUpdate = true;
  }, [canvas, texture]);

  // Step transitions: derive wound state and reset per-step stroke tracking.
  useEffect(() => {
    skin.current.opened = stepIndex > IDX.incision;
    stroke.current.hits = GUIDE_SAMPLES.map(() => false);
    redraw();
  }, [stepIndex, redraw]);

  const endStroke = useCallback(() => {
    const s = stroke.current;
    if (!s.drawing) return;
    s.drawing = false;
    s.stepId = null;
    s.points = null;
    s.strayed = false;
    s.tooFast = false;
    s.speedRef = null;
    if (controls) controls.enabled = true;
  }, [controls]);

  useEffect(() => {
    window.addEventListener('pointerup', endStroke);
    window.addEventListener('pointercancel', endStroke);
    return () => {
      window.removeEventListener('pointerup', endStroke);
      window.removeEventListener('pointercancel', endStroke);
    };
  }, [endStroke]);

  const toSite = (uv: Vector2): P => ({ x: (uv.x - 0.5) * SITE.width, y: (uv.y - 0.5) * SITE.height });

  /** Continuous (drag) interactions: scrub, mark, incision. */
  const drag = (p: P, world: Vector3) => {
    const g = useGame.getState();
    const id = STEPS[g.stepIndex].id;
    const s = stroke.current;
    const sk = skin.current;
    // A drag that completed its step must not spill into the next one (e.g. scrub -> marker lines).
    if (s.stepId !== id) return;

    if (id === 'scrub') {
      const last = sk.scrubDabs[sk.scrubDabs.length - 1];
      if (last && dist(last, p) < 0.004) return;
      sk.scrubDabs.push(p);
      for (let r = 0; r < SCRUB_ROWS; r++) {
        for (let c = 0; c < SCRUB_COLS; c++) {
          const cell = {
            x: SCRUB_AREA.minX + (c + 0.5) * SCRUB_AREA.cell,
            y: SCRUB_AREA.minY + (r + 0.5) * SCRUB_AREA.cell,
          };
          if (dist(cell, p) <= SCRUB_DAB_RADIUS) sk.scrubCells.add(r * SCRUB_COLS + c);
        }
      }
      redraw();
      g.updateMetrics({ coverage: sk.scrubCells.size / (SCRUB_COLS * SCRUB_ROWS) });
      return;
    }

    // mark / incision: trace the guide.
    if (!s.points) {
      s.points = [];
      (id === 'mark' ? sk.markStrokes : sk.cutStrokes).push(s.points);
    }
    const prev = s.points[s.points.length - 1];
    if (prev && dist(prev, p) < 0.0015) return;
    s.points.push(p);

    const off = distToGuide(p);
    if (id === 'mark' && off > MARK_STRAY && !s.strayed) {
      s.strayed = true;
      g.mistake('Marker strayed off the guide line', 2);
    }
    if (id === 'incision') {
      const now = performance.now();
      if (!s.speedRef) s.speedRef = { p, t: now };
      else if (now - s.speedRef.t >= 80) {
        const speed = dist(p, s.speedRef.p) / ((now - s.speedRef.t) / 1000);
        s.speedRef = { p, t: now };
        if (speed > CUT_MAX_SPEED && !s.tooFast) {
          s.tooFast = true;
          g.mistake('Cutting too fast: tissue tearing', 5, 30);
          blood.spawn(world, 10);
        }
      }
      if (off > CUT_STRAY && !s.strayed) {
        s.strayed = true;
        g.mistake('Cut strayed off the line: vessel nicked', 8, 60);
        blood.spawn(world, 18);
      }
      if (!s.lastBloodAt || dist(s.lastBloodAt, p) > 0.012) {
        s.lastBloodAt = p;
        blood.spawn(world, 2);
      }
    }

    GUIDE_SAMPLES.forEach((q, i) => {
      if (!s.hits[i] && dist(q, p) <= HIT_TOL) s.hits[i] = true;
    });
    redraw();
    g.updateMetrics({ coverage: s.hits.filter(Boolean).length / s.hits.length });
  };

  const nearest = (p: P, pts: P[]) => {
    let best = -1;
    let bestD = Infinity;
    pts.forEach((q, i) => {
      const d = dist(p, q);
      if (d < bestD) [best, bestD] = [i, d];
    });
    return bestD <= CLICK_TOL ? best : -1;
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const g = useGame.getState();
    if (g.paused || g.phase !== 'surgery' || !e.uv) return;
    const step = STEPS[g.stepIndex];
    if (!g.tool) return g.notify('Pick an instrument first (keys 1–7 or the tray)');
    if (g.tool !== step.tool) {
      return g.mistake(`Wrong instrument: the ${TOOL_LABEL[g.tool].en.toLowerCase()} is not for "${step.title}"`, 5);
    }
    const p = toSite(e.uv);
    const sk = skin.current;

    switch (step.id) {
      case 'scrub':
      case 'mark':
      case 'incision':
        stroke.current.drawing = true;
        stroke.current.stepId = step.id;
        if (controls) controls.enabled = false;
        drag(p, e.point);
        return;
      case 'anesthesia': {
        const i = nearest(p, ANESTHESIA_POINTS);
        if (i < 0) return g.notify('Inject at one of the blue circles');
        if (sk.injected.has(i)) return;
        sk.injected.add(i);
        sfx.click();
        redraw();
        return g.updateMetrics({ injections: sk.injected.size });
      }
      case 'suture': {
        const i = nearest(p, SUTURE_POINTS);
        if (i < 0) return g.notify('Click a blue stitch target');
        if (i < sk.stitches) return;
        if (i > sk.stitches) return g.mistake('Stitch out of order: work from left to right', 3);
        sk.stitches++;
        sfx.click();
        redraw();
        return g.updateMetrics({ stitched: sk.stitches });
      }
      case 'bandage':
        if (dist(p, { x: 0, y: 0 }) > 0.06) return g.notify('Place the gauze over the wound');
        sk.bandaged = true;
        redraw();
        return g.updateMetrics({ bandaged: true });
      case 'remove':
        return g.notify('Grab the cyst itself');
    }
  };

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!useGame.getState().paused && stroke.current.drawing && e.uv) drag(toSite(e.uv), e.point);
  };

  const bodyLen = 1.7;
  return (
    <group>
      {/* Body + drape (replace via manifest "patient"). */}
      <group position={[0, TABLE_TOP, 0]}>
        <Model id="patient">
          {/* Draped body */}
          <RoundedBox args={[bodyLen, BODY_HEIGHT, 0.5]} radius={0.06} smoothness={4} position={[-0.1, BODY_HEIGHT / 2, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={DRAPE} roughness={0.95} />
          </RoundedBox>
          {/* Drape hanging over both sides and the foot end of the table */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[-0.1, -0.09, side * 0.258]} rotation={[side * 0.06, 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[bodyLen + 0.1, 0.44, 0.008]} />
              <meshStandardMaterial color={DRAPE} roughness={0.95} />
            </mesh>
          ))}
          <mesh position={[-0.995, -0.09, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.008, 0.44, 0.53]} />
            <meshStandardMaterial color={DRAPE} roughness={0.95} />
          </mesh>
          {/* Anesthesia screen: a drape on a frame separating the head from the sterile field */}
          <mesh position={[0.7, 0.32, 0]} castShadow>
            <boxGeometry args={[0.008, 0.64, 0.62]} />
            <meshStandardMaterial color={DRAPE} roughness={0.95} />
          </mesh>
          <mesh position={[0.7, 0.64, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.66, 8]} />
            <meshStandardMaterial color="#b8c2c7" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Head with surgical cap */}
          <mesh position={[0.87, 0.11, 0]} castShadow>
            <sphereGeometry args={[0.105, 24, 16]} />
            <meshStandardMaterial color="#d9a888" roughness={0.7} />
          </mesh>
          <mesh position={[0.9, 0.14, 0]} castShadow>
            <sphereGeometry args={[0.112, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#3a8fb5" roughness={0.9} />
          </mesh>
        </Model>
      </group>

      {/* The surgical site: the interactive, drawable skin patch. */}
      <mesh
        position={SITE.center}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      >
        <planeGeometry args={[SITE.width, SITE.height]} />
        <meshStandardMaterial map={texture} roughness={0.65} />
      </mesh>

      {stepIndex === IDX.remove && <Cyst />}
    </group>
  );
}

/** The cyst, exposed after the incision; lifted out with forceps. */
function Cyst() {
  const ref = useRef<Mesh>(null);
  const [lifting, setLifting] = useState(false);
  const t = useRef(0);
  const base = useMemo(() => siteToWorld({ x: 0, y: 0 }, 0.004), []);

  useFrame((_, dt) => {
    const m = ref.current;
    if (!m || useGame.getState().paused) return;
    if (!lifting) {
      const k = 1 + Math.sin(performance.now() / 300) * 0.04;
      m.scale.set(k, k * 0.55, k);
      return;
    }
    t.current += dt;
    m.position.y = base.y + t.current * 0.18;
    m.scale.setScalar(Math.max(0.01, 1 - t.current * 1.4));
    if (t.current >= 0.6) {
      setLifting(false);
      useGame.getState().updateMetrics({ removed: true });
    }
  });

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const g = useGame.getState();
    if (g.paused || lifting || g.phase !== 'surgery') return;
    if (!g.tool) return g.notify('Pick an instrument first');
    if (g.tool !== 'forceps') return g.mistake(`Wrong instrument: use forceps to lift the cyst`, 5, 20);
    sfx.click();
    blood.spawn(e.point, 8);
    setLifting(true);
  };

  return (
    <mesh
      ref={ref}
      position={base}
      scale={[1, 0.55, 1]}
      onPointerDown={onPointerDown}
      castShadow
    >
      <sphereGeometry args={[CYST_RADIUS, 24, 16]} />
      <meshStandardMaterial color="#efe0b0" roughness={0.35} emissive="#3a2a00" emissiveIntensity={0.25} />
    </mesh>
  );
}
