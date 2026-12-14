import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackgroundSurveyForm, LexicalKnowledgeForm, SurveyForm } from './components/Forms';
import { PauseReviewForm } from './components/PauseReviewForm';
import {
  Badge, BackgroundGlow, CardShell, InfoCard,
  InstructionIllustration, PrimaryButton, SecondaryButton, SpaceKeyBadge,
  StatusRow, TopBar,
} from './components/Ui';
import {
  createZipBlob, downloadBlob, formatLocalTimestampForFilename,
  pickBestAudioMimeType, sanitizeFilenamePart,
} from './experiment/files';
import {
  createBackgroundSurveyCsvBlob, createPausesCsvBlob,
  createPositionsCsvBlob, createResultsCsvBlob, createResultsJsonBlob,
} from './experiment/results';
import { analyzeReadingAudio } from './experiment/pauseAnalysis';
import { createExperiment2Order, EXPERIMENT2_STIMULI } from './experiment/experiment2Stimuli';
import {
  getBrowserLabel, getPracticeType, getStimulusScript,
  PRACTICE_STIMULI,
} from './experiment/stimuli';
import type {
  BackgroundSurveyResponse, ExperimentMeta, ExperimentMode,
  InstructionReturnTarget, InstructionVisualType, PauseDetectionState,
  MeaningKnowledge, PauseReview, Phase, PriorExposure, ScheduledStimulus, SurveyResponse,
  TempMeaningRecording, TempReadingRecording, TrialResult, ZipFileInput,
} from './experiment/types';

/**
 * Katakana Reading Experiment MVP (Light Theme + Instructions + Practice)
 * Flow:
 * setup -> experiment info -> instructions -> practice confirmation -> practice -> main confirmation -> main -> pause review -> background survey -> done
 * Loop: standby -> countdown -> recording -> lexicalKnowledge -> optional meaningRecording -> survey
 */

type InstructionPage = {
  badge: string;
  title: string;
  body: React.ReactNode;
  note?: string;
  warning?: string;
  visual: InstructionVisualType;
};

const INSTRUCTION_PAGES: InstructionPage[] = [
  {
    badge: 'Step 1',
    title: '文字列を声に出して読みます',
    body: (
      <>
        画面に文字列が表示されます。文字列が表示されたら、無理のない範囲で、できるだけ早く正確に読み上げてください。読み終わったら、すぐに
        <SpaceKeyBadge />
        を押してください。
      </>
    ),
    warning: '読み上げの声は録音されます。',
    visual: 'reading',
  },
  {
    badge: 'Step 2',
    title: '見聞きした経験と意味について答えます',
    body: (
      <>
        意味が分かる、または推測できるときは「音声で答える」を押し、説明後に
        <SpaceKeyBadge />
        を押してください。
        <br />
        意味が分からないときは「分からない」を選び、「アンケートへ進む」を押してください。
      </>
    ),
    warning: '意味の説明も録音します。',
    visual: 'meaning',
  },
  {
    badge: 'Step 3',
    title: 'アンケートで5段階評価に回答します',
    body: 'アンケートは1問ずつ表示されます。マウスで1〜5 の数字を選ぶと、次の質問に進みます。',
    visual: 'rating',
  },
  {
    badge: 'Step 4',
    title: '最後に読み方を一緒に\n確認します',
    body: '本番が終わったら、こちらで録音を整理しますので、少しお休みください。そのあと、いくつかの箇所を一緒に聞きながら、読み方を振り返ります。',
    visual: 'pauseReview',
  },
  {
    badge: 'Practice',
    title: 'まずは練習から始めます',
    body: '本番の前に、同じ流れで3回練習します。操作に慣れてから本番に進みます。',
    visual: 'practice',
  },
];

const TEST_GROUP_IDS = new URLSearchParams(window.location.search).get('testGroups')
  ?.split(',').map((groupId) => groupId.trim()).filter(Boolean) ?? [];
const INVALID_TEST_GROUP_IDS = TEST_GROUP_IDS.filter((groupId) =>
  !EXPERIMENT2_STIMULI.some((stimulus) => stimulus.groupId === groupId));

function App() {
  const [orderedMainStimuli, setOrderedMainStimuli] = useState<ScheduledStimulus[]>([]);
  const orderedPracticeStimuli = useMemo(() => PRACTICE_STIMULI, []); // 练习通常不打乱

  const [phase, setPhase] = useState<Phase>('setup');
  const [mode, setMode] = useState<ExperimentMode>('practice');
  const [subjectId, setSubjectId] = useState('');
  const [skipPractice, setSkipPractice] = useState(false);
  const [minPauseMs, setMinPauseMs] = useState(250);
  const [instructionPageIndex, setInstructionPageIndex] = useState(0);
  const [instructionReturnTarget, setInstructionReturnTarget] = useState<InstructionReturnTarget>(null);

  const [streamReady, setStreamReady] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  const [currentTrialIndex, setCurrentTrialIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);

  const [practiceResults, setPracticeResults] = useState<TrialResult[]>([]);
  const [mainResults, setMainResults] = useState<TrialResult[]>([]);
  const [pauseDetections, setPauseDetections] = useState<Record<string, PauseDetectionState>>({});
  const [backgroundSurvey, setBackgroundSurvey] = useState<BackgroundSurveyResponse | null>(null);
  const [meta, setMeta] = useState<ExperimentMeta | null>(null);

  const [tempReading, setTempReading] = useState<TempReadingRecording | null>(null);
  const [tempMeaning, setTempMeaning] = useState<TempMeaningRecording | null>(null);
  const [isMeaningRecording, setIsMeaningRecording] = useState(false);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const meaningAutoStartKeyRef = useRef('');
  const pauseRequestIdsRef = useRef<Record<string, number>>({});

  const activeStimuli = mode === 'practice' ? orderedPracticeStimuli : orderedMainStimuli;
  const currentStimulus = activeStimuli[currentTrialIndex];

  const currentResults = mode === 'practice' ? practiceResults : mainResults;
  const completedTrials = currentResults.length;
  const progressPercent = Math.min((completedTrials / activeStimuli.length) * 100, 100);

  async function requestMic() {
    try {
      setPermissionError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('MediaDevices API is not available');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
      mediaStreamRef.current = stream;
      setStreamReady(true);

      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(device => device.kind === 'audioinput');
      setAudioDevices(audioInputs);

      if (audioInputs.length > 0) {
        const activeTrack = stream.getAudioTracks()[0];
        const activeDeviceId = activeTrack?.getSettings().deviceId;
        setSelectedDeviceId(activeDeviceId || audioInputs[0].deviceId);
      }
    } catch (error) {
      console.error(error);
      setPermissionError('マイク権限の取得に失敗しました。ブラウザ設定を確認してください。');
      setStreamReady(false);
    }
  }

  useEffect(() => {
    requestMic();
  }, []);

  async function switchMicrophone(newDeviceId: string) {
    setSelectedDeviceId(newDeviceId);
    try {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: newDeviceId },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
      mediaStreamRef.current = newStream;
      setStreamReady(true);
    } catch (error) {
      console.error("マイクの切り替えに失敗しました:", error);
      setPermissionError('選択したマイクの起動に失敗しました。');
      setStreamReady(false);
    }
  }

  function startExperiment() {
    if (INVALID_TEST_GROUP_IDS.length > 0) {
      alert(`不明なテストグループ: ${INVALID_TEST_GROUP_IDS.join(', ')}`);
      return;
    }
    if (!subjectId.trim()) {
      alert('Subject ID を入力してください。');
      return;
    }
    if (!streamReady || !mediaStreamRef.current) {
      alert('マイク状態を確認してください。必要に応じて再確認ボタンを押してください。');
      return;
    }

    setPhase('experimentInfo');
  }

  function beginInstructions() {
    const chosen = pickBestAudioMimeType();
    const now = new Date().toISOString();
    const randomSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { trials, counterbalanceIndex } = createExperiment2Order(
      subjectId.trim(), randomSeed, TEST_GROUP_IDS.length ? TEST_GROUP_IDS : undefined,
    );
    setOrderedMainStimuli(trials);
    setMeta({
      subjectId: subjectId.trim(),
      startTimeIso: now,
      consent: {
        method: 'paper',
        recordedInApp: false,
      },
      audioMimeChosen: chosen.mimeType,
      mainStimulusOrder: trials.map((s) => s.id),
      experimentVersion: 'experiment2',
      randomSeed,
      counterbalanceIndex,
      blockOrders: [1, 2, 3].map((block) => trials.filter((item) => item.blockIndex === block).map((item) => item.id)),
      testGroupIds: TEST_GROUP_IDS,
      pauseThresholdMs: minPauseMs,
      practiceSkipped: skipPractice,
      practiceStimulusOrder: skipPractice ? [] : orderedPracticeStimuli.map((s) => s.id),
      browser: getBrowserLabel(),
    });

    // 进入说明环节
    setInstructionReturnTarget(null);
    setInstructionPageIndex(0);
    setPhase('instructions');
  }

  function beginPractice() {
    setInstructionReturnTarget(null);
    setMode('practice');
    setCurrentTrialIndex(0);
    setPracticeResults([]);
    setCountdown(3);
    setPhase('standby');
  }

  function repeatFinalPracticeTrial() {
    setInstructionReturnTarget(null);
    setMode('practice');
    setCurrentTrialIndex(Math.max(orderedPracticeStimuli.length - 1, 0));
    setCountdown(3);
    setPhase('standby');
  }

  function beginMainExperiment() {
    setInstructionReturnTarget(null);
    setMode('main');
    setCurrentTrialIndex(0);
    setMainResults([]);
    setPauseDetections({});
    pauseRequestIdsRef.current = {};
    setCountdown(3);
    setPhase('standby');
  }

  function completeInstructionPages() {
    if (instructionReturnTarget === 'main' || skipPractice) {
      setInstructionReturnTarget(null);
      setPhase('intermission');
      return;
    }

    setInstructionReturnTarget(null);
    setPhase('practiceConfirmation');
  }

  function reviewInstructions(target: Exclude<InstructionReturnTarget, null>) {
    setInstructionReturnTarget(target);
    setInstructionPageIndex(0);
    setPhase('instructions');
  }

  const readingChunksRef = useRef<Blob[]>([]);
  const meaningChunksRef = useRef<Blob[]>([]);

  const analyzeReading = useCallback((stimulusId: string, blob: Blob) => {
    const requestId = (pauseRequestIdsRef.current[stimulusId] ?? 0) + 1;
    pauseRequestIdsRef.current[stimulusId] = requestId;
    setPauseDetections((previous) => ({ ...previous, [stimulusId]: { status: 'loading' } }));
    void analyzeReadingAudio(blob, minPauseMs).then((analysis) => {
      if (pauseRequestIdsRef.current[stimulusId] !== requestId) return;
      setPauseDetections((previous) => ({ ...previous, [stimulusId]: { status: 'ready', analysis } }));
    }).catch((error: unknown) => {
      if (pauseRequestIdsRef.current[stimulusId] !== requestId) return;
      const message = error instanceof Error ? error.message : '不明なエラー';
      setPauseDetections((previous) => ({ ...previous, [stimulusId]: { status: 'error', message } }));
    });
  }, [minPauseMs]);

  const createRecorder = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream) {
      throw new Error('Microphone stream not ready');
    }

    const chosen = pickBestAudioMimeType();
    const recorder = chosen.mimeType
      ? new MediaRecorder(stream, { mimeType: chosen.mimeType })
      : new MediaRecorder(stream);

    return {
      recorder,
      mimeType: chosen.mimeType || recorder.mimeType || 'audio/webm',
      ext: chosen.ext || 'webm',
    };
  }, []);

  const beginReadingRecording = useCallback(() => {
    const stimulus = activeStimuli[currentTrialIndex];
    readingChunksRef.current = [];

    const { recorder, mimeType, ext } = createRecorder();
    const stimOnsetMs = performance.now();

    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        readingChunksRef.current.push(event.data);
      }
    };

    const prefix = mode === 'practice' ? 'practice' : 'trial';
    const filename = `${prefix}_${String(currentTrialIndex + 1).padStart(3, '0')}_reading.${ext}`;

    recorder.onstop = () => {
      const stopMs = performance.now();
      const blob = new Blob(readingChunksRef.current, { type: mimeType });
      if (mode === 'main') analyzeReading(stimulus.id, blob);
      setTempReading((prev) => prev ? { ...prev, recordStopMs: stopMs, audioBlob: blob } : prev);
      setTempMeaning(null);
      setIsMeaningRecording(false);
      setPhase('lexicalKnowledge');
    };

    recorder.start(250);
    setTempReading({
      trialIndex: currentTrialIndex + 1,
      stimulus,
      stimOnsetMs,
      recordStartMs: stimOnsetMs,
      audioMime: mimeType,
      audioExt: ext,
      audioFile: filename,
    });
    setPhase('recording');
  }, [activeStimuli, analyzeReading, createRecorder, currentTrialIndex, mode]);

  function stopReadingRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    recorder.stop();
  }

  const startMeaningRecording = useCallback(() => {
    meaningChunksRef.current = [];
    const { recorder, mimeType, ext } = createRecorder();
    const prefix = mode === 'practice' ? 'practice' : 'trial';
    const filename = `${prefix}_${String(currentTrialIndex + 1).padStart(3, '0')}_meaning.${ext}`;

    mediaRecorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        meaningChunksRef.current.push(event.data);
      }
    };

    const startMs = performance.now();
    recorder.onstop = () => {
      const stopMs = performance.now();
      const blob = new Blob(meaningChunksRef.current, { type: mimeType });
      setTempMeaning((prev) => prev ? { ...prev, stopMs, audioBlob: blob } : prev);
      setIsMeaningRecording(false);
      setPhase('survey');
    };

    setTempMeaning({
      startMs,
      audioMime: mimeType,
      audioExt: ext,
      audioFile: filename,
    });
    setIsMeaningRecording(true);
    recorder.start(250);
  }, [createRecorder, currentTrialIndex, mode]);

  function stopMeaningRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    recorder.stop();
  }

  function submitLexicalKnowledge(priorExposure: PriorExposure, meaningKnowledge: MeaningKnowledge) {
    setTempReading((previous) => previous ? { ...previous, priorExposure, meaningKnowledge } : previous);
    setPhase(meaningKnowledge === 'unknown' ? 'survey' : 'meaningRecording');
  }

  useEffect(() => {
    if (phase !== 'countdown') return;

    const timer = window.setTimeout(() => {
      if (countdown <= 1) {
        beginReadingRecording();
        return;
      }

      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [phase, countdown, beginReadingRecording]);

  useEffect(() => {
    if (phase !== 'recording') return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space') return;
      event.preventDefault();
      stopReadingRecording();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, tempReading]);

  useEffect(() => {
    if (phase !== 'meaningRecording' || isMeaningRecording || tempMeaning?.audioBlob) return;

    const trialKey = `${mode}-${currentTrialIndex}`;
    if (meaningAutoStartKeyRef.current === trialKey) return;

    const timer = window.setTimeout(() => {
      meaningAutoStartKeyRef.current = trialKey;
      startMeaningRecording();
    }, 150);

    return () => window.clearTimeout(timer);
  }, [phase, mode, currentTrialIndex, isMeaningRecording, tempMeaning?.audioBlob, startMeaningRecording]);

  useEffect(() => {
    if (phase !== 'meaningRecording') return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || !isMeaningRecording) return;
      event.preventDefault();
      stopMeaningRecording();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, isMeaningRecording, tempMeaning]);

  function submitSurvey(response: SurveyResponse) {
    if (!tempReading?.audioBlob || tempReading.recordStopMs == null) {
      alert('読み上げ音声データが不完全です。');
      return;
    }

    if (tempReading.meaningKnowledge !== 'unknown'
      && (!tempMeaning?.audioBlob || tempMeaning.startMs == null || tempMeaning.stopMs == null)) {
      alert('音声回答の録音が完了していません。');
      return;
    }

    const result: TrialResult = {
      // Practice words have no experiment-2 metadata or block assignment.
      stimulusMetadata: 'groupId' in tempReading.stimulus ? tempReading.stimulus : null,
      blockIndex: 'blockIndex' in tempReading.stimulus ? tempReading.stimulus.blockIndex : null,
      priorExposure: tempReading.priorExposure ?? null,
      meaningKnowledge: tempReading.meaningKnowledge ?? null,
      mode,
      practiceType: getPracticeType(mode, currentTrialIndex),
      trialIndex: tempReading.trialIndex,
      stimulusId: tempReading.stimulus.id,
      stimulusText: tempReading.stimulus.text,
      stimulusScript: getStimulusScript(tempReading.stimulus.text),
      length: tempReading.stimulus.text.length,
      stimOnsetMs: tempReading.stimOnsetMs,
      recordStartMs: tempReading.recordStartMs,
      recordStopMs: tempReading.recordStopMs,
      rtKeyMs: tempReading.recordStopMs - tempReading.stimOnsetMs,
      audioMime: tempReading.audioMime || 'audio/webm',
      audioExt: tempReading.audioExt || 'webm',
      audioFile: tempReading.audioFile || 'recording.webm',
      audioBlob: tempReading.audioBlob,
      meaningRecordStartMs: tempMeaning?.startMs ?? null,
      meaningRecordStopMs: tempMeaning?.stopMs ?? null,
      meaningRtMs: tempMeaning?.startMs != null && tempMeaning.stopMs != null
        ? tempMeaning.stopMs - tempMeaning.startMs : null,
      meaningAudioMime: tempMeaning?.audioMime ?? null,
      meaningAudioExt: tempMeaning?.audioExt ?? null,
      meaningAudioFile: tempMeaning?.audioFile ?? null,
      meaningAudioBlob: tempMeaning?.audioBlob ?? null,
      responses: response,
      pauseReview: null,
    };

    setTempReading(null);
    setTempMeaning(null);
    setIsMeaningRecording(false);

    if (mode === 'practice') {
      setPracticeResults((prev) => [...prev, result]);
      const isLast = currentTrialIndex >= orderedPracticeStimuli.length - 1;
      if (isLast) {
        setPhase('intermission');
      } else {
        setCurrentTrialIndex((prev) => prev + 1);
        setCountdown(3);
        setPhase('standby');
      }
    } else {
      setMainResults((prev) => [...prev, result]);
      const isLast = currentTrialIndex >= orderedMainStimuli.length - 1;
      if (isLast) {
        setPhase('pauseReview');
      } else {
        setCurrentTrialIndex((prev) => prev + 1);
        setCountdown(3);
        setPhase('standby');
      }
    }
  }

  function retryPauseAnalysis(stimulusId: string) {
    const trial = mainResults.find((item) => item.stimulusId === stimulusId);
    if (trial) analyzeReading(stimulusId, trial.audioBlob);
  }

  function completePauseReview(reviews: Record<string, PauseReview>) {
    setMainResults((previous) => previous.map((trial) => ({
      ...trial,
      pauseReview: reviews[trial.stimulusId],
    })));
    setPhase('backgroundSurvey');
  }

  const startCountdown = useCallback(() => {
    setTempReading(null);
    setTempMeaning(null);
    setIsMeaningRecording(false);
    meaningAutoStartKeyRef.current = '';
    setCountdown(3);
    setPhase('countdown');
  }, []);

  useEffect(() => {
    if (phase !== 'standby') return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat) return;
      event.preventDefault();
      startCountdown();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, startCountdown]);

  function submitBackgroundSurvey(response: BackgroundSurveyResponse) {
    setBackgroundSurvey(response);
    setMeta((prev) => (prev ? { ...prev, endTimeIso: new Date().toISOString() } : prev));
    setPhase('done');
  }

  function exportResultsJson() {
    if (!meta) return;
    const blob = createResultsJsonBlob(meta, backgroundSurvey, practiceResults, mainResults);
    if (!blob) return;
    downloadBlob(blob, `${meta.subjectId || 'subject'}_results.json`);
  }

  function exportResultsCsv() {
    if (!meta) return;
    const blob = createResultsCsvBlob(meta, practiceResults, mainResults);
    if (!blob) return;
    downloadBlob(blob, `${meta.subjectId || 'subject'}_trials.csv`);

    const backgroundBlob = createBackgroundSurveyCsvBlob(meta, backgroundSurvey);
    if (backgroundBlob) {
      downloadBlob(backgroundBlob, `${meta.subjectId || 'subject'}_background_survey.csv`);
    }
    const pausesBlob = createPausesCsvBlob(meta, mainResults);
    if (pausesBlob) {
      downloadBlob(pausesBlob, `${meta.subjectId || 'subject'}_pauses.csv`);
    }
    const positionsBlob = createPositionsCsvBlob(meta, mainResults);
    if (positionsBlob) {
      downloadBlob(positionsBlob, `${meta.subjectId || 'subject'}_positions.csv`);
    }
  }

  function exportAllAudio() {
    const allResults = [...practiceResults, ...mainResults];
    allResults.forEach((r) => {
      downloadBlob(r.audioBlob, r.audioFile);
      if (r.meaningAudioBlob && r.meaningAudioFile) downloadBlob(r.meaningAudioBlob, r.meaningAudioFile);
    });
  }

  async function exportAllDataZip() {
    if (!meta) return;
    const resultsBlob = createResultsJsonBlob(meta, backgroundSurvey, practiceResults, mainResults);
    const csvBlob = createResultsCsvBlob(meta, practiceResults, mainResults);
    const backgroundCsvBlob = createBackgroundSurveyCsvBlob(meta, backgroundSurvey);
    const pausesCsvBlob = createPausesCsvBlob(meta, mainResults);
    const positionsCsvBlob = createPositionsCsvBlob(meta, mainResults);
    if (!resultsBlob || !csvBlob) return;

    const allResults = [...practiceResults, ...mainResults];
    const files: ZipFileInput[] = [
      {
        filename: `${meta.subjectId || 'subject'}_results.json`,
        blob: resultsBlob,
      },
      {
        filename: `${meta.subjectId || 'subject'}_trials.csv`,
        blob: csvBlob,
      },
      ...(backgroundCsvBlob ? [{
        filename: `${meta.subjectId || 'subject'}_background_survey.csv`,
        blob: backgroundCsvBlob,
      }] : []),
      ...(pausesCsvBlob ? [{
        filename: `${meta.subjectId || 'subject'}_pauses.csv`,
        blob: pausesCsvBlob,
      }] : []),
      ...(positionsCsvBlob ? [{
        filename: `${meta.subjectId || 'subject'}_positions.csv`,
        blob: positionsCsvBlob,
      }] : []),
      ...allResults.flatMap((r) => [
        {
          filename: `audio/${r.audioFile}`,
          blob: r.audioBlob,
        },
        ...(r.meaningAudioBlob && r.meaningAudioFile ? [{
          filename: `audio/${r.meaningAudioFile}`,
          blob: r.meaningAudioBlob,
        }] : []),
      ]),
    ];

    const zipBlob = await createZipBlob(files);
    const subjectLabel = sanitizeFilenamePart(meta.subjectId || 'subject');
    const timestamp = formatLocalTimestampForFilename(new Date());
    downloadBlob(zipBlob, `${subjectLabel}_${timestamp}_experiment_data.zip`);
  }

  const instructionPages = skipPractice
    ? INSTRUCTION_PAGES.filter((page) => page.visual !== 'practice')
    : INSTRUCTION_PAGES;
  const instructionPage = instructionPages[instructionPageIndex];
  const isLastInstructionPage = instructionPageIndex === instructionPages.length - 1;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300">
      <BackgroundGlow />
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">

        {/* TopBar 只有在非 setup 且非说明页面显示 */}
        {phase !== 'setup' && phase !== 'experimentInfo' && phase !== 'instructions' && phase !== 'practiceConfirmation' && phase !== 'intermission' && (
          <TopBar
            mode={mode}
            progressPercent={progressPercent}
          />
        )}

        <main className="flex flex-1 items-center justify-center py-4 sm:py-6">

          {phase === 'setup' && (
            <CardShell className="max-w-7xl">
              <div className="space-y-8">
                <div className="space-y-3">
                  <Badge>{TEST_GROUP_IDS.length ? '実験2・テスト実行' : '実験2・読み上げ課題'}</Badge>
                  <h1 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-5xl">実験の準備</h1>
                  <p className="max-w-7xl text-2xl leading-9 text-slate-600">
                    被験者情報を入力します。マイク権限は自動で確認されます。
                  </p>
                  {TEST_GROUP_IDS.length > 0 && (
                    <p className="rounded-xl bg-amber-50 px-4 py-3 text-xl text-amber-900">
                      テスト対象: {TEST_GROUP_IDS.join('・')}（{TEST_GROUP_IDS.length * 3} 件）。正式実験は通常の URL から開始してください。
                    </p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-[1.2fr_0.8fr]">
                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <label className="mb-2 block text-2xl font-medium text-slate-700">Subject ID</label>
                    <input
                      className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 text-2xl text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                      value={subjectId}
                      onChange={(e) => setSubjectId(e.target.value)}
                      placeholder="例: S001"
                    />

                    <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                      <h2 className="text-2xl font-semibold text-slate-900">実験設定</h2>
                      <label className="block space-y-2">
                        <span className="flex items-center justify-between gap-3 text-xl font-medium text-slate-800">
                          <span>ポーズ候補の最小時間</span>
                          <output className="font-semibold text-sky-700">{minPauseMs} ms</output>
                        </span>
                        <input
                          type="range"
                          min="100"
                          max="2000"
                          step="50"
                          value={minPauseMs}
                          onChange={(event) => setMinPauseMs(Number(event.target.value))}
                          className="w-full accent-sky-600"
                        />
                        <span className="block text-base text-slate-600">この長さ以上の内部の無音を候補として表示します。実験2の基準値は 250 ms です。</span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-3 border-t border-slate-200 pt-4">
                        <input
                          type="checkbox"
                          role="switch"
                          checked={skipPractice}
                          onChange={(event) => setSkipPractice(event.target.checked)}
                          className="peer sr-only"
                        />
                        <span aria-hidden="true" className="mt-1 flex h-8 w-14 shrink-0 items-center rounded-full bg-slate-300 p-1 transition peer-checked:bg-sky-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-600">
                          <span className={`h-6 w-6 rounded-full bg-white shadow-sm transition ${skipPractice ? 'translate-x-6' : ''}`} />
                        </span>
                        <span>
                          <span className="block text-2xl font-medium text-slate-800">練習をスキップする</span>
                          <span className="block text-lg text-slate-600">選択すると、操作説明の後に本番の開始確認へ進みます。</span>
                        </span>
                      </label>
                    </div>

                    {audioDevices.length > 0 && (
                      <div className="mt-5">
                        <label className="mb-2 block text-2xl font-medium text-slate-700">マイクを選択</label>
                        <select
                          className="w-full appearance-none rounded-2xl border border-slate-300 bg-white px-5 py-4 text-2xl text-slate-900 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                          value={selectedDeviceId}
                          onChange={(e) => switchMicrophone(e.target.value)}
                        >
                          {audioDevices.map((device, index) => (
                            <option key={device.deviceId || index} value={device.deviceId}>
                              {device.label || `Microphone ${index + 1}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3">
                      <PrimaryButton onClick={startExperiment}>実験説明へ進む</PrimaryButton>
                      <SecondaryButton onClick={requestMic}>マイク権限を再確認</SecondaryButton>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="space-y-4 text-2xl">
                      <StatusRow label="マイク状態" value={streamReady ? '準備完了' : '未許可'} success={streamReady} />
                      <StatusRow label="録音形式" value={pickBestAudioMimeType().mimeType || 'browser default'} />
                      {permissionError ? (
                        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-2xl leading-9 text-rose-700">
                          {permissionError}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-2xl leading-9 text-emerald-700">
                          ページを開くと、ブラウザがマイク権限を確認します。
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'experimentInfo' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-10">
                <div className="space-y-8">
                  <h1 className="text-6xl font-semibold tracking-tight text-slate-900 sm:text-7xl">実験説明</h1>
                  <div className="mx-auto max-w-5xl rounded-3xl border border-slate-200 bg-white px-8 py-10 shadow-sm">
                    <p className="text-4xl font-semibold leading-[1.35] text-slate-900">
                      東京大学 大学院新領域創成科学研究科 人間環境学専攻
                    </p>
                    <p className="mt-5 text-4xl font-semibold leading-[1.35] text-slate-900">
                      革新的学びの創造学寄付講座{'　'}修士課程2年
                    </p>
                  </div>
                </div>
                <div className="flex flex-col-reverse justify-center gap-3 pt-4 sm:flex-row">
                  <SecondaryButton onClick={() => setPhase('setup')}>戻る</SecondaryButton>
                  <PrimaryButton onClick={beginInstructions}>操作説明へ進む</PrimaryButton>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'instructions' && (
            <CardShell className="min-h-[760px] max-w-7xl">
              <div className="flex min-h-[700px] flex-col gap-10">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <Badge>実験説明</Badge>
                  <div className="text-2xl font-semibold text-slate-500">
                    {instructionPageIndex + 1} / {instructionPages.length}
                  </div>
                </div>

                <div className="flex min-h-[420px] flex-1 rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-10 sm:py-10">
                  <div className="grid w-full gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center">
                    <InstructionIllustration type={instructionPage.visual} />

                    <div className="space-y-8">
                      <div className="inline-flex rounded-full bg-sky-50 px-4 py-2 text-2xl font-semibold text-sky-700">
                        {instructionPage.badge}
                      </div>
                      <div className="space-y-5">
                        <h2 className="whitespace-pre-line text-5xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-5xl">
                          {instructionPage.title}
                        </h2>
                        <p className="text-3xl leading-10 text-slate-700">
                          {instructionPage.body}
                        </p>
                      </div>
                      {instructionPage.note && (
                        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 text-2xl leading-9 text-sky-800">
                          {instructionPage.note}
                        </div>
                      )}
                      {instructionPage.warning && (
                        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-2xl font-semibold leading-9 text-rose-900">
                          {instructionPage.warning}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-flow-col auto-cols-fr gap-3" aria-label="説明ページの進捗">
                  {instructionPages.map((page, index) => (
                    <div
                      key={page.badge}
                      className={`h-3 rounded-full transition ${index <= instructionPageIndex ? 'bg-sky-500' : 'bg-slate-200'}`}
                    />
                  ))}
                </div>

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                  <SecondaryButton
                    onClick={() => setInstructionPageIndex((prev) => Math.max(prev - 1, 0))}
                    disabled={instructionPageIndex === 0}
                  >
                    戻る
                  </SecondaryButton>
                  {isLastInstructionPage ? (
                    <PrimaryButton onClick={completeInstructionPages}>
                      確認画面へ進む
                    </PrimaryButton>
                  ) : (
                    <PrimaryButton
                      onClick={() => setInstructionPageIndex((prev) => Math.min(prev + 1, instructionPages.length - 1))}
                    >
                      次へ
                    </PrimaryButton>
                  )}
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'practiceConfirmation' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-8">
                <Badge>練習前確認</Badge>
                <div className="space-y-4">
                  <h2 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
                    操作方法はわかりましたか
                  </h2>
                  <p className="text-4xl font-medium leading-10 text-slate-700">
                    不明な点があれば、説明をもう一度確認できます。<br />
                    文字列が表示されたら、無理のない範囲で、<br />
                    できるだけ早く正確に読み上げてください。<br />
                    準備ができたら練習を始めてください。
                  </p>
                </div>
                <div className="flex flex-col-reverse justify-center gap-3 pt-4 sm:flex-row">
                  <SecondaryButton onClick={() => reviewInstructions('practice')}>
                    説明をもう一度確認する
                  </SecondaryButton>
                  <PrimaryButton onClick={beginPractice}>練習を開始する</PrimaryButton>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'standby' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-10">
                <h2 className="text-5xl font-semibold leading-tight text-slate-900 sm:text-6xl">
                  <SpaceKeyBadge />に指を置いてお待ちください
                </h2>
                <p className="text-4xl font-medium leading-10 text-slate-700">
                  準備ができたら<SpaceKeyBadge />を押してください。
                </p>
              </div>
            </CardShell>
          )}

          {phase === 'countdown' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-10">
                <div className="mx-auto flex h-60 w-60 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-9xl font-semibold text-sky-600 shadow-xl shadow-sky-100 sm:h-72 sm:w-72">
                  {countdown}
                </div>
                <div className="space-y-3">
                  <h2 className="text-5xl font-semibold text-slate-900">まもなく文字列が表示されます</h2>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'recording' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-12">
                <div className="rounded-[2rem] border border-slate-200 bg-white px-6 py-14 shadow-xl shadow-slate-200/50 sm:px-10 sm:py-16">
                  {/* <div className="mx-auto mb-6 flex h-3 w-3 rounded-full bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.6)]" /> */}
                  <div className="whitespace-nowrap text-5xl font-semibold leading-none text-slate-900 sm:text-6xl lg:text-7xl">
                    {currentStimulus.text}
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-5xl font-semibold text-slate-900">読み上げてください</p>
                  <p className="text-4xl font-medium leading-10 text-slate-700">
                    読み終わったら<SpaceKeyBadge />を押してください。
                  </p>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'lexicalKnowledge' && (
            <LexicalKnowledgeForm stimulus={currentStimulus.text} onSubmit={submitLexicalKnowledge} />
          )}

          {phase === 'meaningRecording' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-12">
                <div className="rounded-[2rem] border border-sky-200 bg-sky-50 px-6 py-14 shadow-xl shadow-sky-100/70 sm:px-10 sm:py-16">
                  <div className="whitespace-nowrap text-5xl font-semibold leading-none text-slate-900 sm:text-6xl lg:text-7xl">
                    {currentStimulus.text}
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-4xl font-semibold text-slate-900">意味が分かる、または推測できる場合は、その意味を教えてください</p>
                  <p className="text-2xl text-slate-600">分からない場合は「分からない」と答えてください。</p>
                  <p className="text-4xl font-medium leading-10 text-slate-700">
                    答え終わったら<SpaceKeyBadge />を押してください。
                  </p>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'survey' && (
            <SurveyForm stimulus={currentStimulus.text} onSubmit={submitSurvey} />
          )}

          {phase === 'pauseReview' && (
            <PauseReviewForm
              trials={mainResults}
              detections={pauseDetections}
              onRetry={retryPauseAnalysis}
              onSubmit={completePauseReview}
            />
          )}

          {phase === 'backgroundSurvey' && (
            <BackgroundSurveyForm onSubmit={submitBackgroundSurvey} />
          )}

          {phase === 'intermission' && (
            <CardShell className="max-w-7xl text-center">
              <div className="space-y-8">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-4xl">
                  🎉
                </div>
                <div className="space-y-3">
                  <h2 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
                    {skipPractice ? '本番を始めます' : '操作に慣れましたか'}
                  </h2>
                  <p className="text-3xl font-medium leading-10 text-slate-700">
                    {skipPractice ? '準備ができたら、本番を開始してください。' : <>
                      本番に進む準備ができたら、開始してください。<br />
                      まだ不安がある場合は、最後の練習をもう一度行えます。
                    </>}
                  </p>
                </div>
                <div className="flex flex-col-reverse justify-center gap-3 pt-4 sm:flex-row">
                  {!skipPractice && (
                    <SecondaryButton onClick={repeatFinalPracticeTrial}>
                      最後の練習をもう一度行う
                    </SecondaryButton>
                  )}
                  <PrimaryButton onClick={beginMainExperiment}>本番を開始する</PrimaryButton>
                </div>
              </div>
            </CardShell>
          )}

          {phase === 'done' && (
            <CardShell className="max-w-7xl">
              <div className="space-y-8">
                <div className="space-y-3">
                  <Badge>Completed</Badge>
                  <h2 className="text-5xl font-semibold tracking-tight text-slate-900 sm:text-6xl">実験は以上です</h2>
                  <p className="text-4xl font-semibold leading-10 text-slate-900 sm:text-5xl">
                    ご協力いただき、誠にありがとうございました。
                  </p>
                  <p className="text-2xl leading-9 text-slate-600">
                    すべての回答が保存されました。実験者がデータを保存しますので、少々お待ちください。
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <InfoCard label="保存済み 本番データ" value={`${mainResults.length} 件`} />
                  <InfoCard label="背景アンケート" value={backgroundSurvey ? '回答済み' : '未回答'} />
                  <InfoCard label="Subject ID" value={meta?.subjectId || '-'} />
                </div>

                <div className="flex flex-wrap gap-3">
                  <PrimaryButton onClick={exportAllDataZip}>データ一式をZIPでダウンロード</PrimaryButton>
                  <SecondaryButton onClick={exportResultsJson}>results.json のみ</SecondaryButton>
                  <SecondaryButton onClick={exportResultsCsv}>CSV のみ</SecondaryButton>
                  <SecondaryButton onClick={exportAllAudio}>すべての音声をダウンロード</SecondaryButton>
                </div>
              </div>
            </CardShell>
          )}
        </main>
      </div>
    </div>
  );
}

// ---- Sub Components ----


export default App;
