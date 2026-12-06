import { useGame } from '../procedure/store';
import { STEPS } from '../procedure/steps';
import { formatTime } from './HUD';

/** Case briefing shown at the operating table, before the operation starts. */
export function Briefing({ onBegin, onClose }: { onBegin: () => void; onClose: () => void }) {
  return (
    <div className="overlay">
      <div className="card" role="dialog" aria-modal="true" aria-label="Case briefing">
        <p className="eyebrow">Operating Theatre 1 · 模拟手术</p>
        <h1>Cyst Excision</h1>
        <p className="sub">表皮囊肿切除术</p>
        <div className="case">
          <p>
            <b>Patient:</b> Mr. Lim Wei Jie, 42, office worker, otherwise healthy.
          </p>
          <p>
            <b>Diagnosis:</b> 2 cm benign epidermoid cyst on the abdomen, growing for 6 months.
          </p>
          <p>
            <b>Plan:</b> excision under local anesthesia, primary closure.
          </p>
        </div>
        <ol className="plan">
          {STEPS.map((s) => (
            <li key={s.id}>
              {s.title} <small>{s.titleZh}</small>
            </li>
          ))}
        </ol>
        <p className="controls">
          Pick instruments from the tray or press <kbd>1</kbd>–<kbd>7</kbd>. Drag to orbit the camera, scroll to zoom.
          Watch the vitals: if blood loss reaches 800 ml, the patient is lost.
        </p>
        <div className="row">
          <button className="primary grow" onClick={onBegin}>
            Begin surgery 开始手术
          </button>
          <button onClick={onClose}>Not yet</button>
        </div>
        <p className="disclaimer">A game, not medical training.</p>
      </div>
    </div>
  );
}

export function Results({ onExit }: { onExit: () => void }) {
  const { outcome, score, mistakes, vitals, startedAt, endedAt, start, toHospital } = useGame();
  const elapsed = endedAt - startedAt;
  const timePenalty = Math.max(0, Math.round((elapsed / 1000 - 150) / 10));
  const bloodPenalty = Math.round(vitals.bloodLoss / 25);
  const final = Math.max(0, score - timePenalty - bloodPenalty);
  const failed = outcome === 'failed';
  const grade = failed ? 'F' : final >= 90 ? 'S' : final >= 75 ? 'A' : final >= 60 ? 'B' : 'C';

  return (
    <div className="overlay dim">
      <div className="card" role="dialog" aria-modal="true" aria-label="Doctor shift debrief">
        <h1>Shift debrief</h1>
        <p className="eyebrow">{failed ? 'Patient lost · 抢救失败' : 'Surgery complete · 手术成功'}</p>
        <div className={`grade g-${grade}`}>{grade}</div>
        <table className="breakdown">
          <tbody>
            <tr>
              <td>Technique score</td>
              <td>{score}</td>
            </tr>
            <tr>
              <td>Time {formatTime(elapsed)}</td>
              <td>−{timePenalty}</td>
            </tr>
            <tr>
              <td>Blood loss {Math.round(vitals.bloodLoss)} ml</td>
              <td>−{bloodPenalty}</td>
            </tr>
            <tr className="total">
              <td>Final</td>
              <td>{failed ? '—' : final}</td>
            </tr>
          </tbody>
        </table>
        <p className="controls">{failed ? 'Review your instrument choices and keep an eye on blood loss before trying again.' : 'Case complete. Reflect on your precision, pace, and patient monitoring before your next shift.'}</p>
        {mistakes.length > 0 && (
          <div className="mistakes">
            <h3>Mistakes ({mistakes.length})</h3>
            <ul>
              {mistakes.map((m, i) => (
                <li key={i}>
                  <span>{formatTime(m.at)}</span> {m.text} <b>−{m.penalty}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="row">
          <button className="primary" onClick={start}>
            Operate again
          </button>
          <button onClick={toHospital}>Back to hospital</button>
          <button onClick={onExit}>Return to role selection</button>
        </div>
      </div>
    </div>
  );
}
