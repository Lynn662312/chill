import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import type { EvaluationReport, RoleType, SimulationMemory } from '../types/simulation';
import { LearningJournal } from './LearningJournal';

interface EvaluationReportViewProps {
  role: RoleType;
  report: EvaluationReport;
  onTryOtherRole: (nextRole: RoleType) => void;
  onReplay: () => void;
  onBackToSelect: () => void;
  memory: SimulationMemory;
  onReflection: (reflection: NonNullable<SimulationMemory['reflection']>) => void;
}

export function EvaluationReportView({
  role,
  report,
  onTryOtherRole,
  onReplay,
  onBackToSelect,
  memory,
  onReflection,
}: EvaluationReportViewProps) {
  const otherRole: RoleType = role === 'sales' ? 'analyst' : 'sales';
  const metrics = [
    { label: 'Communication', value: report.breakdown.communication },
    { label: 'Listening & Notes', value: report.breakdown.listeningAndNotes },
    { label: 'Thinking & Structure', value: report.breakdown.thinkingAndOrganization },
    { label: 'Composure', value: report.breakdown.composureUnderPressure },
  ];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [report, role]);

  return (
    <main
      data-testid="evaluation-report"
      className="min-h-screen w-full bg-stone-100 text-stone-900 px-6 py-10 pb-20 md:px-12 select-text"
    >
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="flex items-center justify-between border-b border-stone-200 pb-4">
          <span className="text-base font-bold tracking-tight text-stone-900">CareerSim</span>
          <span className="text-xs text-stone-500">
            Day 1 · {role === 'sales' ? 'Sales Executive' : 'Product Analyst'}
          </span>
        </header>

        {/* Estimated Score out of 100 */}
        <section className="bg-white border border-stone-200 rounded-xl p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-stone-500">Your score</p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span
                data-testid="overall-score"
                className="text-5xl font-bold font-mono tabular-nums text-stone-900"
              >
                {report.overallScore}
              </span>
              <span className="text-lg font-mono text-stone-400">/ 100</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:min-w-[300px]">
            {metrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-600">{m.label}</span>
                  <span className="font-mono tabular-nums font-semibold text-stone-900">
                    {m.value}
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label={m.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={m.value}
                  className="h-1.5 rounded-full bg-stone-200 overflow-hidden"
                >
                  <div
                    className="h-full bg-stone-900 rounded-full"
                    style={{ width: `${m.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2 Sentences Great + 2 Sentences Improve */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-emerald-800">What went well</h2>
            <p className="text-sm text-stone-700 leading-relaxed">{report.whatYouDidGreat}</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-amber-800">What to improve</h2>
            <p className="text-sm text-stone-700 leading-relaxed">{report.whatToImprove}</p>
          </div>
        </section>

        {/* Career Fit (2 Simple Sentences) */}
        <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">Career fit</h2>
            <span className="text-xs font-semibold text-stone-700">
              {report.careerFitRole === 'sales' ? 'Sales Executive' : 'Product Analyst'}
            </span>
          </div>
          <p className="text-sm text-stone-600 leading-relaxed">{report.careerFitExplanation}</p>
        </section>

        <section className="bg-white border border-stone-200 rounded-xl p-6">
          <LearningJournal memory={memory} onReflection={onReflection} />
        </section>
        {/* Actions */}
        <nav aria-label="What next" className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onReplay}
            className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play again</span>
          </button>

          <button
            type="button"
            onClick={() => onTryOtherRole(otherRole)}
            className="px-5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <span>Try another role ({otherRole === 'sales' ? 'Sales Executive' : 'Product Analyst'})</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onBackToSelect}
            className="sm:ml-auto px-5 py-2.5 rounded-lg bg-white hover:bg-stone-50 border border-stone-300 text-stone-800 text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to role selection</span>
          </button>
        </nav>
        <p className="text-xs text-stone-500">
          Starting again clears this shift. Download your learning journal first if you want to keep it.
        </p>
      </div>
    </main>
  );
}
