"""Regression checks for the pause boundary and recording lead-in."""

from io import BytesIO
import unittest

import numpy as np
import soundfile as sf

from pause_detector import SAMPLE_RATE, detect_pauses


def wav(samples: np.ndarray) -> bytes:
    buffer = BytesIO()
    sf.write(buffer, samples, SAMPLE_RATE, format="WAV", subtype="PCM_16")
    return buffer.getvalue()


def tone(samples: np.ndarray, start_s: float, duration_s: float, amplitude: float) -> None:
    start = round(start_s * SAMPLE_RATE)
    length = round(duration_s * SAMPLE_RATE)
    samples[start:start + length] = amplitude * np.sin(
        2 * np.pi * 220 * np.arange(length) / SAMPLE_RATE
    )


class PauseDetectorTests(unittest.TestCase):
    def test_200_ms_boundary(self) -> None:
        for gap_ms, expected_count in ((180, 0), (200, 1), (220, 1)):
            with self.subTest(gap_ms=gap_ms):
                samples = np.zeros(SAMPLE_RATE * 2, dtype=np.float32)
                tone(samples, 0.45, 0.30, 0.12)
                tone(samples, 0.75 + gap_ms / 1000, 0.30, 0.12)
                result = detect_pauses(wav(samples), 200)
                self.assertEqual(result["n_internal_pauses"], expected_count)

    def test_lead_in_noise_is_not_a_pause(self) -> None:
        samples = np.zeros(SAMPLE_RATE * 3, dtype=np.float32)
        rng = np.random.default_rng(15)
        samples[round(.12 * SAMPLE_RATE):round(.42 * SAMPLE_RATE)] = rng.normal(
            0, .009, round(.30 * SAMPLE_RATE)
        )
        tone(samples, .90, .55, .10)
        tone(samples, 1.85, .22, .04)

        result = detect_pauses(wav(samples), 200)
        self.assertEqual(result["n_internal_pauses"], 1)
        self.assertGreater(result["internal_pauses"][0]["start_s"], 1.4)


if __name__ == "__main__":
    unittest.main()
