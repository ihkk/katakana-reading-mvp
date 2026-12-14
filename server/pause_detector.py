"""Detect internal pause candidates with Silero VAD and adaptive signal energy."""

from functools import lru_cache
from importlib.metadata import version
from io import BytesIO
from math import gcd
from threading import Lock

import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly
from silero_vad import get_speech_timestamps, load_silero_vad


SAMPLE_RATE = 16000
DEFAULT_MIN_PAUSE_MS = 250.0
VAD_THRESHOLD = 0.35
ENERGY_FRAME_MS = 20
ENERGY_HOP_MS = 10
ENERGY_MIN_SPEECH_MS = 60
ENERGY_MAX_INTERNAL_GAP_MS = 50
ENERGY_ONSET_PEAK_RATIO = 0.3
_inference_lock = Lock()


@lru_cache(maxsize=1)
def _model():
    return load_silero_vad()


def energy_segments(mono: np.ndarray) -> tuple[list[dict], float]:
    """Find sustained acoustic activity relative to this recording's noise floor."""
    frame = SAMPLE_RATE * ENERGY_FRAME_MS // 1000
    hop = SAMPLE_RATE * ENERGY_HOP_MS // 1000
    rms = np.asarray([
        np.sqrt(np.mean(np.square(mono[start:start + frame], dtype=np.float64)))
        for start in range(0, max(1, len(mono) - frame + 1), hop)
    ])
    noise = float(np.percentile(rms, 25))
    strong = float(np.percentile(rms, 95))
    threshold = max(0.002, noise * 2, noise + (strong - noise) * 0.08)
    if strong < 0.003:
        return [], threshold

    active = rms >= threshold
    runs = []
    start = None
    for index, is_active in enumerate(active):
        if is_active and start is None:
            start = index
        if start is not None and (not is_active or index == len(active) - 1):
            end = index if not is_active else index + 1
            runs.append({
                # The frame is centered on the estimated activity boundary.
                # Using its full width would shorten a real gap by one frame.
                "start": min(len(mono), start * hop + frame // 2),
                "end": min(len(mono), (end - 1) * hop + frame // 2),
                "peak_rms": float(np.max(rms[start:end])),
            })
            start = None

    merged = []
    max_gap = SAMPLE_RATE * ENERGY_MAX_INTERNAL_GAP_MS // 1000
    for run in runs:
        if merged and run["start"] - merged[-1]["end"] <= max_gap:
            merged[-1]["end"] = run["end"]
            merged[-1]["peak_rms"] = max(merged[-1]["peak_rms"], run["peak_rms"])
        else:
            merged.append(run.copy())
    min_speech = SAMPLE_RATE * ENERGY_MIN_SPEECH_MS // 1000
    return [run for run in merged if run["end"] - run["start"] >= min_speech], threshold


def detect_pauses(audio_bytes: bytes, min_pause_ms: float = DEFAULT_MIN_PAUSE_MS) -> dict:
    if not 100 <= min_pause_ms <= 2000:
        raise ValueError("Pause threshold must be between 100 and 2000 ms")
    data, original_rate = sf.read(BytesIO(audio_bytes), dtype="float32", always_2d=True)
    if data.size == 0:
        raise ValueError("Empty audio")

    mono = data.mean(axis=1, dtype=np.float32)
    if original_rate != SAMPLE_RATE:
        divisor = gcd(original_rate, SAMPLE_RATE)
        mono = resample_poly(mono, SAMPLE_RATE // divisor, original_rate // divisor)

    audio = torch.from_numpy(np.ascontiguousarray(mono, dtype=np.float32))
    with _inference_lock:
        speech = get_speech_timestamps(
            audio,
            _model(),
            sampling_rate=SAMPLE_RATE,
            threshold=VAD_THRESHOLD,
            min_speech_duration_ms=50,
            min_silence_duration_ms=80,
            speech_pad_ms=0,
            return_seconds=False,
        )

    def seconds(sample_index: int) -> float:
        return round(sample_index / SAMPLE_RATE, 3)

    energy, energy_threshold = energy_segments(mono)
    if energy:
        strongest_peak = max(item["peak_rms"] for item in energy)
        # A faint sound before the first spoken word is recording lead-in, not
        # the first side of an internal pause. VAD-confirmed speech remains valid
        # even when its energy is lower than the loudest part of the recording.
        first_spoken = next((index for index, item in enumerate(energy)
                             if item["peak_rms"] >= strongest_peak * ENERGY_ONSET_PEAK_RATIO
                             or any(item["start"] < spoken["end"]
                                    and item["end"] > spoken["start"] for spoken in speech)),
                            len(energy))
        energy = energy[first_spoken:]

    def gaps_between(segments: list[dict], source: str) -> list[dict]:
        gaps = []
        for before, after in zip(segments, segments[1:]):
            start, end = before["end"], after["start"]
            duration_ms = (end - start) * 1000.0 / SAMPLE_RATE
            if duration_ms >= min_pause_ms:
                gaps.append({
                    "start_s": seconds(start),
                    "end_s": seconds(end),
                    "duration_ms": round(duration_ms, 1),
                    "source": source,
                })
        return gaps

    pauses = gaps_between(speech, "silero")
    for candidate in gaps_between(energy, "energy"):
        if not any(candidate["start_s"] < found["end_s"]
                   and candidate["end_s"] > found["start_s"] for found in pauses):
            pauses.append(candidate)
    pauses.sort(key=lambda item: item["start_s"])

    return {
        "detector": "silero-vad+adaptive-energy",
        "detector_version": f"{version('silero-vad')}+energy-v2",
        "sample_rate_hz": SAMPLE_RATE,
        "pause_threshold_ms": min_pause_ms,
        "speech_detection_threshold": VAD_THRESHOLD,
        "energy_threshold_rms": round(energy_threshold, 6),
        "speech_segments": [
            {"start_s": seconds(item["start"]), "end_s": seconds(item["end"])}
            for item in speech
        ],
        "internal_pauses": pauses,
        "n_internal_pauses": len(pauses),
    }
