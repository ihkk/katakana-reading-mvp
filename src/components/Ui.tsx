import React from 'react';
import illustrationStep1 from '../assets/illustration_step1.png';
import illustrationStep2 from '../assets/illustration_step2.png';
import illustrationStep3 from '../assets/illustration_step3.png';
import type { ExperimentMode, InstructionVisualType } from '../experiment/types';

export function SpaceKeyBadge() {
  return (
    <span className="mx-1 inline-flex whitespace-nowrap rounded-xl border border-sky-200 bg-sky-50 px-3 py-1 font-semibold text-sky-900 shadow-sm">
      Space キー
    </span>
  );
}

export function InstructionIllustration({ type }: { type: InstructionVisualType }) {
  const illustrationSrcByType: Partial<Record<InstructionVisualType, string>> = {
    reading: illustrationStep1,
    meaning: illustrationStep2,
    rating: illustrationStep3,
  };
  const illustrationSrc = illustrationSrcByType[type];

  if (type === 'practice') {
    return (
      <div className="rounded-[2rem] border border-amber-100 bg-amber-50 p-6 shadow-inner">
        <div className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
          <div className="grid grid-cols-3 gap-3">
            {['読む', '答える', '選ぶ'].map((label, index) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-4 text-center">
                <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 text-2xl font-semibold text-white">
                  {index + 1}
                </div>
                <div className="text-2xl font-semibold text-slate-800">{label}</div>
              </div>
            ))}
          </div>
          <div className="rounded-3xl border border-amber-200 bg-amber-50 px-5 py-4 text-center text-2xl font-semibold leading-8 text-amber-900">
            本番前に練習します
          </div>
        </div>
      </div>
    );
  }

  if (type === 'pauseReview') {
    return (
      <div className="flex min-h-72 flex-col justify-center gap-4 rounded-[2rem] border border-sky-100 bg-sky-50 p-8 text-center">
        <div className="text-4xl font-semibold text-sky-900">録音を再生</div>
        <div className="mx-auto w-full max-w-sm rounded-full bg-white px-5 py-3 text-3xl text-sky-700 shadow-sm">▶ ━━━ ● ━━━</div>
        <div className="text-2xl text-slate-700">ポーズの位置と理由を確認</div>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-72 items-center justify-center overflow-hidden rounded-[2rem] border border-slate-200 bg-slate-50"
      data-illustration-slot={type}
    >
      <img
        src={illustrationSrc}
        alt=""
        className="h-full max-h-[360px] w-full object-contain"
        aria-hidden="true"
      />
    </div>
  );
}

export function ConsentCheck({
  title,
  children,
  checked,
  onChange,
}: {
  title: string;
  children: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`flex min-h-32 cursor-pointer items-center gap-4 rounded-3xl border px-5 py-4 shadow-sm transition ${checked
      ? 'border-sky-300 bg-sky-50'
      : 'border-slate-200 bg-white hover:border-slate-300'
      }`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-7 w-7 shrink-0 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
      />
      <span className="space-y-1.5">
        <span className="block text-2xl font-semibold text-slate-900">{title}</span>
        <span className="block text-2xl leading-8 text-slate-700">{children}</span>
      </span>
    </label>
  );
}

export function TopBar({
  mode,
  progressPercent,
}: {
  mode: ExperimentMode;
  progressPercent: number;
}) {
  return (
    <header className="sticky top-0 z-10 mb-4">
      <div className="rounded-full border border-slate-200 bg-white/80 px-4 py-3 shadow-sm backdrop-blur-xl sm:px-6">
        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${mode === 'practice'
              ? 'bg-gradient-to-r from-amber-300 to-orange-400'
              : 'bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400'
              }`}
            style={{ width: `${Math.max(progressPercent, 5)}%` }}
          />
        </div>
      </div>
    </header>
  );
}

export function CardShell({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={`w-full rounded-[2rem] border border-slate-200 bg-white/90 p-6 shadow-xl shadow-slate-200/50 backdrop-blur-xl sm:p-9 ${className}`}
    >
      {children}
    </section>
  );
}

export function PrimaryButton({ children, onClick, disabled = false }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-14 items-center justify-center whitespace-nowrap rounded-2xl px-6 py-4 text-2xl font-medium transition ${disabled
        ? 'cursor-not-allowed bg-slate-100 text-slate-400'
        : 'bg-slate-900 text-white shadow-md hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-lg active:translate-y-0'
        }`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, onClick, disabled = false }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-14 items-center justify-center whitespace-nowrap rounded-2xl border px-6 py-4 text-2xl font-medium transition ${disabled
        ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
        : 'border-slate-300 bg-white text-slate-700 hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-sm active:translate-y-0'
        }`}
    >
      {children}
    </button>
  );
}

export function Badge({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex w-fit items-center rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-2xl font-semibold uppercase tracking-[0.18em] text-sky-700">
      {children}
    </div>
  );
}

export function StatusRow({ label, value, success = false }: { label: string; value: string; success?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className={`break-all text-right font-semibold ${success ? 'text-emerald-600' : 'text-slate-900'}`}>{value}</span>
    </div>
  );
}

export function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-2xl font-medium text-slate-500">{label}</div>
      <div className="mt-2 text-4xl font-bold text-slate-900">{value}</div>
    </div>
  );
}

export function BackgroundGlow() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -left-20 top-0 h-80 w-80 rounded-full bg-sky-200/40 blur-3xl" />
      <div className="absolute right-0 top-40 h-96 w-96 rounded-full bg-cyan-200/30 blur-3xl" />
      <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-emerald-200/30 blur-3xl" />
    </div>
  );
}
