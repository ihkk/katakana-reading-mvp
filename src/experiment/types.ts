export type Phase =
  | 'setup'
  | 'experimentInfo'
  | 'instructions'
  | 'practiceConfirmation'
  | 'standby'
  | 'countdown'
  | 'recording'
  | 'lexicalKnowledge'
  | 'meaningRecording'
  | 'survey'
  | 'pauseReview'
  | 'intermission'
  | 'backgroundSurvey'
  | 'done';

export type ExperimentMode = 'practice' | 'main';
export type StimulusScript = 'hiragana' | 'katakana' | 'mixed' | 'unknown';
export type PracticeType = 'normal' | 'none';
export type InstructionReturnTarget = 'practice' | 'main' | null;

export type StimulusItem = {
  id: string;
  text: string;
};

export type StimulusCondition = 'A' | 'B' | 'C';
export type Experiment2Stimulus = StimulusItem & {
  groupId: string;
  condition: StimulusCondition;
  stimulusType: 'existing_compound' | 'novel_compound' | 'nonword';
  script: 'hiragana' | 'katakana';
  characterCount: number;
  moraCount: number;
  moraSequence: string[];
  targetPosition: number;
  targetCharacterPosition: number;
  structuralBoundaryPositions: number[];
  boundaryType: 'existing' | 'hypothesized' | 'matched_only';
  targetParity: 'odd' | 'even';
  component1: string | null;
  component2: string | null;
};
export type ScheduledStimulus = Experiment2Stimulus & { blockIndex: number };
export type PriorExposure = 'yes' | 'no' | 'unsure';
export type MeaningKnowledge = 'known' | 'inferred' | 'unknown';

export type SurveyResponse = {
  familiarity: number;
  confidence: number;
  listeningFreq: number;
  speakingFreq: number;
  paperReadingFreq: number;
  handwritingFreq: number;
  screenReadingFreq: number;
  digitalInputFreq: number;
};

export type BackgroundSurveyResponse = {
  japaneseNative: 'yes' | 'no';
  japaneseLearningPeriod: string;
  japaneseCertification: string;
  englishProficiency: string;
  otherLanguages: string;
};

export type PauseCandidate = {
  startS: number;
  endS: number;
  durationMs: number;
  source: 'silero' | 'energy' | 'manual';
};

export type PauseAnalysis = {
  detector: string;
  detectorVersion: string;
  pauseThresholdMs: number;
  speechDetectionThreshold: number;
  energyThresholdRms: number;
  candidates: PauseCandidate[];
};

export type PauseDetectionState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; analysis: PauseAnalysis }
  | { status: 'error'; message: string };

export type PauseReason =
  | 'hesitation'
  | 'breath'
  | 'intentional'
  | 'other'
  | 'unknown';

export type PauseAnnotation = PauseCandidate & {
  decisionBy: 'experimenter' | 'participant';
  decision: 'confirmed' | 'rejected';
  reason: PauseReason | null;
  note: string;
  pauseMoraPosition: number | null;
  readingError: boolean | null;
  selfRepair: boolean | null;
};

export type PositionAssessment = 'absent' | 'present' | 'indeterminate';
export type PositionResult = {
  moraPosition: number;
  isTargetPosition: boolean;
  isStructuralBoundary: boolean;
  isEvenMora: boolean;
  pauseStatus: PositionAssessment;
};

export type PauseReview = {
  status: 'reviewed' | 'analysis_failed';
  analysis: PauseAnalysis | null;
  annotations: PauseAnnotation[];
  error: string | null;
  confirmedAtIso: string;
  recordingAssessment: 'complete' | 'reading_error' | 'uncertain' | 'analysis_failed';
  positions: PositionResult[];
};

export type TrialResult = {
  mode: ExperimentMode;
  practiceType: PracticeType;
  trialIndex: number;
  stimulusId: string;
  stimulusText: string;
  stimulusScript: StimulusScript;
  length: number;
  stimulusMetadata: Experiment2Stimulus | null;
  blockIndex: number | null;
  priorExposure: PriorExposure | null;
  meaningKnowledge: MeaningKnowledge | null;
  stimOnsetMs: number;
  recordStartMs: number;
  recordStopMs: number;
  rtKeyMs: number;
  audioMime: string;
  audioExt: string;
  audioFile: string;
  audioBlob: Blob;
  meaningRecordStartMs: number | null;
  meaningRecordStopMs: number | null;
  meaningRtMs: number | null;
  meaningAudioMime: string | null;
  meaningAudioExt: string | null;
  meaningAudioFile: string | null;
  meaningAudioBlob: Blob | null;
  responses: SurveyResponse;
  pauseReview: PauseReview | null;
};

export type ExperimentMeta = {
  subjectId: string;
  startTimeIso: string;
  endTimeIso?: string;
  consent: {
    method: 'paper';
    recordedInApp: false;
  };
  audioMimeChosen?: string;
  mainStimulusOrder: string[];
  experimentVersion: 'experiment2';
  randomSeed: number;
  counterbalanceIndex: number;
  blockOrders: string[][];
  testGroupIds: string[];
  pauseThresholdMs: number;
  practiceSkipped: boolean;
  practiceStimulusOrder: string[];
  browser: string;
};

export type TempReadingRecording = {
  trialIndex: number;
  stimulus: StimulusItem | ScheduledStimulus;
  stimOnsetMs: number;
  recordStartMs: number;
  recordStopMs?: number;
  audioBlob?: Blob;
  audioMime?: string;
  audioExt?: string;
  audioFile?: string;
  priorExposure?: PriorExposure;
  meaningKnowledge?: MeaningKnowledge;
};

export type TempMeaningRecording = {
  startMs?: number;
  stopMs?: number;
  audioBlob?: Blob;
  audioMime?: string;
  audioExt?: string;
  audioFile?: string;
};

export type ZipFileInput = {
  filename: string;
  blob: Blob;
};

export type InstructionVisualType = 'reading' | 'meaning' | 'rating' | 'pauseReview' | 'practice';
