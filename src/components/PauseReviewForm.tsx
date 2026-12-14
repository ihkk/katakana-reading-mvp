import { useEffect, useRef, useState } from 'react';
import type {
  PauseAnnotation, PauseCandidate, PauseDetectionState, PauseReason, PauseReview, TrialResult,
} from '../experiment/types';
import { AudioAnalysisCharts } from './AudioAnalysisCharts';
import { CardShell, PrimaryButton, SecondaryButton } from './Ui';
import { buildPositionResults } from '../experiment/positionResults';

type Answer = {
  screening: '' | 'ask' | 'exclude';
  decision: '' | 'confirmed' | 'rejected';
  reason: '' | PauseReason;
  note: string;
  moraPosition: '' | number;
  readingError: '' | 'yes' | 'no';
  selfRepair: '' | 'yes' | 'no';
};

const EMPTY_ANSWER: Answer = {
  screening: '', decision: '', reason: '', note: '', moraPosition: '', readingError: '', selfRepair: '',
};

type ManualCandidate = { id: string; candidate: PauseCandidate };

function reviewEntries(trial: TrialResult, state: PauseDetectionState | undefined, manual: Record<string, ManualCandidate[]>) {
  const automatic = state?.status === 'ready' ? state.analysis.candidates.map((candidate, index) => ({
    candidate, key: `${trial.stimulusId}:${index}`, manualId: null as string | null,
  })) : [];
  return [...automatic, ...(manual[trial.stimulusId] ?? []).map(({ id, candidate }) => ({
    candidate, key: `${trial.stimulusId}:manual:${id}`, manualId: id,
  }))];
}

const REASONS: { value: PauseReason; label: string }[] = [
  { value: 'hesitation', label: '読み方・発音を考えていた' },
  { value: 'breath', label: '息継ぎをした' },
  { value: 'intentional', label: '意図的にポーズを入れた' },
  { value: 'other', label: 'その他' },
  { value: 'unknown', label: '覚えていない' },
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
  const [stage, setStage] = useState<'waiting' | 'prepare' | 'interview'>('waiting');
  const interviewing = stage === 'interview';
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [failedAcknowledged, setFailedAcknowledged] = useState<Record<string, boolean>>({});
  const [recordingAssessments, setRecordingAssessments] = useState<Record<string, '' | 'complete' | 'reading_error' | 'uncertain'>>({});
  const [manualCandidates, setManualCandidates] = useState<Record<string, ManualCandidate[]>>({});
  const [manualStart, setManualStart] = useState('');
  const [manualEnd, setManualEnd] = useState('');
  const [manualError, setManualError] = useState('');
  const [audioSource, setAudioSource] = useState<{ stimulusId: string; url: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const clipEndRef = useRef<number | null>(null);
  const rows = trials.map((item, index) => {
    const state = detections[item.stimulusId];
    const entries = reviewEntries(item, state, manualCandidates);
    const selected = entries.filter(({ key }) => answers[key]?.screening === 'ask');
    const assessment = recordingAssessments[item.stimulusId];
    const prepared = state?.status === 'error' ? Boolean(failedAcknowledged[item.stimulusId])
      : state?.status === 'ready' && Boolean(assessment) && entries.every(({ key }) => {
        const answer = answers[key];
        return answer?.screening === 'exclude' || (answer?.screening === 'ask'
          && (assessment !== 'complete' || (answer.moraPosition !== '' && answer.readingError !== 'yes')));
      });
    return { item, index, entries, selected, prepared, answered: selected.every(({ key }) => answerIsComplete(answers[key])) };
  });
  const interviewRows = rows.filter((row) => row.selected.length > 0);
  const visibleRows = interviewing ? interviewRows : rows;
  const completedCount = visibleRows.filter((row) => interviewing ? row.answered : row.prepared).length;
  const selectedCount = interviewRows.reduce((count, row) => count + row.selected.length, 0);
  const prepared = rows.length > 0 && rows.every((row) => row.prepared);
  const canSubmit = prepared && interviewRows.every((row) => row.answered);
  const current = rows[activeIndex];
  const visibleEntries = (interviewing ? current?.selected : current?.entries) ?? [];
  const trial = stage === 'waiting' ? undefined : current?.item;
  const detection = trial ? detections[trial.stimulusId] : undefined;

  useEffect(() => {
    if (!trial) return;
    const url = URL.createObjectURL(trial.audioBlob);
    // Blob URLs belong to the selected recording; React updates the one stable audio element.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAudioSource({ stimulusId: trial.stimulusId, url });
    clipEndRef.current = null;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [trial]);

  function selectTrial(index: number) {
    audioRef.current?.pause();
    window.scrollTo(0, 0);
    clipEndRef.current = null;
    setActiveIndex(index);
    setManualStart('');
    setManualEnd('');
    setManualError('');
  }

  function updateAnswer(key: string, change: Partial<Answer>) {
    setAnswers((previous) => {
      const current: Answer = previous[key] ?? EMPTY_ANSWER;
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

  function seekTo(seconds: number) {
    const player = audioRef.current;
    if (!player) return;
    clipEndRef.current = null;
    player.currentTime = seconds;
    void player.play();
  }

  function retry(stimulusId: string) {
    if (current.entries.some(({ key, manualId }) => !manualId && answers[key]?.screening)
      && !window.confirm('再分析すると、この録音の自動検出候補に対する記録が消えます。再分析しますか。')) return;
    setFailedAcknowledged((previous) => ({ ...previous, [stimulusId]: false }));
    setRecordingAssessments((previous) => ({ ...previous, [stimulusId]: '' }));
    setAnswers((previous) => Object.fromEntries(
      Object.entries(previous).filter(([key]) => !key.startsWith(`${stimulusId}:`) || key.startsWith(`${stimulusId}:manual:`)),
    ));
    onRetry(stimulusId);
  }

  function addManualCandidate() {
    if (!trial || detection?.status !== 'ready') return;
    const startS = Number(manualStart);
    const endS = Number(manualEnd);
    const duration = audioRef.current?.duration;
    if (!manualStart.trim() || !manualEnd.trim() || !Number.isFinite(startS) || !Number.isFinite(endS)
      || startS < 0 || endS <= startS || (duration != null && Number.isFinite(duration) && endS > duration + 0.05)) {
      setManualError('録音内の開始秒と終了秒を正しく入力してください。');
      return;
    }
    const id = crypto.randomUUID();
    const candidate: PauseCandidate = { startS, endS, durationMs: (endS - startS) * 1000, source: 'manual' };
    setManualCandidates((previous) => ({
      ...previous, [trial.stimulusId]: [...(previous[trial.stimulusId] ?? []), { id, candidate }],
    }));
    setAnswers((previous) => ({ ...previous, [`${trial.stimulusId}:manual:${id}`]: { ...EMPTY_ANSWER, screening: 'ask' } }));
    setManualStart('');
    setManualEnd('');
    setManualError('');
  }

  function removeManualCandidate(stimulusId: string, id: string) {
    setManualCandidates((previous) => ({
      ...previous, [stimulusId]: (previous[stimulusId] ?? []).filter((item) => item.id !== id),
    }));
  }

  function submit() {
    if (!canSubmit) return;
    const confirmedAtIso = new Date().toISOString();
    const reviews: Record<string, PauseReview> = {};
    for (const { item, entries } of rows) {
      const state = detections[item.stimulusId];
      if (state?.status === 'ready') {
        const annotations: PauseAnnotation[] = entries.map(({ candidate, key }) => {
          const answer = answers[key];
          return {
            ...candidate,
            decisionBy: answer.screening === 'exclude' ? 'experimenter' : 'participant',
            decision: answer.decision === 'confirmed' ? 'confirmed' : 'rejected',
            reason: answer.decision === 'confirmed' ? answer.reason as PauseReason : null,
            note: answer.note.trim(),
            pauseMoraPosition: answer.decision === 'confirmed' && answer.moraPosition !== '' ? answer.moraPosition : null,
            readingError: answer.decision !== 'confirmed' || answer.readingError === '' ? null : answer.readingError === 'yes',
            selfRepair: answer.decision !== 'confirmed' || answer.selfRepair === '' ? null : answer.selfRepair === 'yes',
          };
        });
        const recordingAssessment = recordingAssessments[item.stimulusId] || 'uncertain';
        reviews[item.stimulusId] = {
          status: 'reviewed',
          analysis: state.analysis,
          annotations,
          error: null,
          confirmedAtIso,
          recordingAssessment,
          positions: buildPositionResults(item.stimulusMetadata, recordingAssessment, annotations),
        };
      } else {
        reviews[item.stimulusId] = {
          status: 'analysis_failed',
          analysis: null,
          annotations: [],
          error: state?.status === 'error' ? state.message : '分析結果がありません。',
          confirmedAtIso,
          recordingAssessment: 'analysis_failed',
          positions: buildPositionResults(item.stimulusMetadata, 'analysis_failed', []),
        };
      }
    }
    onSubmit(reviews);
  }

  if (stage === 'waiting') {
    return (
      <CardShell className="max-w-5xl text-center">
        <div className="space-y-8 py-8">
          <h1 className="text-5xl font-semibold">お疲れさまでした。</h1>
          <p className="text-3xl leading-relaxed text-slate-700">
            これから、こちらで録音を整理します。<br />
            準備ができたらお声がけしますので、<br />それまで少しお休みください。
          </p>
          <button type="button" className="mt-8 rounded-xl border border-slate-300 px-5 py-3 text-lg text-slate-600 hover:bg-slate-50"
            onClick={() => setStage('prepare')}>実験者用・録音を整理する</button>
        </div>
      </CardShell>
    );
  }

  const remaining = visibleRows.find((row) => interviewing ? !row.answered : !row.prepared);
  const next = visibleRows.find((row) => row.index > activeIndex && (interviewing ? !row.answered : !row.prepared)) ?? remaining;

  return (
    <CardShell className="max-w-7xl">
      <div className="space-y-7">
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold text-slate-900">{interviewing ? '読み方を一緒に振り返りましょう' : '録音の整理（実験者用）'}</h1>
          {!interviewing && (
            <p className="text-xl leading-8 text-slate-600">
              参加者にはお休みいただき、各録音を確認してください。聞きたい箇所を選び、明らかな誤検出だけを除外します。
            </p>
          )}
          <p className="text-xl text-slate-600">
            {interviewing ? '確認済み' : '整理済み'} {completedCount} / {visibleRows.length} 件 ・ {interviewing ? '一緒に聞く箇所' : '聞き取りリスト'} {selectedCount} か所
          </p>
        </div>

        {!interviewing && selectedCount > 0 && (
          <details className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-lg">
            <summary className="cursor-pointer font-medium text-sky-900">聞き取りリストを見る（{interviewRows.length} 件の録音）</summary>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {interviewRows.map(({ item, index, selected }) => (
                <li key={item.stimulusId}>
                  <button type="button" className="w-full rounded-lg bg-white p-3 text-left hover:text-sky-800" onClick={() => selectTrial(index)}>
                    {index + 1}. {item.stimulusText}
                    <span className="block text-base text-slate-600">
                      {selected.map(({ candidate }) => `${candidate.startS.toFixed(2)}–${candidate.endS.toFixed(2)} 秒`).join('、')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label="確認する文字列" className="grid max-h-[34rem] content-start gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-1">
            {visibleRows.map(({ item, index, entries, selected, prepared, answered }, listIndex) => {
              const state = detections[item.stimulusId];
              const complete = interviewing ? answered : prepared;
              const label = state?.status === 'error' ? `分析失敗${failedAcknowledged[item.stimulusId] ? '・確認済み' : ''}`
                : state?.status === 'ready' ? `${interviewing ? selected.length : entries.length} か所${complete ? '・確認済み' : ''}`
                  : '分析中';
              return (
                <button
                  key={item.stimulusId}
                  type="button"
                  onClick={() => selectTrial(index)}
                  aria-current={index === activeIndex ? 'step' : undefined}
                  className={`rounded-2xl border px-4 py-3 text-left text-xl ${index === activeIndex
                    ? 'border-sky-500 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="block font-semibold">{listIndex + 1}. {item.stimulusText}</span>
                  <span className="block text-base">{label}</span>
                </button>
              );
            })}
          </nav>

          {trial && (
            <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-3xl font-semibold">{trial.stimulusText}</h2>
                {!interviewing && detection?.status === 'ready' && (
                  <SecondaryButton onClick={() => retry(trial.stimulusId)}>この録音を再分析</SecondaryButton>
                )}
              </div>
              <audio
                ref={audioRef}
                src={audioSource?.stimulusId === trial.stimulusId ? audioSource.url : undefined}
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

              <AudioAnalysisCharts
                key={trial.stimulusId}
                audioBlob={trial.audioBlob}
                pauses={visibleEntries.map(({ candidate }) => candidate)}
                playerRef={audioRef}
                onSeek={seekTo}
              />

              {detection?.status === 'ready' && visibleEntries.length === 0 && (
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

              {detection?.status === 'ready' && visibleEntries.map(({ candidate, key, manualId }, index) => {
                const answer = answers[key] ?? EMPTY_ANSWER;
                return (
                  <section key={key} className="space-y-4 rounded-2xl border border-slate-200 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-2xl font-semibold">
                        {interviewing ? '箇所' : '候補'} {index + 1} {candidate.startS.toFixed(3)}–{candidate.endS.toFixed(3)} 秒
                        {!interviewing && <span className="ml-3 text-base font-normal text-slate-500">
                          {candidate.source === 'energy' ? '音量変化' : candidate.source === 'manual' ? '手動追加' : 'Silero VAD'}
                        </span>}
                      </h3>
                      <button type="button" className="rounded-xl border border-sky-300 px-4 py-2 text-xl font-medium text-sky-800 hover:bg-sky-50" onClick={() => void playAround(candidate.startS, candidate.endS)}>
                        前後を再生（{Math.round(candidate.durationMs)} ms）
                      </button>
                      {!interviewing && manualId && <button type="button" className="rounded-xl border border-rose-300 px-3 py-2 text-base text-rose-800" onClick={() => removeManualCandidate(trial.stimulusId, manualId)}>削除</button>}
                    </div>
                    {!interviewing ? (
                      <fieldset className="space-y-3 text-xl">
                        <legend className="font-medium">聞き取りリストに入れますか</legend>
                        <label className="mr-6 inline-flex items-center gap-2">
                          <input type="radio" name={key} checked={answer.screening === 'ask'}
                            onChange={() => updateAnswer(key, { screening: 'ask' })} />参加者に聞く
                        </label>
                        <label className="inline-flex items-center gap-2">
                          <input type="radio" name={key} checked={answer.screening === 'exclude'}
                            onChange={() => updateAnswer(key, { ...EMPTY_ANSWER, screening: 'exclude' })} />誤検出として除外
                        </label>
                      </fieldset>
                    ) : (
                      <fieldset className="space-y-2 text-xl">
                        <legend className="font-medium">実際にポーズでしたか</legend>
                        <label className="mr-6 inline-flex items-center gap-2"><input type="radio" name={key} checked={answer.decision === 'confirmed'} onChange={() => updateAnswer(key, { decision: 'confirmed' })} />はい</label>
                        <label className="inline-flex items-center gap-2"><input type="radio" name={key} checked={answer.decision === 'rejected'} onChange={() => updateAnswer(key, { decision: 'rejected', reason: '', note: '' })} />いいえ</label>
                      </fieldset>
                    )}
                    {interviewing && answer.decision === 'confirmed' && (
                      <>
                        <label className="block space-y-2 text-xl">
                          <span className="block font-medium">そのときの状態（覚えている範囲で）</span>
                          <select value={answer.reason} onChange={(event) => updateAnswer(key, { reason: event.target.value as PauseReason })} className="w-full rounded-xl border border-slate-300 p-3">
                            <option value="">最も近いものを選択してください</option>
                            {REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                          </select>
                        </label>
                        <label className="block space-y-2 text-xl">
                          <span className="block font-medium">補足（任意。「その他」は入力してください）</span>
                          <textarea value={answer.note} onChange={(event) => updateAnswer(key, { note: event.target.value })} rows={2} className="w-full rounded-xl border border-slate-300 p-3" />
                        </label>
                      </>
                    )}
                    {!interviewing && answer.screening === 'ask' && (
                      <div className="rounded-xl border border-slate-200 p-3 text-lg">
                        <p className="font-medium">モーラ位置と読みの確認</p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                          <label>ポーズ位置
                            <select value={answer.moraPosition} onChange={(event) => updateAnswer(key, { moraPosition: event.target.value ? Number(event.target.value) : '' })} className="mt-1 w-full rounded-lg border p-2">
                              <option value="">判定できない</option>
                              {Array.from({ length: Math.max(0, (trial.stimulusMetadata?.moraCount ?? 1) - 1) }, (_, offset) => offset + 1).map((position) => (
                                <option key={position} value={position}>第{position}モーラの後</option>
                              ))}
                            </select>
                          </label>
                          <label>誤読
                            <select value={answer.readingError} onChange={(event) => updateAnswer(key, { readingError: event.target.value as Answer['readingError'] })} className="mt-1 w-full rounded-lg border p-2">
                              <option value="">未判定</option><option value="yes">あり</option><option value="no">なし</option>
                            </select>
                          </label>
                          <label>言い直し
                            <select value={answer.selfRepair} onChange={(event) => updateAnswer(key, { selfRepair: event.target.value as Answer['selfRepair'] })} className="mt-1 w-full rounded-lg border p-2">
                              <option value="">未判定</option><option value="yes">あり</option><option value="no">なし</option>
                            </select>
                          </label>
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
              {!interviewing && detection?.status === 'ready' && (
                <details className="rounded-2xl border border-slate-200 p-5 text-lg">
                  <summary className="cursor-pointer font-medium">実験者用：検出されなかったポーズを追加</summary>
                  <p className="mt-3 text-slate-600">波形・スペクトログラムをクリックして時刻を確認し、開始と終了の秒数を入力してください。</p>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <label>開始（秒）<input type="number" min="0" step="0.001" value={manualStart} onChange={(event) => setManualStart(event.target.value)} className="mt-1 block w-36 rounded-lg border p-2" /></label>
                    <label>終了（秒）<input type="number" min="0" step="0.001" value={manualEnd} onChange={(event) => setManualEnd(event.target.value)} className="mt-1 block w-36 rounded-lg border p-2" /></label>
                    <SecondaryButton onClick={addManualCandidate}>追加する</SecondaryButton>
                  </div>
                  {manualError && <p role="alert" className="mt-2 text-rose-700">{manualError}</p>}
                </details>
              )}
              {!interviewing && detection?.status === 'ready' && (
                <fieldset className="space-y-2 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-lg">
                  <legend className="px-2 font-medium">録音全体の確認（実験者）</legend>
                  <p>録音全体を聞き、聞き取りリストに入れた箇所の位置を確認してください。誤読がある場合や位置が不明な場合は「判定できない」を選びます。</p>
                  <label className="block">判定結果
                    <select value={recordingAssessments[trial.stimulusId] ?? ''} onChange={(event) => setRecordingAssessments((previous) => ({ ...previous, [trial.stimulusId]: event.target.value as typeof recordingAssessments[string] }))} className="mt-1 w-full rounded-lg border p-2">
                      <option value="">選択してください</option>
                      <option value="complete">候補を確認済み・ほかにポーズなし・位置を確定できる</option>
                      <option value="reading_error">誤読のため位置を判定できない</option>
                      <option value="uncertain">候補漏れ・位置不明などで判定できない</option>
                    </select>
                  </label>
                </fieldset>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
          {interviewing && <SecondaryButton onClick={() => {
            selectTrial(activeIndex);
            setStage('prepare');
          }}>実験者用・整理に戻る</SecondaryButton>}
          {remaining && (
            <p className="text-lg text-slate-600" role="status">
              {interviewing ? 'ポーズの有無と理由を確認してください。'
                : '各候補と録音全体の判定を確認してください。位置が不明な場合は「判定できない」を選んでください。'}
            </p>
          )}
          {next && next.index !== activeIndex && (
            <SecondaryButton onClick={() => selectTrial(next.index)}>次の未確認の録音へ</SecondaryButton>
          )}
          {!interviewing && selectedCount > 0 ? (
            <PrimaryButton disabled={!prepared} onClick={() => {
              selectTrial(interviewRows[0].index);
              setStage('interview');
            }}>聞き取りを始める（{selectedCount} か所）</PrimaryButton>
          ) : (
            <PrimaryButton onClick={submit} disabled={!canSubmit}>
              {interviewing ? '確認を終えてアンケートへ' : '聞き取りなしでアンケートへ'}
            </PrimaryButton>
          )}
        </div>
      </div>
    </CardShell>
  );
}
