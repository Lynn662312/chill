import { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { MeshBasicMaterial, Object3D } from 'three';
import { Model } from '../assets/Model';
import { TABLE_TOP } from '../patient/site';
import { TOOL_ORDER } from '../procedure/tools';
import { useGame } from '../procedure/store';
import { STEPS } from '../procedure/steps';
import { ToolModel } from '../tools/ToolModels';

export function Table() {
  return (
    <Model id="table">
      <mesh position={[0, TABLE_TOP - 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.0, 0.08, 0.6]} />
        <meshStandardMaterial color="#39424a" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, TABLE_TOP / 2 - 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, TABLE_TOP - 0.08, 20]} />
        <meshStandardMaterial color="#b9c2c8" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <boxGeometry args={[0.9, 0.06, 0.45]} />
        <meshStandardMaterial color="#b9c2c8" metalness={0.7} roughness={0.3} />
      </mesh>
    </Model>
  );
}

/** Overhead surgical light: the key light of the scene. */
export function SurgicalLight() {
  const target = useMemo(() => {
    const t = new Object3D();
    t.position.set(0, TABLE_TOP, 0);
    return t;
  }, []);
  return (
    <group>
      <primitive object={target} />
      <spotLight
        position={[0.15, 2.35, 0.25]}
        target={target}
        angle={0.42}
        penumbra={0.7}
        intensity={10}
        decay={2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
      />
      <group position={[0.15, 2.4, 0.25]}>
        <Model id="surgicalLight">
          <mesh rotation={[Math.PI, 0, 0]}>
            <cylinderGeometry args={[0.28, 0.32, 0.08, 32]} />
            <meshStandardMaterial color="#e6ecef" metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.25, 32]} />
            <meshStandardMaterial color="#fffdf2" emissive="#fff6d8" emissiveIntensity={2} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 1, 8]} />
            <meshStandardMaterial color="#9aa5ab" metalness={0.8} roughness={0.3} />
          </mesh>
        </Model>
      </group>
    </group>
  );
}

export function IVStand() {
  return (
    <group position={[1.0, 0, 0.45]}>
      <Model id="ivStand">
        <mesh position={[0, 0.95, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, 1.9, 10]} />
          <meshStandardMaterial color="#c3cbd0" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.03, 5]} />
          <meshStandardMaterial color="#8d969b" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0.06, 1.72, 0]} castShadow>
          <boxGeometry args={[0.1, 0.18, 0.04]} />
          <meshStandardMaterial color="#e9f6ff" transparent opacity={0.65} roughness={0.15} />
        </mesh>
      </Model>
    </group>
  );
}

/** Mayo stand with every instrument laid out; click one to pick it up. */
export function InstrumentTray() {
  const selectTool = useGame((s) => s.selectTool);
  const active = useGame((s) => s.tool);
  const hints = useGame((s) => s.hints);
  const stepIndex = useGame((s) => s.stepIndex);
  const phase = useGame((s) => s.phase);
  const suggested = hints && phase === 'surgery' ? STEPS[stepIndex].tool : null;
  const [hover, setHover] = useState<string | null>(null);

  const y = TABLE_TOP + 0.08;
  return (
    <group position={[0.05, 0, -0.62]}>
      <Model id="instrumentTray">
        <mesh position={[0, y - 0.012, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.7, 0.02, 0.26]} />
          <meshStandardMaterial color="#cfd7dc" metalness={0.75} roughness={0.25} />
        </mesh>
        <mesh position={[0.3, (y - 0.02) / 2, 0.1]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, y - 0.02, 8]} />
          <meshStandardMaterial color="#9aa5ab" metalness={0.8} roughness={0.3} />
        </mesh>
      </Model>
      {TOOL_ORDER.map((id, i) => {
        const x = -0.29 + i * 0.095;
        const lit = id === active || id === hover;
        return (
          <group
            key={id}
            position={[x, y, 0.06]}
            onPointerDown={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              selectTool(id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(id);
            }}
            onPointerOut={() => setHover(null)}
          >
            {/* Generous invisible hit box so small tools are easy to click. */}
            <mesh position={[0, 0.01, -0.07]} visible={false}>
              <boxGeometry args={[0.085, 0.04, 0.2]} />
            </mesh>
            <group rotation={id === 'gauze' ? [0, 0, 0] : [-Math.PI / 2, 0, 0]} position={[0, id === 'gauze' ? 0 : 0.008, id === 'gauze' ? -0.07 : 0]}>
              <ToolModel id={id} />
            </group>
            {(lit || id === suggested) && (
              <Highlight
                color={id === active ? '#3fd08a' : id === suggested ? '#4aa3ff' : '#ffffff'}
                pulse={id === suggested && id !== active}
              />
            )}
          </group>
        );
      })}
    </group>
  );
}

function Highlight({ color, pulse }: { color: string; pulse: boolean }) {
  const mat = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    if (mat.current) mat.current.opacity = pulse ? 0.18 * (1 + Math.sin(performance.now() / 250) * 0.5) : 0.25;
  });
  return (
    <mesh position={[0, 0.001, -0.07]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.08, 0.19]} />
      <meshBasicMaterial ref={mat} color={color} transparent opacity={0.25} depthWrite={false} />
    </mesh>
  );
}
