import type { PauseAnalysis, PauseCandidate } from './types';

type DetectorPause = {
  start_s: number;
  end_s: number;
  duration_ms: number;
  source: 'silero' | 'energy';
};

function encodeMonoWav(buffer: AudioBuffer): Blob {
  const samples = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const source = buffer.getChannelData(channel);
    for (let index = 0; index < source.length; index += 1) {
      samples[index] += source[index] / buffer.numberOfChannels;
    }
  }

  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  for (const [offset, tag] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']] as const) {
    for (let index = 0; index < tag.length; index += 1) {
      view.setUint8(offset + index, tag.charCodeAt(index));
    }
  }
  view.setUint32(4, bytes.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, samples.length * 2, true);

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(44 + index * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

async function toWav(audioBlob: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await audioBlob.arrayBuffer());
    return encodeMonoWav(buffer);
  } finally {
    await context.close();
  }
}

function isPause(value: unknown): value is DetectorPause {
  if (typeof value !== 'object' || value === null) return false;
  const pause = value as Partial<DetectorPause>;
  return typeof pause.start_s === 'number' && Number.isFinite(pause.start_s)
    && typeof pause.end_s === 'number' && Number.isFinite(pause.end_s)
    && typeof pause.duration_ms === 'number' && Number.isFinite(pause.duration_ms)
    && (pause.source === 'silero' || pause.source === 'energy')
    && pause.start_s >= 0 && pause.end_s > pause.start_s && pause.duration_ms > 0;
}

function parseAnalysis(value: unknown): PauseAnalysis {
  if (typeof value !== 'object' || value === null) throw new Error('分析結果を読み込めません。');
  const result = value as Record<string, unknown>;
  if (!Array.isArray(result.internal_pauses) || !result.internal_pauses.every(isPause)
    || typeof result.detector !== 'string'
    || typeof result.detector_version !== 'string'
    || typeof result.pause_threshold_ms !== 'number'
    || typeof result.speech_detection_threshold !== 'number'
    || typeof result.energy_threshold_rms !== 'number') {
    throw new Error('分析結果の形式が正しくありません。');
  }
  const candidates: PauseCandidate[] = result.internal_pauses.map((pause: DetectorPause) => ({
    startS: pause.start_s,
    endS: pause.end_s,
    durationMs: pause.duration_ms,
    source: pause.source,
  }));
  return {
    detector: result.detector,
    detectorVersion: result.detector_version,
    pauseThresholdMs: result.pause_threshold_ms,
    speechDetectionThreshold: result.speech_detection_threshold,
    energyThresholdRms: result.energy_threshold_rms,
    candidates,
  };
}

export async function analyzeReadingAudio(audioBlob: Blob, minPauseMs: number): Promise<PauseAnalysis> {
  let wav: Blob;
  try {
    wav = await toWav(audioBlob);
  } catch {
    throw new Error('録音を WAV に変換できませんでした。');
  }

  let response: Response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 120_000);
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'audio/wav', 'X-Min-Pause-Ms': String(minPauseMs) },
      body: wav,
      signal: controller.signal,
    });
  } catch {
    throw new Error(controller.signal.aborted
      ? 'ポーズ分析がタイムアウトしました。'
      : '分析サーバーに接続できません。');
  } finally {
    window.clearTimeout(timeout);
  }

  let payload: { error?: string; result?: unknown };
  try {
    payload = await response.json();
  } catch {
    throw new Error('分析サーバーの応答を読み込めません。');
  }
  if (!response.ok) throw new Error(payload.error || 'ポーズ検出に失敗しました。');
  return parseAnalysis(payload.result);
}
