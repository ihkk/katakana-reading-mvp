"""Local pause-analysis API. Audio is processed in memory and never saved here."""

import json
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO


HOST = "127.0.0.1"
PORT = 8765
MAX_BYTES = 16 * 1024 * 1024


def validate_wav(body: bytes) -> None:
    with wave.open(BytesIO(body), "rb") as recording:
        if recording.getcomptype() != "NONE" or recording.getsampwidth() != 2:
            raise ValueError("Expected 16-bit PCM WAV")
        if recording.getnchannels() != 1 or recording.getframerate() <= 0:
            raise ValueError("Expected mono PCM WAV")
        frames = recording.getnframes()
        if not frames or len(recording.readframes(frames)) != frames * 2:
            raise ValueError("Missing PCM data")


class PauseHandler(BaseHTTPRequestHandler):
    def send_json(self, status: int, data: dict) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        if self.path != "/api/analyze":
            self.send_json(404, {"error": "Unknown endpoint"})
            return
        if self.headers.get_content_type() != "audio/wav":
            self.send_json(415, {"error": "WAV ファイルを送信してください。"})
            return
        try:
            min_pause_ms = float(self.headers.get("X-Min-Pause-Ms", "250"))
        except ValueError:
            min_pause_ms = 0
        if not 100 <= min_pause_ms <= 2000:
            self.send_json(400, {"error": "ポーズの最小時間は 100〜2000 ms にしてください。"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if not 0 < size <= MAX_BYTES:
            self.send_json(413, {"error": "録音データのサイズが範囲外です。"})
            return

        self.connection.settimeout(120)
        try:
            body = self.rfile.read(size)
            if len(body) != size:
                raise ValueError("Incomplete request body")
            validate_wav(body)
        except (OSError, ValueError, EOFError, wave.Error):
            self.send_json(400, {"error": "WAV ファイルを読み込めません。"})
            return

        try:
            from pause_detector import detect_pauses

            result = detect_pauses(body, min_pause_ms)
        except Exception as error:
            self.log_error("Pause analysis failed: %s", error)
            self.send_json(500, {"error": "ポーズ検出に失敗しました。サーバーのログを確認してください。"})
            return
        self.send_json(200, {"result": result})


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), PauseHandler) as server:
        print(f"Pause API listening on http://{HOST}:{PORT}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
