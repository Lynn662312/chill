import { useEffect, useRef, useState } from 'react';

interface Props {
  hasProgress: boolean;
  onResume: () => void;
  onRestart: () => void;
  onRoleSelection: () => void;
}

export function PauseMenu({ hasProgress, onResume, onRestart, onRoleSelection }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const [confirm, setConfirm] = useState<'restart' | 'select' | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => { dialog.current?.querySelector<HTMLButtonElement>('button')?.focus(); }, [confirm]);
  const choose = (action: 'restart' | 'select') => {
    if (hasProgress) setConfirm(action);
    else (action === 'restart' ? onRestart : onRoleSelection)();
  };
  const button = 'w-full rounded-lg px-4 py-2.5 text-left text-sm hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="pause-title" aria-describedby="pause-description"
        className="w-full max-w-xs rounded-2xl border border-white/15 bg-stone-900 p-4 text-stone-100 shadow-2xl"
        onKeyDown={event => {
          if (event.key !== 'Tab') return;
          const buttons = [...dialog.current!.querySelectorAll<HTMLButtonElement>('button')];
          const first = buttons[0], last = buttons.at(-1)!;
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}>
        <h2 id="pause-title" className="px-3 pt-1 text-base font-semibold">{confirm ? 'Leave this shift?' : 'Paused'}</h2>
        <p id="pause-description" className="px-3 pt-1 pb-3 text-xs leading-relaxed text-stone-300">
          {confirm ? 'Your progress in this shift will be lost.' : 'Take a moment. Your shift will wait.'}
        </p>
        {confirm ? <>
          <button className={button} onClick={() => setConfirm(null)}>Keep playing</button>
          <button className={button + ' text-amber-300'} onClick={confirm === 'restart' ? onRestart : onRoleSelection}>
            {confirm === 'restart' ? 'Confirm restart' : 'Confirm role selection'}
          </button>
        </> : <>
          <button className={button + ' text-amber-300'} onClick={onResume}>Resume</button>
          <button className={button} onClick={() => choose('restart')}>Restart this role</button>
          <button className={button} onClick={() => choose('select')}>Return to role selection</button>
        </>}
      </div>
    </div>
  );
}
