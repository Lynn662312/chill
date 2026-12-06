import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { Model } from '../assets/Model';
import { ceilingTexture, floorTexture, wallTexture } from './textures';

/** Room shell bounds (meters). The play area (table) is at the origin; the hybrid-OR equipment is behind it (-Z). */
export const ROOM = { minX: -4, maxX: 4, minZ: -8.6, maxZ: 3.2, height: 3.05 };
const W = ROOM.maxX - ROOM.minX;
const D = ROOM.maxZ - ROOM.minZ;
const CX = (ROOM.minX + ROOM.maxX) / 2;
const CZ = (ROOM.minZ + ROOM.maxZ) / 2;

/** Operating room: procedural shell + door, cabinets and fixtures, with the Hi3D hybrid-OR suite in the back. */
export function OperatingRoom() {
  const tex = useMemo(
    () => ({
      floor: floorTexture(W, D),
      ceiling: ceilingTexture(W, D),
      wallX: wallTexture(D),
      wallZ: wallTexture(W),
    }),
    [],
  );

  const walls = [
    { pos: [CX, ROOM.height / 2, ROOM.minZ], rot: [0, 0, 0], len: W, map: tex.wallZ },
    { pos: [CX, ROOM.height / 2, ROOM.maxZ], rot: [0, Math.PI, 0], len: W, map: tex.wallZ },
    { pos: [ROOM.minX, ROOM.height / 2, CZ], rot: [0, Math.PI / 2, 0], len: D, map: tex.wallX },
    { pos: [ROOM.maxX, ROOM.height / 2, CZ], rot: [0, -Math.PI / 2, 0], len: D, map: tex.wallX },
  ] as const;

  return (
    <group>
      <Model id="room">
        {/* Floor, walls, ceiling */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[CX, 0, CZ]} receiveShadow>
          <planeGeometry args={[W, D]} />
          <meshStandardMaterial map={tex.floor} roughness={0.85} />
        </mesh>
        {walls.map((w, i) => (
          <mesh key={i} position={w.pos} rotation={w.rot} receiveShadow>
            <planeGeometry args={[w.len, ROOM.height]} />
            <meshStandardMaterial map={w.map} roughness={0.9} />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[CX, ROOM.height, CZ]}>
          <planeGeometry args={[W, D]} />
          <meshStandardMaterial map={tex.ceiling} roughness={1} side={DoubleSide} />
        </mesh>

        <CeilingLights />
        <Doors />
        <Cabinets />
        <XRayViewer />
        <WallClock />
        <ScrubSign />
      </Model>

      {/* Hi3D hybrid operating suite (C-arm, booms, monitors) behind the play area. */}
      <group position={[0, 0, -5.4]}>
        <Model id="orSuite">{null}</Model>
      </group>
    </group>
  );
}

function CeilingLights() {
  const spots: [number, number][] = [];
  for (const x of [-2.4, 2.4]) for (const z of [-6.8, -4, -1.2, 1.4]) spots.push([x, z]);
  return (
    <>
      {spots.map(([x, z], i) => (
        <mesh key={i} position={[x, ROOM.height - 0.005, z]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.2, 0.6]} />
          <meshStandardMaterial color="#ffffff" emissive="#f4fbff" emissiveIntensity={1.4} />
        </mesh>
      ))}
      <pointLight position={[-2.4, 2.8, 0.4]} intensity={3} distance={7} decay={1.5} color="#eef6ff" />
      <pointLight position={[2.4, 2.8, 0.4]} intensity={3} distance={7} decay={1.5} color="#eef6ff" />
      <pointLight position={[0, 2.8, -5.4]} intensity={4} distance={8} decay={1.5} color="#eef6ff" />
    </>
  );
}

/** Double swing doors with porthole windows on the left wall. */
function Doors() {
  const x = ROOM.minX + 0.02;
  return (
    <group position={[x, 0, 1.4]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[1.9, 2.3, 0.04]} />
        <meshStandardMaterial color="#59706d" roughness={0.6} />
      </mesh>
      {[-0.46, 0.46].map((dx) => (
        <group key={dx} position={[dx, 0, 0.03]}>
          <mesh position={[0, 1.08, 0]}>
            <boxGeometry args={[0.88, 2.12, 0.04]} />
            <meshStandardMaterial color="#c7d6d3" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.55, 0.025]}>
            <circleGeometry args={[0.16, 32]} />
            <meshStandardMaterial color="#9fc3d1" roughness={0.1} metalness={0.2} emissive="#4a6a78" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0, 0.25, 0.025]}>
            <planeGeometry args={[0.84, 0.4]} />
            <meshStandardMaterial color="#a9b5b8" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* "In use" sign above the door */}
      <mesh position={[0, 2.5, 0.03]}>
        <boxGeometry args={[0.7, 0.18, 0.04]} />
        <meshStandardMaterial color="#2a0606" emissive="#ff2a2a" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/** Row of stainless cabinets with glass fronts on the right wall. */
function Cabinets() {
  const x = ROOM.maxX - 0.25;
  return (
    <group>
      {[-0.6, 0.3, 1.2, 2.1].map((z) => (
        <group key={z} position={[x, 0, z]}>
          <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.46, 1.9, 0.86]} />
            <meshStandardMaterial color="#dfe5e8" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[-0.235, 1.28, 0]}>
            <planeGeometry args={[0.8, 1.1]} />
            <meshStandardMaterial color="#c9e4ee" roughness={0.05} metalness={0.1} transparent opacity={0.5} side={DoubleSide} />
          </mesh>
          {[0.98, 1.36, 1.72].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <boxGeometry args={[0.42, 0.015, 0.8]} />
              <meshStandardMaterial color="#e3e8ea" />
            </mesh>
          ))}
          {/* supplies on the shelves */}
          {[1.06, 1.44].map((y) =>
            [-0.25, 0, 0.25].map((dz, i) => (
              <mesh key={`${y}${dz}`} position={[0, y, dz]}>
                <boxGeometry args={[0.2, 0.14, 0.18]} />
                <meshStandardMaterial color={['#5d8fc9', '#e9eef0', '#7cc39a'][i]} />
              </mesh>
            )),
          )}
        </group>
      ))}
    </group>
  );
}

/** Backlit X-ray film viewer on the right wall. */
function XRayViewer() {
  return (
    <group position={[ROOM.maxX - 0.03, 1.65, -1.6]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh>
        <boxGeometry args={[1.3, 0.6, 0.05]} />
        <meshStandardMaterial color="#8a9599" metalness={0.6} roughness={0.4} />
      </mesh>
      {[-0.31, 0.31].map((dx) => (
        <mesh key={dx} position={[dx, 0, 0.027]}>
          <planeGeometry args={[0.58, 0.5]} />
          <meshStandardMaterial color="#ffffff" emissive="#dfefff" emissiveIntensity={1.1} />
        </mesh>
      ))}
    </group>
  );
}

function WallClock() {
  return (
    <group position={[CX, 2.45, ROOM.maxZ - 0.03]} rotation={[0, Math.PI, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.04, 40]} />
        <meshStandardMaterial color="#2d3436" />
      </mesh>
      <mesh position={[0, 0, 0.021]}>
        <circleGeometry args={[0.18, 40]} />
        <meshStandardMaterial color="#fbfbf7" />
      </mesh>
      <mesh position={[0, 0.05, 0.025]}>
        <boxGeometry args={[0.012, 0.11, 0.004]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0.04, -0.03, 0.025]} rotation={[0, 0, 2.2]}>
        <boxGeometry args={[0.01, 0.09, 0.004]} />
        <meshStandardMaterial color="#111" />
      </mesh>
    </group>
  );
}

/** Green "sterile area" wall sign next to the door. */
function ScrubSign() {
  return (
    <mesh position={[ROOM.minX + 0.03, 1.7, -0.3]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[0.5, 0.3]} />
      <meshStandardMaterial color="#1f9d62" emissive="#0d4a2e" emissiveIntensity={0.5} />
    </mesh>
  );
}
