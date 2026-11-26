import { useEffect, useRef, useState } from 'react';
import type {
  PauseAnnotation, PauseDetectionState, PauseReason, PauseReview, TrialResult,
} from '../experiment/types';
import { CardShell, PrimaryButton, SecondaryButton } from './Ui';

type Answer = {
  decision: '' | 'confirmed' | 'rejected';
  reason: '' | PauseReason;
  note: string;
};

const REASONS: { value: PauseReason; label: string }[] = [
  { value: 'reading', label: '読み方を考えた' },
  { value: 'self_correction', label: '言い直し・自己修正' },
  { value: 'breath', label: '息継ぎ' },
  { value: 'environment', label: '周囲の音・録音の問題' },
  { value: 'other', label: 'その他' },
  { value: 'unknown', label: '理由がわからない' },
];

function answerIsComplete(answer: Answer | undefined): boolean {
  if (!answer?.decision) return false;
  if (answer.decision === 'rejected') return true;
  return Boolean(answer.reason && (answer.reason !== 'other' || answer.note.trim()));
}

export function PauseReviewForm({
  trials,
  detections,
  onRetry,
  onSubmit,
}: {
  trials: TrialResult[];
  detections: Record<string, PauseDetectionState>;
  onRetry: (stimulusId: string) => void;
  onSubmit: (reviews: Record<string, PauseReview>) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [failedAcknowledged, setFailedAcknowledged] = useState<Record<string, boolean>>({});
  const audioRef = useRef<HTMLAudioElement>(null);
  const clipEndRef = useRef<number | null>(null);
  const trial = trials[activeIndex];
  const detection = trial ? detections[trial.stimulusId] : undefined;

  useEffect(() => {
    const player = audioRef.current;
    if (!trial || !player) return;
    const url = URL.createObjectURL(trial.audioBlob);
    player.src = url;
    player.load();
    clipEndRef.current = null;
    return () => {
      player.pause();
      player.removeAttribute('src');
      player.load();
      URL.revokeObjectURL(url);
    };
  }, [trial]);

  function updateAnswer(index: number, change: Partial<Answer>) {
    const key = `${trial.stimulusId}:${index}`;
    setAnswers((previous) => {
      const current: Answer = previous[key] ?? { decision: '', reason: '', note: '' };
      return { ...previous, [key]: { ...current, ...change } };
    });
  }

  async function playAround(start: number, end: number) {
    const player = audioRef.current;
    if (!player) return;
    player.currentTime = Math.max(0, start - 0.7);
    clipEndRef.current = end + 0.7;
    await player.play();
  }

  function retry(stimulusId: string) {
    setFailedAcknowledged((previous) => ({ ...previous, [stimulusId]: false }));
    onRetry(stimulusId);
  }

  function submit() {
    if (!canSubmit) return;
    const confirmedAtIso = new Date().toISOString();
    const reviews: Record<string, PauseReview> = {};
    for (const item of trials) {
      const state = detections[item.stimulusId];
      if (state?.status === 'ready') {
        const annotations: PauseAnnotation[] = state.analysis.candidates.map((candidate, index) => {
          const answer = answers[`${item.stimulusId}:${index}`];
          return {
            ...candidate,
            decision: answer.decision as 'confirmed' | 'rejected',
            reason: answer.decision === 'confirmed' ? answer.reason as PauseReason : null,
            note: answer.note.trim(),
          };
        });
        reviews[item.stimulusId] = {
          status: 'reviewed',
          analysis: state.analysis,
          annotations,
          error: null,
          confirmedAtIso,
        };
      } else {
        reviews[item.stimulusId] = {
          status: 'analysis_failed',
          analysis: null,
          annotations: [],
          error: state?.status === 'error' ? state.message : '分析結果がありません。',
          confirmedAtIso,
        };
      }
    }
    onSubmit(reviews);
  }

  const canSubmit = trials.length > 0 && trials.every((item) => {
    const state = detections[item.stimulusId];
    if (!state || state.status === 'idle' || state.status === 'loading') return false;
    if (state.status === 'error') return Boolean(failedAcknowledged[item.stimulusId]);
    if (state.status !== 'ready') return false;
    return state.analysis.candidates.every((_, index) =>
      answerIsComplete(answers[`${item.stimulusId}:${index}`]));
  });
  const completedCount = trials.filter((item) => {
    const state = detections[item.stimulusId];
    return (state?.status === 'error' && failedAcknowledged[item.stimulusId]) || (state?.status === 'ready'
      && state.analysis.candidates.every((_, index) =>
        answerIsComplete(answers[`${item.stimulusId}:${index}`])));
  }).length;

  return (
    <CardShell className="max-w-7xl">
      <div className="space-y-7">
        <div className="space-y-3">
          <h1 className="text-5xl font-semibold text-slate-900">読み上げ中のポーズ確認</h1>
          <p className="text-2xl leading-9 text-slate-600">
            本番の各単語を再生し、検出されたポーズ候補を確認してください。候補は自動検出であり、理由はご本人の回答として記録します。
          </p>
          <p className="text-xl text-slate-500">確認済み・分析不可 {completedCount} / {trials.length} 単語</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label="確認する単語" className="grid max-h-[34rem] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-1">
            {trials.map((item, index) => {
              const state = detections[item.stimulusId];
              const complete = state?.status === 'ready' && state.analysis.candidates.every((_, candidateIndex) =>
                answerIsComplete(answers[`${item.stimulusId}:${candidateIndex}`]));
              const label = state?.status === 'error' ? `分析失敗${failedAcknowledged[item.stimulusId] ? '・確認済み' : ''}`
                : state?.status === 'ready' ? `${state.analysis.candidates.length} 件${complete ? '・確認済み' : ''}`
                  : '分析中';
              return (
                <button
                  key={item.stimulusId}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-current={index === activeIndex ? 'step' : undefined}
                  className={`rounded-2xl border px-4 py-3 text-left text-xl ${index === activeIndex
                    ? 'border-sky-500 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="block font-semibold">{index + 1}. {item.stimulusText}</span>
                  <span className="block text-base">{label}</span>
                </button>
              );
            })}
          </nav>

          {trial && (
            <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
              <h2 className="text-3xl font-semibold">{activeIndex + 1}. {trial.stimulusText}</h2>
              <audio
                key={trial.stimulusId}
                ref={audioRef}
                controls
                preload="metadata"
                className="w-full"
                onPause={() => { clipEndRef.current = null; }}
                onTimeUpdate={(event) => {
                  if (clipEndRef.current != null && event.currentTarget.currentTime >= clipEndRef.current) {
                    event.currentTarget.pause();
                    clipEndRef.current = null;
                  }
                }}
                onSeeked={(event) => {
                  if (clipEndRef.current != null && event.currentTarget.currentTime > clipEndRef.current + 0.2) {
                    clipEndRef.current = null;
                  }
                }}
              />

              {detection?.status === 'ready' && detection.analysis.candidates.length === 0 && (
                <p className="rounded-2xl bg-emerald-50 p-4 text-xl text-emerald-900">
                  この録音では、条件に合うポーズ候補は検出されませんでした。
                </p>
              )}
              {(!detection || detection.status === 'idle' || detection.status === 'loading') && (
                <p role="status" className="rounded-2xl bg-sky-50 p-4 text-xl text-sky-900">ポーズを分析しています…</p>
              )}
              {detection?.status === 'error' && (
                <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-xl text-amber-900">
                  <p>分析できませんでした: {detection.message}</p>
                  <SecondaryButton onClick={() => retry(trial.stimulusId)}>この録音を再分析</SecondaryButton>
                  <label className="flex items-start gap-3 text-lg">
                    <input
                      type="checkbox"
                      checked={Boolean(failedAcknowledged[trial.stimulusId])}
                      onChange={(event) => setFailedAcknowledged((previous) => ({ ...previous, [trial.stimulusId]: event.target.checked }))}
                      className="mt-1 h-5 w-5"
                    />
                    <span>再分析できないため、この録音を「分析失敗」として記録して続ける</span>
                  </label>
                </div>
              )}

              {detection?.status === 'ready' && detection.analysis.candidates.map((candidate, index) => {
                const answer = answers[`${trial.stimulusId}:${index}`] ?? { decision: '', reason: '', note: '' };
                return (
                  <section key={`${candidate.startS}-${candidate.endS}`} className="space-y-4 rounded-2xl border border-slate-200 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-2xl font-semibold">候補 {index + 1}: {candidate.startS.toFixed(3)}–{candidate.endS.toFixed(3)} 秒</h3>
                      <button type="button" className="rounded-xl border border-sky-300 px-4 py-2 text-xl font-medium text-sky-800 hover:bg-sky-50" onClick={() => void playAround(candidate.startS, candidate.endS)}>
                        前後を再生（{Math.round(candidate.durationMs)} ms）
                      </button>
                    </div>
                    <fieldset className="space-y-2 text-xl">
                      <legend className="font-medium">実際にポーズでしたか</legend>
                      <label className="mr-6 inline-flex items-center gap-2"><input type="radio" name={`${trial.stimulusId}-${index}`} checked={answer.decision === 'confirmed'} onChange={() => updateAnswer(index, { decision: 'confirmed' })} />はい</label>
                      <label className="inline-flex items-center gap-2"><input type="radio" name={`${trial.stimulusId}-${index}`} checked={answer.decision === 'rejected'} onChange={() => updateAnswer(index, { decision: 'rejected', reason: '', note: '' })} />いいえ</label>
                    </fieldset>
                    {answer.decision === 'confirmed' && (
                      <>
                        <label className="block space-y-2 text-xl">
                          <span className="block font-medium">ポーズの理由</span>
                          <select value={answer.reason} onChange={(event) => updateAnswer(index, { reason: event.target.value as PauseReason })} className="w-full rounded-xl border border-slate-300 p-3">
                            <option value="">選択してください</option>
                            {REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                          </select>
                        </label>
                        <label className="block space-y-2 text-xl">
                          <span className="block font-medium">補足（任意。「その他」は入力してください）</span>
                          <textarea value={answer.note} onChange={(event) => updateAnswer(index, { note: event.target.value })} rows={2} className="w-full rounded-xl border border-slate-300 p-3" />
                        </label>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
          <p className="text-lg text-slate-500">すべての候補を確認すると次に進めます。</p>
          <PrimaryButton onClick={submit} disabled={!canSubmit}>ポーズ確認を完了する</PrimaryButton>
        </div>
      </div>
    </CardShell>
  );
}
