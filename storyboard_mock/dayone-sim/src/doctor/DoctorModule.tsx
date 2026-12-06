import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { Settings } from 'lucide-react';
import { PauseMenu } from '../components/PauseMenu';
import { CAMERA_START, ORScene } from './scene/ORScene';
import { HospitalWorld } from './hospital/HospitalWorld';
import { FX_LAYER } from './scene/layers';
import { useGame } from './procedure/store';
import { TOOL_ORDER } from './procedure/tools';
import { HUD } from './ui/HUD';
import { Results } from './ui/Screens';
import { sfx } from './fx/audio';
import './doctor.css';

export default function DoctorModule({ onExit }: { onExit: () => void }) {
  const phase = useGame(s => s.phase);
  const paused = useGame(s => s.paused);
  const tool = useGame(s => s.tool);
  const [session, setSession] = useState(0);
  useEffect(() => {
    useGame.getState().reset();
    return () => { useGame.getState().reset(); sfx.dispose(); };
  }, []);
  useEffect(() => {
    if (phase !== 'surgery' || paused) return;
    const id = setInterval(() => useGame.getState().tickVitals(0.1), 100);
    return () => clearInterval(id);
  }, [phase, paused]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState();
      const target = e.target as HTMLElement;
      if (e.key === 'Escape' && (g.paused || !target?.closest('[role="dialog"]'))) {
        e.preventDefault(); g.setPaused(!g.paused); return;
      }
      if (target?.closest('input, textarea, [contenteditable="true"], [role="dialog"]')) return;
      if (g.phase !== 'surgery' || g.paused) return;
      const n = Number(e.key);
      if (n >= 1 && n <= TOOL_ORDER.length) g.selectTool(TOOL_ORDER[n - 1]);
      else if (e.key.toLowerCase() === 'h') g.toggleHints();
      else if (e.key.toLowerCase() === 'm') g.toggleMuted();
    };
    const onHidden = () => { if (document.hidden) useGame.getState().setPaused(true); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHidden);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHidden); };
  }, []);

  return <main aria-label="Doctor career simulation" data-role="doctor" data-state={phase} data-paused={paused}
    className={`doctor-module ${tool ? 'holding' : ''}`}>
    <div inert={paused} className="doctor-content">
      <HospitalWorld key={session} active={phase === 'hospital' && !paused} visible={phase === 'hospital'} />
      {phase !== 'hospital' && <div className="surgery-stage">
        <Canvas shadows={{ type: PCFShadowMap }} dpr={[1, 1.5]} frameloop={paused ? 'never' : 'always'}
          camera={{ position: CAMERA_START, fov: 45, near: 0.02, far: 50 }}
          gl={{ antialias: true, toneMapping: ACESFilmicToneMapping }}
          onCreated={({ camera }) => camera.layers.enable(FX_LAYER)}>
          <ORScene />
        </Canvas>
      </div>}
      <header className="doctor-nav">
        <span className="font-display">CAREER SIM <small>Doctor · Day one</small></span>
        <button aria-label="Pause and settings" onClick={() => useGame.getState().setPaused(true)}><Settings size={16} /> <span>Pause</span></button>
      </header>
      {phase === 'surgery' && <HUD />}
      {phase === 'results' && <Results onExit={onExit} />}
    </div>
    {paused && <PauseMenu hasProgress={phase !== 'hospital' || useGame.getState().hospital.checkedIn || useGame.getState().hospital.scrubbed}
      onResume={() => useGame.getState().setPaused(false)}
      onRestart={() => { useGame.getState().reset(); setSession(s => s + 1); }} onRoleSelection={onExit} />}
  </main>;
}
