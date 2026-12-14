import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import type { PauseCandidate } from '../experiment/types';

type Envelope = { min: Float32Array; max: Float32Array };
type ChartData = {
  duration: number;
  peaks: Envelope;
  spectrum: HTMLCanvasElement;
  maxHz: number;
};

const LEFT = 58;
const RIGHT = 16;
const TOP = 10;
const BOTTOM = 28;

function makeEnvelope(samples: Float32Array): Envelope {
  const count = Math.min(samples.length, 4096);
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  for (let bin = 0; bin < count; bin += 1) {
    const start = Math.floor(bin * samples.length / count);
    const end = Math.floor((bin + 1) * samples.length / count);
    for (let index = start; index < end; index += 1) {
      min[bin] = Math.min(min[bin], samples[index]);
      max[bin] = Math.max(max[bin], samples[index]);
    }
  }
  return { min, max };
}

function fft(real: Float64Array, imaginary: Float64Array) {
  for (let index = 1, swapped = 0; index < real.length; index += 1) {
    let bit = real.length >> 1;
    for (; swapped & bit; bit >>= 1) swapped ^= bit;
    swapped ^= bit;
    if (index < swapped) {
      [real[index], real[swapped]] = [real[swapped], real[index]];
      [imaginary[index], imaginary[swapped]] = [imaginary[swapped], imaginary[index]];
    }
  }
  for (let size = 2; size <= real.length; size *= 2) {
    const half = size / 2;
    for (let offset = 0; offset < half; offset += 1) {
      const angle = -2 * Math.PI * offset / size;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      for (let index = offset; index < real.length; index += size) {
        const next = index + half;
        const nextReal = real[next] * cosine - imaginary[next] * sine;
        const nextImaginary = real[next] * sine + imaginary[next] * cosine;
        real[next] = real[index] - nextReal;
        imaginary[next] = imaginary[index] - nextImaginary;
        real[index] += nextReal;
        imaginary[index] += nextImaginary;
      }
    }
  }
}

async function makeSpectrogram(samples: Float32Array, rate: number, cancelled: () => boolean) {
  const size = 2048;
  const columns = Math.max(1, Math.min(900, Math.ceil(samples.length / (size / 4))));
  const rows = 160;
  const maxHz = Math.min(rate / 2, 8000);
  const canvas = document.createElement('canvas');
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas を使用できません。');
  const pixels = context.createImageData(columns, rows);
  const real = new Float64Array(size);
  const imaginary = new Float64Array(size);
  const windowValues = Float64Array.from(real, (_, index) =>
    0.5 - 0.5 * Math.cos(2 * Math.PI * index / (size - 1)));
  const windowSum = windowValues.reduce((sum, value) => sum + value, 0);
  const power = new Float64Array(size / 2 + 1);

  for (let x = 0; x < columns; x += 1) {
    if (x % 48 === 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      if (cancelled()) return null;
    }
    const start = Math.floor((x + 0.5) * samples.length / columns) - size / 2;
    for (let index = 0; index < size; index += 1) {
      real[index] = (samples[start + index] ?? 0) * windowValues[index];
    }
    imaginary.fill(0);
    fft(real, imaginary);
    for (let bin = 0; bin < power.length; bin += 1) {
      power[bin] = real[bin] ** 2 + imaginary[bin] ** 2;
    }
    for (let y = 0; y < rows; y += 1) {
      const low = (rows - y - 1) / rows * maxHz * size / rate;
      const high = (rows - y) / rows * maxHz * size / rate;
      let peak = 0;
      for (let bin = Math.floor(low); bin <= Math.floor(high); bin += 1) {
        peak = Math.max(peak, power[bin]);
      }
      const db = 20 * Math.log10(Math.sqrt(peak) * 2 / windowSum);
      const level = Math.max(0, Math.min(1, (db + 80) / 80));
      const pixel = 4 * (y * columns + x);
      pixels.data[pixel] = 11 + 240 * level ** 2;
      pixels.data[pixel + 1] = 19 + 217 * level;
      pixels.data[pixel + 2] = 36 + 200 * Math.sin(level * Math.PI / 2);
      pixels.data[pixel + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return { canvas, maxHz };
}

function drawChart(canvas: HTMLCanvasElement, data: ChartData, pauses: PauseCandidate[], spectrum: boolean) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  if (!width || !height) return;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  if (plotWidth <= 0 || plotHeight <= 0) return;
  const xAt = (seconds: number) => LEFT + Math.min(1, seconds / data.duration) * plotWidth;
  context.fillStyle = '#0b1324';
  context.fillRect(LEFT, TOP, plotWidth, plotHeight);
  if (spectrum) {
    context.drawImage(data.spectrum, LEFT, TOP, plotWidth, plotHeight);
  } else {
    context.strokeStyle = '#76e0f1';
    context.beginPath();
    for (let x = 0; x < plotWidth; x += 1) {
      const start = Math.floor(x / plotWidth * data.peaks.min.length);
      const end = Math.ceil((x + 1) / plotWidth * data.peaks.min.length);
      let low = 0;
      let high = 0;
      for (let bin = start; bin < end; bin += 1) {
        low = Math.min(low, data.peaks.min[bin] ?? 0);
        high = Math.max(high, data.peaks.max[bin] ?? 0);
      }
      context.moveTo(LEFT + x + 0.5, TOP + plotHeight * (1 - high) / 2);
      context.lineTo(LEFT + x + 0.5, TOP + plotHeight * (1 - low) / 2);
    }
    context.stroke();
  }

  context.save();
  context.beginPath();
  context.rect(LEFT, TOP, plotWidth, plotHeight);
  context.clip();
  for (const pause of pauses) {
    context.fillStyle = 'rgba(251, 191, 36, 0.28)';
    context.fillRect(xAt(pause.startS), TOP, xAt(pause.endS) - xAt(pause.startS), plotHeight);
    context.fillStyle = '#fbbf24';
    context.fillRect(xAt(pause.startS), TOP, 1, plotHeight);
    context.fillRect(xAt(pause.endS), TOP, 1, plotHeight);
  }
  context.restore();

  context.font = '12px system-ui';
  context.fillStyle = '#475569';
  context.textBaseline = 'middle';
  context.textAlign = 'right';
  const levels = spectrum ? 4 : 2;
  for (let tick = 0; tick <= levels; tick += 1) {
    const label = spectrum ? `${(data.maxHz * (1 - tick / levels) / 1000).toFixed(1)}k`
      : String(1 - tick);
    context.fillText(label, LEFT - 6, TOP + plotHeight * tick / levels);
  }
  const ticks = Math.max(1, Math.floor(plotWidth / 90));
  for (let tick = 0; tick <= ticks; tick += 1) {
    context.textAlign = tick === 0 ? 'left' : tick === ticks ? 'right' : 'center';
    context.fillText(`${(tick / ticks * data.duration).toFixed(2)}s`, LEFT + tick / ticks * plotWidth, height - 10);
  }
}

export function AudioAnalysisCharts({ audioBlob, pauses, playerRef, onSeek }: {
  audioBlob: Blob;
  pauses: PauseCandidate[];
  playerRef: RefObject<HTMLAudioElement | null>;
  onSeek: (seconds: number) => void;
}) {
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState('');
  const waveformRef = useRef<HTMLCanvasElement>(null);
  const spectrumRef = useRef<HTMLCanvasElement>(null);
  const waveformCursorRef = useRef<HTMLDivElement>(null);
  const spectrumCursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const context = new AudioContext();
    async function prepare() {
      try {
        const buffer = await context.decodeAudioData(await audioBlob.arrayBuffer());
        const samples = new Float32Array(buffer.length);
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          const source = buffer.getChannelData(channel);
          for (let index = 0; index < source.length; index += 1) {
            samples[index] += source[index] / buffer.numberOfChannels;
          }
        }
        const peaks = makeEnvelope(samples);
        const spectrogram = await makeSpectrogram(samples, buffer.sampleRate, () => cancelled);
        if (!cancelled && spectrogram) {
          setData({ duration: buffer.duration, peaks, spectrum: spectrogram.canvas, maxHz: spectrogram.maxHz });
        }
      } catch {
        if (!cancelled) setError('録音の波形とスペクトログラムを表示できません。');
      }
    }
    void prepare();
    return () => {
      cancelled = true;
      void context.close();
    };
  }, [audioBlob]);

  useEffect(() => {
    if (!data) return;
    const waveform = waveformRef.current;
    const spectrum = spectrumRef.current;
    if (!waveform || !spectrum) return;
    const render = () => {
      drawChart(waveform, data, pauses, false);
      drawChart(spectrum, data, pauses, true);
    };
    render();
    const observer = new ResizeObserver(render);
    observer.observe(waveform);
    observer.observe(spectrum);
    return () => observer.disconnect();
  }, [data, pauses]);

  useEffect(() => {
    if (!data) return;
    let frame = 0;
    const updateCursor = () => {
      const fraction = Math.max(0, Math.min(1, (playerRef.current?.currentTime ?? 0) / data.duration));
      const width = waveformCursorRef.current?.parentElement?.clientWidth ?? 0;
      const offset = width > LEFT + RIGHT ? fraction * (width - LEFT - RIGHT) : 0;
      for (const cursor of [waveformCursorRef.current, spectrumCursorRef.current]) {
        if (cursor) cursor.style.transform = `translate3d(${offset}px, 0, 0)`;
      }
      frame = window.requestAnimationFrame(updateCursor);
    };
    updateCursor();
    return () => window.cancelAnimationFrame(frame);
  }, [data, playerRef]);

  function seek(event: MouseEvent<HTMLCanvasElement>) {
    if (!data) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const fraction = Math.max(0, Math.min(1, (x - LEFT) / (bounds.width - LEFT - RIGHT)));
    onSeek(fraction * data.duration);
  }

  if (error) return <p role="status" className="text-lg text-amber-700">{error}</p>;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      {!data && <p role="status" className="text-lg text-slate-500">波形とスペクトログラムを作成しています…</p>}
      <div className={data ? 'space-y-4' : 'hidden'}>
        <div>
          <h3 className="mb-2 text-xl font-semibold text-slate-800">波形</h3>
          <div className="relative">
            <canvas ref={waveformRef} onClick={seek} className="h-40 w-full cursor-pointer rounded-xl" aria-label="読み上げ音声の波形。クリックすると再生位置を移動します" />
            <div ref={waveformCursorRef} aria-hidden="true" className="pointer-events-none absolute bottom-[28px] left-[58px] top-[10px] w-0.5 bg-white" />
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-xl font-semibold text-slate-800">スペクトログラム（周波数の時間変化）</h3>
          <div className="relative">
            <canvas ref={spectrumRef} onClick={seek} className="h-52 w-full cursor-pointer rounded-xl" aria-label="読み上げ音声のスペクトログラム。クリックすると再生位置を移動します" />
            <div ref={spectrumCursorRef} aria-hidden="true" className="pointer-events-none absolute bottom-[28px] left-[58px] top-[10px] w-0.5 bg-white" />
          </div>
        </div>
        <p className="text-base text-amber-800">橙色はポーズ候補、白線は再生位置です。図をクリックするとその位置から再生できます。</p>
      </div>
    </div>
  );
}
