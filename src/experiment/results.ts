import type { BackgroundSurveyResponse, ExperimentMeta, TrialResult } from './types';

type CsvValue = string | number | boolean | null | undefined;
const escapeCsvCell = (value: CsvValue) => `"${String(value ?? '').replaceAll('"', '""')}"`;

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
    stimulusMetadata: r.stimulusMetadata,
    blockIndex: r.blockIndex,
    priorExposure: r.priorExposure,
    meaningKnowledge: r.meaningKnowledge,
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
  const headers = [
    'subjectId',
    'mode',
    'practiceType',
    'trialIndex',
    'stimulusId',
    'stimulusText',
    'stimulusScript',
    'length',
    'group_id', 'condition', 'stimulus_type', 'block_index', 'character_count',
    'mora_count', 'mora_sequence', 'target_position', 'target_character_position',
    'structural_boundary_positions', 'boundary_type', 'target_parity',
    'component_1', 'component_2', 'prior_exposure', 'meaning_knowledge', 'random_seed', 'test_group_ids',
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
    r.stimulusMetadata?.groupId,
    r.stimulusMetadata?.condition,
    r.stimulusMetadata?.stimulusType,
    r.blockIndex,
    r.stimulusMetadata?.characterCount,
    r.stimulusMetadata?.moraCount,
    r.stimulusMetadata?.moraSequence.join('・'),
    r.stimulusMetadata?.targetPosition,
    r.stimulusMetadata?.targetCharacterPosition,
    r.stimulusMetadata?.structuralBoundaryPositions.join(';'),
    r.stimulusMetadata?.boundaryType,
    r.stimulusMetadata?.targetParity,
    r.stimulusMetadata?.component1,
    r.stimulusMetadata?.component2,
    r.priorExposure,
    r.meaningKnowledge,
    meta.randomSeed,
    meta.testGroupIds?.join(';') ?? '',
    Math.round(r.rtKeyMs),
    r.meaningRtMs == null ? null : Math.round(r.meaningRtMs),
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
  const headers = [
    'subjectId', 'trialIndex', 'stimulusId', 'stimulusText', 'reviewStatus',
    'group_id', 'condition', 'stimulus_type', 'block_index',
    'detector', 'detectorVersion', 'pauseThresholdMs', 'speechDetectionThreshold',
    'energyThresholdRms', 'startS', 'endS', 'durationMs', 'candidateSource',
    'pause_mora_position', 'is_target_position', 'is_structural_boundary', 'is_even_mora',
    'reading_error', 'self_repair', 'decision', 'reason', 'note',
    'participant_id', 'stimulus_id', 'trial_index', 'pause_start', 'pause_end',
    'pause_duration_ms', 'pause_reason', 'decision_by',
  ];
  const rows = mainResults.flatMap((trial) =>
    (trial.pauseReview?.annotations ?? []).map((pause) => {
      const stimulus = trial.stimulusMetadata;
      const position = pause.decision === 'confirmed' ? pause.pauseMoraPosition : null;
      return [
      meta.subjectId,
      trial.trialIndex,
      trial.stimulusId,
      trial.stimulusText,
      trial.pauseReview?.status ?? '',
      stimulus?.groupId,
      stimulus?.condition,
      stimulus?.stimulusType,
      trial.blockIndex,
      trial.pauseReview?.analysis?.detector ?? '',
      trial.pauseReview?.analysis?.detectorVersion ?? '',
      trial.pauseReview?.analysis?.pauseThresholdMs ?? '',
      trial.pauseReview?.analysis?.speechDetectionThreshold ?? '',
      trial.pauseReview?.analysis?.energyThresholdRms ?? '',
      pause.startS,
      pause.endS,
      pause.durationMs,
      pause.source,
      position,
      position == null ? null : position === stimulus?.targetPosition,
      position == null ? null : stimulus?.structuralBoundaryPositions.includes(position),
      position == null ? null : position % 2 === 0,
      pause.readingError,
      pause.selfRepair,
      pause.decision,
      pause.reason ?? '',
      pause.note,
      meta.subjectId,
      trial.stimulusId,
      trial.trialIndex,
      pause.startS,
      pause.endS,
      pause.durationMs,
      pause.reason ?? '',
      pause.decisionBy,
      ];
    }));
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
  return new Blob([`\uFEFF${csv}\n`], { type: 'text/csv;charset=utf-8' });
}

export function createPositionsCsvBlob(meta: ExperimentMeta | null, mainResults: TrialResult[]) {
  if (!meta) return null;
  const headers = [
    'subjectId', 'stimulus_id', 'group_id', 'condition', 'stimulus_type', 'trial_index',
    'block_index', 'mora_position', 'is_target_position', 'is_structural_boundary',
    'is_even_mora', 'pause_status', 'recording_assessment',
  ];
  const rows = mainResults.flatMap((trial) => (trial.pauseReview?.positions ?? []).map((position) => [
    meta.subjectId,
    trial.stimulusId,
    trial.stimulusMetadata?.groupId,
    trial.stimulusMetadata?.condition,
    trial.stimulusMetadata?.stimulusType,
    trial.trialIndex,
    trial.blockIndex,
    position.moraPosition,
    position.isTargetPosition,
    position.isStructuralBoundary,
    position.isEvenMora,
    position.pauseStatus,
    trial.pauseReview?.recordingAssessment,
  ]));
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((row) => row.map(escapeCsvCell).join(','))].join('\n');
  return new Blob([`\uFEFF${csv}\n`], { type: 'text/csv;charset=utf-8' });
}

export function createBackgroundSurveyCsvBlob(
  meta: ExperimentMeta | null,
  backgroundSurvey: BackgroundSurveyResponse | null,
) {
  if (!meta || !backgroundSurvey) return null;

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
