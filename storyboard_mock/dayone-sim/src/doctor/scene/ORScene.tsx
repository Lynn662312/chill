import { useEffect, useLayoutEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useGame } from '../procedure/store';
import { Patient } from '../patient/Patient';
import { TABLE_TOP } from '../patient/site';
import { BloodFX } from '../fx/BloodFX';
import { ToolCursor } from '../tools/ToolCursor';
import { IVStand, InstrumentTray, SurgicalLight, Table } from './Room';
import { OperatingRoom } from './OperatingRoom';

export const CAMERA_START: [number, number, number] = [0.1, 1.72, 0.72];

/**
 * Developer camera options (URL parameters), for building / checking the environment:
 *   ?free                         orbit and zoom without the normal limits
 *   ?cam=x,y,z&look=x,y,z         start from an exact camera position and target (implies free)
 */
const params = new URLSearchParams(location.search);
const vec = (key: string) => params.get(key)?.split(',').map(Number) as [number, number, number] | undefined;
const DEBUG_CAM = vec('cam');
const DEBUG_LOOK = vec('look');
const FREE_CAMERA = params.has('free') || !!DEBUG_CAM;

export function ORScene() {
  const runId = useGame((s) => s.runId);
  const camera = useThree((s) => s.camera);
  // Coming from the menu scene: put the camera back at the surgeon's view.
  useLayoutEffect(() => {
    camera.position.set(...(DEBUG_CAM ?? CAMERA_START));
    camera.near = 0.02;
    camera.far = 50;
    camera.updateProjectionMatrix();
  }, [camera]);

  return (
    <>
      <color attach="background" args={['#1b2326']} />
      <RoomReflections />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#e4f2f4', '#2a3236', 0.6]} />
      <directionalLight position={[-2, 3, 2]} intensity={0.6} />
      <SurgicalLight />

      <OperatingRoom />
      <Table />
      <IVStand />
      <InstrumentTray />
      {/* Remount the patient on every new run so all skin state resets. */}
      <Patient key={runId} />
      <BloodFX key={`fx-${runId}`} />
      <ToolCursor />

      <OrbitControls
        makeDefault
        target={DEBUG_LOOK ?? [0, TABLE_TOP + 0.18, -0.08]}
        minDistance={0.35}
        maxDistance={FREE_CAMERA ? 12 : 2.6}
        maxPolarAngle={Math.PI * (FREE_CAMERA ? 0.6 : 0.47)}
        enableDamping
      />
    </>
  );
}

/** Procedural reflection environment, so steel and glass look like metal instead of flat grey. */
function RoomReflections() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.2;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}
