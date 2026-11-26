"""Detect internal pause candidates with the same Silero VAD settings as the demo."""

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
MIN_PAUSE_MS = 250.0
VAD_THRESHOLD = 0.35
_inference_lock = Lock()


@lru_cache(maxsize=1)
def _model():
    return load_silero_vad()


def detect_pauses(audio_bytes: bytes) -> dict:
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

    pauses = []
    for before, after in zip(speech, speech[1:]):
        start, end = before["end"], after["start"]
        duration_ms = (end - start) * 1000.0 / SAMPLE_RATE
        if duration_ms >= MIN_PAUSE_MS:
            pauses.append({
                "start_s": seconds(start),
                "end_s": seconds(end),
                "duration_ms": round(duration_ms, 1),
            })

    return {
        "detector": "silero-vad",
        "detector_version": version("silero-vad"),
        "sample_rate_hz": SAMPLE_RATE,
        "pause_threshold_ms": MIN_PAUSE_MS,
        "speech_detection_threshold": VAD_THRESHOLD,
        "speech_segments": [
            {"start_s": seconds(item["start"]), "end_s": seconds(item["end"])}
            for item in speech
        ],
        "internal_pauses": pauses,
        "n_internal_pauses": len(pauses),
    }
