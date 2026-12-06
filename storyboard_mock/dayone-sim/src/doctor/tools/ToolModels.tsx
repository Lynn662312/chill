import { Model } from '../assets/Model';
import type { ToolId } from '../procedure/tools';

/*
 * Placeholder instruments. Convention: the working tip is at the origin, the handle extends along +Y.
 * A real model listed in the manifest replaces each placeholder.
 */

const steel = { color: '#c9d1d6', metalness: 0.9, roughness: 0.25 } as const;

function Scalpel() {
  return (
    <group>
      <mesh position={[0, 0.085, 0]} castShadow>
        <cylinderGeometry args={[0.0055, 0.0055, 0.11, 12]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0.002, 0.016, 0]} rotation={[0, 0, 0.12]} castShadow>
        <boxGeometry args={[0.011, 0.034, 0.0012]} />
        <meshStandardMaterial color="#eef2f4" metalness={1} roughness={0.12} />
      </mesh>
    </group>
  );
}

function Marker() {
  return (
    <group>
      <mesh position={[0, 0.072, 0]} castShadow>
        <cylinderGeometry args={[0.0075, 0.0075, 0.12, 16]} />
        <meshStandardMaterial color="#6b3fa0" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.006, 0]} rotation={[Math.PI, 0, 0]} castShadow>
        <coneGeometry args={[0.0055, 0.012, 16]} />
        <meshStandardMaterial color="#2a1840" />
      </mesh>
    </group>
  );
}

function Sponge() {
  return (
    <group>
      <mesh position={[0, 0.095, 0]} castShadow>
        <cylinderGeometry args={[0.003, 0.003, 0.14, 8]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, 0.012, 0]} castShadow>
        <boxGeometry args={[0.032, 0.024, 0.022]} />
        <meshStandardMaterial color="#a8561c" roughness={1} />
      </mesh>
    </group>
  );
}

function Syringe() {
  return (
    <group>
      <mesh position={[0, 0.0125, 0]}>
        <cylinderGeometry args={[0.0007, 0.0007, 0.025, 6]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.008, 0.07, 16]} />
        <meshStandardMaterial color="#e9f6ff" transparent opacity={0.55} roughness={0.1} />
      </mesh>
      <mesh position={[0, 0.105, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.004, 16]} />
        <meshStandardMaterial color="#4c8bd6" />
      </mesh>
    </group>
  );
}

function Forceps() {
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.006, 0.065, 0]} rotation={[0, 0, s * -0.09]} castShadow>
          <boxGeometry args={[0.004, 0.13, 0.0025]} />
          <meshStandardMaterial {...steel} />
        </mesh>
      ))}
    </group>
  );
}

function NeedleHolder() {
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.005, 0.055, 0]} rotation={[0, 0, s * -0.08]} castShadow>
            <boxGeometry args={[0.004, 0.11, 0.003]} />
            <meshStandardMaterial {...steel} />
          </mesh>
          <mesh position={[s * 0.015, 0.118, 0]} castShadow>
            <torusGeometry args={[0.009, 0.0022, 8, 20]} />
            <meshStandardMaterial {...steel} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.004, 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.006, 0.0006, 6, 16, Math.PI]} />
        <meshStandardMaterial {...steel} />
      </mesh>
    </group>
  );
}

function Gauze() {
  return (
    <mesh position={[0, 0.002, 0]} castShadow>
      <boxGeometry args={[0.065, 0.004, 0.065]} />
      <meshStandardMaterial color="#f7f7f2" roughness={1} />
    </mesh>
  );
}

const PLACEHOLDERS: Record<ToolId, () => React.JSX.Element> = {
  sponge: Sponge,
  marker: Marker,
  syringe: Syringe,
  scalpel: Scalpel,
  forceps: Forceps,
  needleHolder: NeedleHolder,
  gauze: Gauze,
};

export function ToolModel({ id }: { id: ToolId }) {
  const Placeholder = PLACEHOLDERS[id];
  return (
    <Model id={id}>
      <Placeholder />
    </Model>
  );
}
