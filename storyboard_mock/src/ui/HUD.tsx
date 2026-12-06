import { useEffect, useState } from 'react';
import { useGame } from '../procedure/store';
import { STEPS } from '../procedure/steps';
import { TOOL_LABEL, TOOL_ORDER } from '../procedure/tools';
import { Monitor } from '../vitals/Monitor';

export function HUD() {
  return (
    <>
      <StepPrompt />
      <Monitor />
      <Toolbar />
      <ToastView />
    </>
  );
}

function StepPrompt() {
  const stepIndex = useGame((s) => s.stepIndex);
  const metrics = useGame((s) => s.metrics);
  const score = useGame((s) => s.score);
  const mistakes = useGame((s) => s.mistakes.length);
  const hints = useGame((s) => s.hints);
  const step = STEPS[stepIndex];
  const progress = Math.min(1, step.progress(metrics));

  return (
    <div className="panel step">
      <div className="step-head">
        <span className="step-num">
          Step {stepIndex + 1}/{STEPS.length}
        </span>
        <Clock />
      </div>
      <h2>
        {step.title} <small>{step.titleZh}</small>
      </h2>
      <p>{step.instruction}</p>
      {hints && (
        <p className="hint">
          Instrument: <b>{TOOL_LABEL[step.tool].en}</b> {TOOL_LABEL[step.tool].zh} (key{' '}
          {TOOL_ORDER.indexOf(step.tool) + 1})
        </p>
      )}
      <div className="bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className={i < stepIndex ? 'done' : i === stepIndex ? 'now' : ''}>
            {s.titleZh}
          </li>
        ))}
      </ol>
      <div className="score">
        Score <b>{score}</b> · Mistakes <b>{mistakes}</b>
      </div>
    </div>
  );
}

function Clock() {
  const startedAt = useGame((s) => s.startedAt);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);
  return <span className="clock">{formatTime(performance.now() - startedAt)}</span>;
}

export const formatTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Toolbar() {
  const tool = useGame((s) => s.tool);
  const selectTool = useGame((s) => s.selectTool);
  const hints = useGame((s) => s.hints);
  const muted = useGame((s) => s.muted);
  const toggleHints = useGame((s) => s.toggleHints);
  const toggleMuted = useGame((s) => s.toggleMuted);
  const suggested = useGame((s) => STEPS[s.stepIndex].tool);

  return (
    <div className="panel toolbar">
      {TOOL_ORDER.map((id, i) => (
        <button
          key={id}
          className={`${tool === id ? 'active' : ''} ${hints && suggested === id ? 'suggested' : ''}`}
          onClick={() => selectTool(tool === id ? null : id)}
        >
          <kbd>{i + 1}</kbd>
          <span>{TOOL_LABEL[id].en}</span>
          <small>{TOOL_LABEL[id].zh}</small>
        </button>
      ))}
      <div className="toggles">
        <button onClick={toggleHints}>{hints ? 'Hints on' : 'Hints off'} (H)</button>
        <button onClick={toggleMuted}>{muted ? 'Sound off' : 'Sound on'} (M)</button>
      </div>
    </div>
  );
}

function ToastView() {
  const toast = useGame((s) => s.toast);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const id = setTimeout(() => setVisible(false), 2400);
    return () => clearTimeout(id);
  }, [toast]);
  if (!toast || !visible) return null;
  return (
    <div key={toast.id} className={`toast ${toast.kind}`}>
      {toast.text}
    </div>
  );
}
