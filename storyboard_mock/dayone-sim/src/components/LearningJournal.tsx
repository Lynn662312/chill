import { LEARN_CARDS, momentsThatMattered } from '../logic/simulationEvents';
import type { SimulationMemory } from '../types/simulation';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export function LearningJournal({ memory, onReflection }: {
  memory: SimulationMemory;
  onReflection?: (reflection: NonNullable<SimulationMemory['reflection']>) => void;
}) {
  return <div className="space-y-5 text-sm select-text">
    <section aria-label="Moments that mattered">
      <h2 className="font-semibold">Moments that mattered</h2>
      {memory.eventLog.length ? <ol className="mt-2 space-y-2">
        {momentsThatMattered(memory).map(m => <li key={m.eventId}><time className="font-mono mr-2">{clock(m.at)}</time>{m.text}</li>)}
      </ol> : <p>No work moments recorded yet.</p>}
    </section>
    <section aria-label="Learn cards">
      <h2 className="font-semibold">Learn cards</h2>
      {memory.learnCardIds.length ? memory.learnCardIds.map(id => {
        const card = LEARN_CARDS[id as keyof typeof LEARN_CARDS];
        return card ? <article key={id} className="border border-current/20 rounded-lg p-3 mt-2">
          <h3 className="font-semibold">{card.title}</h3><p className="text-xs my-1">{card.subject}</p>
          <p>{card.text}</p><a className="underline" href={card.url} target="_blank" rel="noopener noreferrer">{card.resource}</a>
        </article> : null;
      }) : <p>Cards appear as you try the work.</p>}
    </section>
    <details>
      <summary className="cursor-pointer font-semibold">Action and event log ({memory.actionLog.length + memory.eventLog.length})</summary>
      <ol className="max-h-48 overflow-y-auto space-y-1 mt-2" aria-label="Action and event log">
        {[...memory.actionLog.map(a => ({ id: a.id, at: a.at, text: `${a.actionId.replaceAll('_', ' ')}${a.detail ? ': ' + a.detail : ''}` })),
          ...memory.eventLog.map(e => ({ id: e.eventId, at: e.at, text: e.npcLine }))].sort((a,b) => a.at - b.at).map(item =>
          <li key={item.id}><time className="font-mono mr-2">{clock(item.at)}</time>{item.text}</li>)}
      </ol>
    </details>
    {onReflection && <section aria-label="Reflection">
      <h2 className="font-semibold">Reflection (not scored)</h2>
      <p className="text-xs mb-2">Saved in this session. Download your journal to keep it before retrying.</p>
      {([['enjoyed','Which part did you enjoy?'], ['drained','Which part drained you?'], ['tryAgain','Would you try this again?']] as const).map(([key, label]) =>
        <label key={key} className="block my-3">{label}<textarea aria-label={label} rows={2} value={memory.reflection?.[key] ?? ''}
          onChange={e => onReflection({ enjoyed: '', drained: '', tryAgain: '', ...memory.reflection, [key]: e.target.value })}
          className="block w-full rounded border border-stone-300 bg-white text-stone-900 p-2 mt-1" /></label>)}
      <button type="button" className="underline cursor-pointer" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ role: memory.role, actions: memory.actionLog, events: memory.eventLog,
          learnCards: memory.learnCardIds, reflection: memory.reflection }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = `careersim-${memory.role}-journal.json`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Download learning journal</button>
    </section>}
  </div>;
}
