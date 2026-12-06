import { X } from 'lucide-react';

interface ControlsManualModalProps {
  onClose: () => void;
}

const SECTIONS = [
  {
    title: 'Move & Look Around',
    items: [
      { keys: 'W A S D / Arrows', desc: 'Walk around the office and corridors' },
      { keys: 'Shift (hold)', desc: 'Walk faster' },
      { keys: 'Click + Drag', desc: 'Look around (rotate camera)' },
      { keys: 'Q / E', desc: 'Quick turn 90° left or right' },
      { keys: 'V', desc: 'Switch between 1st Person and 3rd Person view' },
      { keys: 'Click Object / Person', desc: 'Interact with desk, phone, laptop, colleagues, doors, or HDMI cable (walk close first)' },
    ],
  },
  {
    title: 'Speak, Mic & Type',
    items: [
      { keys: 'Mic Button', desc: 'Speak to nearby colleagues, phone callers, or Richard & Elena (includes automatic audio-recording fallback if browser Speech Recognition is blocked)' },
      { keys: 'Type Box + Send', desc: 'Type replies at your desk, use Type instead in meetings, or enable "Allow typing during phone calls" in Notes' },
      { keys: 'Repeat', desc: 'Replay the last spoken line from any colleague or caller' },
    ],
  },
  {
    title: 'Desk Tools, Phone & Meeting',
    items: [
      { keys: 'Notes', desc: 'Open notes.txt & your Learning Journal anytime (at your desk or during meetings — syncs with laptop and Android phone)' },
      { keys: 'Phone / Desk Phone', desc: 'Dial client leads or Apex Agency (555-0100)' },
      {
        keys: 'Work Laptop + HDMI',
        desc: 'Open laptop at your desk -> click Pick Up Laptop -> walk into Meeting Room -> click loose HDMI cable -> click meeting table to place laptop -> click laptop to plug in -> Start pitch',
      },
      { keys: 'Slide Arrows (< / >)', desc: 'Switch slides after plugging your laptop into HDMI' },
    ],
  },
  {
    title: 'System',
    items: [
      { keys: '?', desc: 'Open or close this Controls Manual' },
      { keys: 'Esc / Gear Icon', desc: 'Close open laptop, phone, notes, or manual; or open the Pause & Settings menu (Resume, Restart role, Switch role)' },
      { keys: 'End Day', desc: 'Finish your shift and review your grading report & learning journal' },
    ],
  },
];

export function ControlsManualModal({ onClose }: ControlsManualModalProps) {
  return (
    <div
      role="dialog"
      aria-label="Controls manual"
      data-testid="controls-manual-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto overscroll-contain bg-stone-900 border border-stone-700 text-stone-100 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5 select-text">
        <div className="flex items-start justify-between gap-4 border-b border-stone-800 pb-3.5">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">Controls Manual</h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Everything you need to move, speak, take notes, call leads, and present.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close controls manual"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-xl bg-stone-950/60 border border-stone-800 p-4 space-y-2.5"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                {section.title}
              </h3>
              <ul className="space-y-2">
                {section.items.map((item) => (
                  <li key={item.keys} className="text-xs leading-relaxed text-stone-300">
                    <span className="inline-block font-mono text-[11px] font-semibold text-white bg-stone-800 border border-stone-700 rounded px-1.5 py-0.5 mr-1.5">
                      {item.keys}
                    </span>
                    <span>{item.desc}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-stone-800 text-[11px] text-stone-400">
          <span>
            Tip: Press <kbd className="font-mono px-1.5 py-0.5 rounded bg-stone-800 text-stone-200 border border-stone-700">Esc</kbd> anytime to close or pause.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
