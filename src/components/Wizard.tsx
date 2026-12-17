import React from 'react';

interface WizardProps {
  steps: string[];
  step: number;
  onPrev: () => void;
  onNext: () => void;
  onSaveDraft?: () => void;
  onPreview?: () => void;
  children?: React.ReactNode;
  autosaveStatus?: string;
  canContinue?: boolean;
  variant?: 'default' | 'marketplace';
  nextLabel?: string;
  showFinalAction?: boolean;
}

export const Wizard: React.FC<WizardProps> = ({ steps, step, onPrev, onNext, onSaveDraft, onPreview, children, autosaveStatus, canContinue = true, variant = 'default', nextLabel = 'Continue', showFinalAction = false }) => {
  const progress = Math.round(((step - 1) / Math.max(1, steps.length - 1)) * 100);
  const marketplace = variant === 'marketplace';

  return (
    <div>
      {marketplace ? (
        <div className="mb-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-[#155EEF] transition-[width] duration-300" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-800">Step {step} of {steps.length}: {steps[step - 1]}</span>
                <span className="shrink-0 font-semibold text-blue-700">{progress}% complete</span>
              </div>
            </div>
            {step < steps.length ? <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="mr-1 text-xs text-slate-500">{autosaveStatus}</span>
              <button type="button" onClick={onSaveDraft} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Save draft</button>
              <button type="button" onClick={onPreview} className="min-h-10 rounded-xl border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100">Preview</button>
            </div> : null}
          </div>
          <ol aria-label="Product listing steps" className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {steps.map((label, index) => {
              const stepNumber = index + 1;
              const complete = stepNumber < step;
              const current = stepNumber === step;
              return <li key={label} aria-current={current ? 'step' : undefined} className={`flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-[11px] sm:flex-col sm:gap-1 sm:text-center ${current ? 'bg-blue-50 text-blue-800' : complete ? 'text-emerald-700' : 'text-slate-500'}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${current ? 'bg-[#155EEF] text-white' : complete ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{complete ? '✓' : stepNumber}</span>
                <span className="truncate">{label}</span>
              </li>;
            })}
          </ol>
        </div>
      ) : (
        <div className="mb-4 flex items-center justify-between">
          <div className="flex-1 pr-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
              <div className="h-2 bg-blue-500" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-2 text-sm text-slate-300">Step {step} of {steps.length} • {progress}%</div>
          </div>
          <div className="ml-4 flex items-center gap-3 text-sm">
            <div className="text-slate-400">{autosaveStatus}</div>
            <button type="button" onClick={onSaveDraft} className="rounded-full border border-white/10 px-3 py-1 text-sm text-slate-200">Save draft</button>
            <button type="button" onClick={onPreview} className="rounded-full border border-white/10 px-3 py-1 text-sm text-slate-200">Preview</button>
          </div>
        </div>
      )}

      <div>{children}</div>

      <div className={`mt-6 flex gap-3 ${marketplace ? 'justify-between border-t border-slate-100 pt-4' : 'justify-between'}`}>
        <button type="button" onClick={onPrev} disabled={marketplace && step === 1} className={marketplace ? 'min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40' : 'rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200'}>Back</button>
        {marketplace && step === steps.length && !showFinalAction ? null : <button type="button" onClick={onNext} disabled={!canContinue} className={marketplace ? `min-h-11 flex-1 rounded-xl px-5 text-sm font-semibold transition sm:flex-none ${canContinue ? 'bg-[#155EEF] text-white hover:bg-blue-700' : 'cursor-not-allowed bg-slate-100 text-slate-400'}` : `rounded-full px-4 py-2 text-sm font-medium ${canContinue ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400 cursor-not-allowed'}`}>{nextLabel}</button>}
      </div>
    </div>
  );
};

export default Wizard;
