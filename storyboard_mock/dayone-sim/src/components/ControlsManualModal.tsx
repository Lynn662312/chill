import { HelpCircle, Keyboard, Laptop, MessageSquare, Mouse, X } from 'lucide-react';

interface ControlsManualModalProps {
  onClose: () => void;
}

interface ControlRow {
  keys: string;
  action: string;
}

const CONTROL_SECTIONS: Array<{
  title: string;
  icon: typeof Keyboard;
  items: ControlRow[];
}> = [
  {
    title: 'Walk & Camera View',
    icon: Keyboard,
    items: [
      { keys: 'W A S D / Arrows', action: 'Walk around the office and into the left glass Meeting Room' },
      { keys: 'Click + Drag', action: 'Look around the room (turn and tilt view)' },
      { keys: 'Q / E', action: 'Turn camera left or right' },
      { keys: 'V or Top-Right Button', action: 'Switch between 1st-person and 3rd-person view' },
    ],
  },
  {
    title: 'Use Objects & Close',
    icon: Mouse,
    items: [
      { keys: 'Left Click', action: 'Click any glowing item or person to open, use, or talk' },
      { keys: 'Esc', action: 'Put down / close open Laptop, Phone, Notes, Handbook, or Manual' },
      { keys: '?', action: 'Open or close this Controls Manual anytime' },
    ],
  },
  {
    title: 'Speak & Chat (Voice / Text)',
    icon: MessageSquare,
    items: [
      { keys: 'Mic Button / Speak Pitch', action: 'Use your mic (Speech-to-Text) to talk to colleagues, callers, or your boss' },
      { keys: 'Text Box + Enter / Send', action: 'Type messages at your desk or click Type Pitch during meetings' },
      { keys: 'Repeat Icon (Caption Bar)', action: 'Replay the last spoken line out loud' },
    ],
  },
  {
    title: 'Notes, Devices & Meeting Room',
    icon: Laptop,
    items: [
      { keys: 'Notes Button', action: 'Open notes.txt anytime at your desk or during meetings (auto-syncs with Laptop & Phone)' },
      { keys: 'Phone / Desk Phone', action: 'Click Desk Phone or Phone button to dial numbers manually (555-0100 for Agency)' },
      { keys: 'Handbook (Notebook)', action: 'Click the notebook on your desk for checklist tasks & Laptop passwords' },
      { keys: 'Carry Laptop + HDMI', action: 'Click Carry Laptop inside Windows, walk to the left Meeting Room, and click the HDMI cable' },
      { keys: '< / > Slide Arrows', action: 'Switch slides while presenting in the Meeting Room' },
      { keys: 'End Day / Generate Results', action: 'Finish your shift and view your score report' },
    ],
  },
];

export function ControlsManualModal({ onClose }: ControlsManualModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Controls Manual"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-950/75 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] bg-stone-900 border border-stone-700 text-stone-100 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="px-5 py-4 bg-stone-950/70 border-b border-stone-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base font-bold text-white leading-tight">Controls Manual</h2>
              <p className="text-xs text-stone-400">Everything you can use during your Day-1 shift</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manual"
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-stone-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-5 overflow-y-auto select-text">
          {CONTROL_SECTIONS.map((section) => (
            <section key={section.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <section.icon className="w-3.5 h-3.5" />
                <span>{section.title}</span>
              </h3>
              <div className="rounded-xl border border-stone-800 bg-stone-950/50 divide-y divide-stone-800/80">
                {section.items.map((item) => (
                  <div
                    key={item.keys}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4"
                  >
                    <kbd className="inline-flex items-center px-2 py-1 rounded-md bg-stone-800 border border-stone-700 font-mono text-[11px] font-semibold text-sky-200 w-fit shrink-0">
                      {item.keys}
                    </kbd>
                    <span className="text-xs text-stone-200 leading-relaxed">{item.action}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="px-5 py-3 bg-stone-950/60 border-t border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-stone-400">Tip: Press Esc anytime to close an open screen.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
          >
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
}
