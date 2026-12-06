import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { CAMERA_START, ORScene } from './scene/ORScene';
import { HospitalWorld } from './hospital/HospitalWorld';
import { FX_LAYER } from './scene/layers';
import { useGame } from './procedure/store';
import { TOOL_ORDER } from './procedure/tools';
import { HUD } from './ui/HUD';
import { Results } from './ui/Screens';

export function App() {
  const phase = useGame((s) => s.phase);
  const tool = useGame((s) => s.tool);

  // Vitals simulation at 10 Hz.
  useEffect(() => {
    if (phase !== 'surgery') return;
    const id = setInterval(() => useGame.getState().tickVitals(0.1), 100);
    return () => clearInterval(id);
  }, [phase]);

  // Keyboard: 1–7 instruments, Esc put down, H hints, M mute.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (g.phase !== 'surgery') return;
      const n = Number(e.key);
      if (n >= 1 && n <= TOOL_ORDER.length) g.selectTool(TOOL_ORDER[n - 1]);
      else if (e.key === 'Escape') g.selectTool(null);
      else if (e.key.toLowerCase() === 'h') g.toggleHints();
      else if (e.key.toLowerCase() === 'm') g.toggleMuted();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`app ${tool ? 'holding' : ''}`}>
      {/* First page: the walkable hospital (teammates' environment engine). Kept alive, paused, during the operation. */}
      <HospitalWorld active={phase === 'hospital'} />
      {phase !== 'hospital' && (
        <Canvas
          shadows={{ type: PCFShadowMap }}
          dpr={[1, 2]}
          camera={{ position: CAMERA_START, fov: 45, near: 0.02, far: 50 }}
          gl={{ antialias: true, toneMapping: ACESFilmicToneMapping }}
          onCreated={({ camera }) => camera.layers.enable(FX_LAYER)}
        >
          <ORScene />
        </Canvas>
      )}
      {phase === 'surgery' && <HUD />}
      {phase === 'results' && <Results />}
    </div>
  );
}
