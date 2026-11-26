import type { BackgroundSurveyResponse, ExperimentMeta, TrialResult } from './types';

export function createResultsJsonBlob(
  meta: ExperimentMeta | null,
  backgroundSurvey: BackgroundSurveyResponse | null,
  practiceResults: TrialResult[],
  mainResults: TrialResult[],
) {
  if (!meta) return null;
  const formatTrials = (trials: TrialResult[]) => trials.map((r) => ({
    mode: r.mode,
    practiceType: r.practiceType,
    trialIndex: r.trialIndex,
    stimulusId: r.stimulusId,
    stimulusText: r.stimulusText,
    stimulusScript: r.stimulusScript,
    length: r.length,
    rtKeyMs: r.rtKeyMs,
    audioFile: r.audioFile,
    meaningRtMs: r.meaningRtMs,
    meaningAudioFile: r.meaningAudioFile,
    responses: r.responses,
    pauseReview: r.pauseReview,
  }));

  const exportable = {
    meta,
    backgroundSurvey,
    practiceTrials: formatTrials(practiceResults),
    mainTrials: formatTrials(mainResults),
  };

  return new Blob([JSON.stringify(exportable, null, 2)], { type: 'application/json' });
}

export function createResultsCsvBlob(
  meta: ExperimentMeta | null,
  practiceResults: TrialResult[],
  mainResults: TrialResult[],
) {
  if (!meta) return null;
  const escapeCsvCell = (value: string | number | undefined) => {
    const text = value == null ? '' : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };

  const headers = [
    'subjectId',
    'mode',
    'practiceType',
    'trialIndex',
    'stimulusId',
    'stimulusText',
    'stimulusScript',
    'length',
    'rtKeyMs',
    'meaningRtMs',
    'familiarity',
    'confidence',
    'listeningFreq',
    'speakingFreq',
    'paperReadingFreq',
    'handwritingFreq',
    'screenReadingFreq',
    'digitalInputFreq',
    'pauseReviewStatus',
    'pauseCandidateCount',
    'confirmedPauseCount',
    'audioFile',
    'meaningAudioFile',
  ];
  const allResults = [...practiceResults, ...mainResults];
  const rows = allResults.map((r) => [
    meta.subjectId,
    r.mode,
    r.practiceType,
    r.trialIndex,
    r.stimulusId,
    r.stimulusText,
    r.stimulusScript,
    r.length,
    Math.round(r.rtKeyMs),
    Math.round(r.meaningRtMs),
    r.responses.familiarity,
    r.responses.confidence,
    r.responses.listeningFreq,
    r.responses.speakingFreq,
    r.responses.paperReadingFreq,
    r.responses.handwritingFreq,
    r.responses.screenReadingFreq,
    r.responses.digitalInputFreq,
    r.pauseReview?.status ?? '',
    r.pauseReview?.analysis?.candidates.length ?? '',
    r.pauseReview?.annotations.filter((pause) => pause.decision === 'confirmed').length ?? '',
    r.audioFile,
    r.meaningAudioFile,
  ]);
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');

  return new Blob([`\uFEFF${csv}\n`], { type: 'text/csv;charset=utf-8' });
}

export function createPausesCsvBlob(meta: ExperimentMeta | null, mainResults: TrialResult[]) {
  if (!meta) return null;
  const escapeCsvCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const headers = [
    'subjectId', 'trialIndex', 'stimulusId', 'stimulusText', 'reviewStatus',
    'detector', 'detectorVersion', 'pauseThresholdMs', 'speechDetectionThreshold',
    'startS', 'endS', 'durationMs', 'decision', 'reason', 'note',
  ];
  const rows = mainResults.flatMap((trial) =>
    (trial.pauseReview?.annotations ?? []).map((pause) => [
      meta.subjectId,
      trial.trialIndex,
      trial.stimulusId,
      trial.stimulusText,
      trial.pauseReview?.status ?? '',
      trial.pauseReview?.analysis?.detector ?? '',
      trial.pauseReview?.analysis?.detectorVersion ?? '',
      trial.pauseReview?.analysis?.pauseThresholdMs ?? '',
      trial.pauseReview?.analysis?.speechDetectionThreshold ?? '',
      pause.startS,
      pause.endS,
      pause.durationMs,
      pause.decision,
      pause.reason ?? '',
      pause.note,
    ]));
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
  return new Blob([`\uFEFF${csv}\n`], { type: 'text/csv;charset=utf-8' });
}

export function createBackgroundSurveyCsvBlob(
  meta: ExperimentMeta | null,
  backgroundSurvey: BackgroundSurveyResponse | null,
) {
  if (!meta || !backgroundSurvey) return null;
  const escapeCsvCell = (value: string | number | undefined) => {
    const text = value == null ? '' : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };

  const headers = [
    'subjectId',
    'japaneseNative',
    'japaneseLearningPeriod',
    'japaneseCertification',
    'englishProficiency',
    'otherLanguages',
  ];
  const row = [
    meta.subjectId,
    backgroundSurvey.japaneseNative,
    backgroundSurvey.japaneseLearningPeriod,
    backgroundSurvey.japaneseCertification,
    backgroundSurvey.englishProficiency,
    backgroundSurvey.otherLanguages,
  ];
  const csv = [
    headers.map(escapeCsvCell).join(','),
    row.map(escapeCsvCell).join(','),
  ].join('\n');

  return new Blob([`\uFEFF${csv}\n`], { type: 'text/csv;charset=utf-8' });
}
