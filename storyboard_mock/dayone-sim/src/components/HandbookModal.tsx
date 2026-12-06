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
      aria-modal="true"
      aria-label="Handbook"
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
            {role === 'sales' ? 'Day 1, Sales' : 'Day 1, Product Analyst'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close handbook"
            autoFocus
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
              <strong className="text-stone-950">Laptop password:</strong> careersim2026
            </p>
            <p>
              <strong className="text-stone-950">Alex&apos;s PC:</strong> team2026
            </p>
            {role === 'sales' ? (
              <>
                <p>
                  <strong className="text-stone-950">Apex Agency:</strong> 555-0100, ask for the next 25 numbers
                </p>
                <p>
                  <strong className="text-stone-950">Calls:</strong> speak with the mic or type directly in the talk bar
                </p>
              </>
            ) : (
              <p>
                <strong className="text-stone-950">Client file:</strong> client_requests.txt on my laptop
              </p>
            )}
            <p>
              <strong className="text-stone-950">Meeting in 20 min:</strong> carry my laptop to the glass meeting room, set it on the table and plug in the HDMI cable
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
