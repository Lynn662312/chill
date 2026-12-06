import type { RoleType } from '../types/simulation';

interface CareerSelectProps {
  onSelectRole: (role: RoleType) => void;
  onSelectDoctor: () => void;
}

export function CareerSelect({ onSelectRole, onSelectDoctor }: CareerSelectProps) {
  return (
    <main
      aria-label="Career Sim Start Screen"
      className="fixed inset-0 z-40 bg-stone-950/32 flex flex-col items-center justify-center px-6 py-10"
    >
      <div className="flex flex-col items-center gap-10 max-w-3xl w-full">
        {/* Clean Tall Condensed Display Title (White + Black, NO heavy 3D black shadow behind) */}
        <h1
          aria-label="CAREER SIM"
          className="font-display select-none flex flex-col items-center leading-[0.86] tracking-[0.04em] uppercase"
        >
          <span className="text-[clamp(4.8rem,11vw,7.4rem)] font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
            CAREER
          </span>
          <span className="text-[clamp(4.8rem,11vw,7.4rem)] font-black text-stone-950 bg-white/92 px-6 pt-1 pb-1.5 mt-1 rounded-xl shadow-md">
            SIM
          </span>
        </h1>

        {/* Three Clean Career Buttons */}
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 w-full">
          <button
            type="button"
            onClick={() => onSelectRole('sales')}
            className="w-full sm:w-auto min-w-[215px] px-7 py-3.5 rounded-xl bg-white hover:bg-stone-100 text-stone-950 border border-stone-900/15 font-bold text-sm tracking-tight shadow-lg active:scale-[0.99] transition-all cursor-pointer"
          >
            Become a Sales
          </button>

          <button
            type="button"
            onClick={() => onSelectRole('analyst')}
            className="w-full sm:w-auto min-w-[215px] px-7 py-3.5 rounded-xl bg-stone-950 hover:bg-stone-900 text-white border border-white/25 font-bold text-sm tracking-tight shadow-lg active:scale-[0.99] transition-all cursor-pointer"
          >
            Become a Product Analyst
          </button>

          <button
            type="button"
            onClick={onSelectDoctor}
            className="w-full sm:w-auto min-w-[215px] px-7 py-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white border border-teal-200/35 font-bold text-sm tracking-tight shadow-lg active:scale-[0.99] transition-all cursor-pointer"
          >
            Become a Doctor
          </button>
        </div>

      </div>
    </main>
  );
}
