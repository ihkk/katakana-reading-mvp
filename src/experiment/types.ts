export type Phase =
  | 'setup'
  | 'experimentInfo'
  | 'consent'
  | 'instructions'
  | 'practiceConfirmation'
  | 'standby'
  | 'countdown'
  | 'recording'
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
};

export type PauseAnalysis = {
  detector: string;
  detectorVersion: string;
  pauseThresholdMs: number;
  speechDetectionThreshold: number;
  candidates: PauseCandidate[];
};

export type PauseDetectionState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; analysis: PauseAnalysis }
  | { status: 'error'; message: string };

export type PauseReason =
  | 'reading'
  | 'self_correction'
  | 'breath'
  | 'environment'
  | 'other'
  | 'unknown';

export type PauseAnnotation = PauseCandidate & {
  decision: 'confirmed' | 'rejected';
  reason: PauseReason | null;
  note: string;
};

export type PauseReview = {
  status: 'reviewed' | 'analysis_failed';
  analysis: PauseAnalysis | null;
  annotations: PauseAnnotation[];
  error: string | null;
  confirmedAtIso: string;
};

export type TrialResult = {
  mode: ExperimentMode;
  practiceType: PracticeType;
  trialIndex: number;
  stimulusId: string;
  stimulusText: string;
  stimulusScript: StimulusScript;
  length: number;
  stimOnsetMs: number;
  recordStartMs: number;
  recordStopMs: number;
  rtKeyMs: number;
  audioMime: string;
  audioExt: string;
  audioFile: string;
  audioBlob: Blob;
  meaningRecordStartMs: number;
  meaningRecordStopMs: number;
  meaningRtMs: number;
  meaningAudioMime: string;
  meaningAudioExt: string;
  meaningAudioFile: string;
  meaningAudioBlob: Blob;
  responses: SurveyResponse;
  pauseReview: PauseReview | null;
};

export type ExperimentMeta = {
  subjectId: string;
  startTimeIso: string;
  endTimeIso?: string;
  consent: {
    participation: true;
    audioRecording: true;
    consentTimeIso: string;
  };
  audioMimeChosen?: string;
  mainStimulusOrder: string[];
  practiceStimulusOrder: string[];
  browser: string;
};

export type TempReadingRecording = {
  trialIndex: number;
  stimulus: StimulusItem;
  stimOnsetMs: number;
  recordStartMs: number;
  recordStopMs?: number;
  audioBlob?: Blob;
  audioMime?: string;
  audioExt?: string;
  audioFile?: string;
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
