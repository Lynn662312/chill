import { X } from 'lucide-react';
import type { RoleType, TaskItem } from '../types/simulation';

interface HandbookModalProps {
  role: RoleType;
  tasks: TaskItem[];
  onClose: () => void;
}

export function HandbookModal({ role, tasks, onClose }: HandbookModalProps) {
  return (
    <div
      role="dialog"
      aria-label="CareerSim Handbook"
      className="fixed inset-0 z-50 bg-stone-950/70 flex items-center justify-center p-4"
    >
      <div
        className="relative w-full max-w-lg rounded-xl border-2 border-amber-900/35 shadow-2xl overflow-hidden text-stone-800 max-h-[88vh] flex flex-col"
        style={{
          backgroundColor: '#fdf8ec',
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(180, 150, 110, 0.22) 32px)',
        }}
      >
        {/* Notebook red margin line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-9 w-px bg-rose-400/45"
        />

        <div className="relative flex items-center justify-between px-6 pt-5 pb-3 pl-12 shrink-0">
          <h2 className="font-hand text-3xl font-bold text-stone-900 leading-none">
            {role === 'sales' ? 'My Day 1 Checklist (Sales)' : 'My Day 1 Checklist (Analyst)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss handbook"
            className="text-stone-500 hover:text-stone-900 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative px-6 pb-6 pl-12 space-y-5 overflow-y-auto">
          <ol className="space-y-2">
            {tasks.map((task, idx) => (
              <li
                key={task.id}
                className="font-hand text-[23px] leading-snug flex items-start gap-2.5 text-stone-900"
              >
                <span className="shrink-0 mt-0.5 text-amber-800 font-bold">
                  {task.completed ? '[x]' : `${idx + 1}.`}
                </span>
                <span className={task.completed ? 'line-through text-stone-500' : ''}>
                  {task.label}
                </span>
              </li>
            ))}
          </ol>

          <div className="pt-3 border-t border-amber-900/20 font-hand text-[21px] text-stone-800 space-y-1">
            <p>
              <strong className="text-stone-950">Password1:</strong> careersim2026 (my laptop on desk)
            </p>
            <p>
              <strong className="text-stone-950">Password2:</strong> team2026 (side PC)
            </p>
            {role === 'sales' ? (
              <>
                <p>
                  <strong className="text-stone-950">Agency:</strong> 555-0100 (ask for 25 more numbers!)
                </p>
                <p>
                  <strong className="text-stone-950">Phone calls:</strong> VOICE ONLY — tap mic to talk!
                </p>
              </>
            ) : (
              <p>
                <strong className="text-stone-950">Client file:</strong> open client_requests.txt on laptop!
              </p>
            )}
            <p>
              <strong className="text-stone-950">Meeting (20 mins):</strong> carry laptop &amp; walk to left glass room (WASD)
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-semibold cursor-pointer"
          >
            Close Notebook
          </button>
        </div>
      </div>
    </div>
  );
}
