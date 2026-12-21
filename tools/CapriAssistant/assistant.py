"""CapriAssistant. Local-only HTTP adapter for one explicitly selected ASR backend."""
import hashlib
import hmac
import http.client
import io
import json
import os
import secrets
import wave
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

REV = "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66"
FILES = {
    "config.json": "56a6d8110d311f19c8f0471e562832c7527f146b567275bfca59fcf7c184da9a",
    "model.bin": "d01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9",
    "tokenizer.json": "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab",
    "vocabulary.txt": "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913",
}


SMALL_REV = "536b0662742c02347bc0e980a01041f333bce120"
SMALL_FILES = {
    **FILES,
    "config.json": "b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828",
    "model.bin": "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671",
}


def prepare(root, size="base"):
    rev, files = {"base": (REV, FILES), "small": (SMALL_REV, SMALL_FILES)}[size]
    from urllib.request import urlopen
    root.mkdir(parents=True, exist_ok=True)
    for name, digest in files.items():
        path = root / name
        if path.exists() and checksum(path) == digest:
            continue
        url = f"https://huggingface.co/Systran/faster-whisper-{size}/resolve/{rev}/{name}"
        tmp = root / (name + ".part")
        with urlopen(url, timeout=60) as source, tmp.open("wb") as target:
            while block := source.read(1024 * 1024):
                if target.tell() + len(block) > 490_000_000:
                    raise ValueError(name)
                target.write(block)
        if checksum(tmp) != digest:
            raise ValueError(name)
        tmp.replace(path)


def checksum(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def external(model, data, lang, key):
    if model == "nova-2":
        host = "api.deepgram.com"
        path = f"/v1/listen?model=nova-2&smart_format=true&language={lang}"
        mime, auth = "audio/wav", "Token "
    elif model == "whisper-1":
        host, path = "api.openai.com", "/v1/audio/transcriptions"
        boundary = secrets.token_hex(20)
        mime, auth = "multipart/form-data; boundary=" + boundary, "Bearer "
        def field(name):
            return f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"'
        data = (field("model") + "\r\n\r\nwhisper-1\r\n" + field("language") +
                "\r\n\r\n" + lang + "\r\n" + field("file") +
                '; filename="voice.wav"\r\nContent-Type: audio/wav\r\n\r\n').encode() + data + f"\r\n--{boundary}--\r\n".encode()
    else:
        raise ValueError(model)
    conn = http.client.HTTPSConnection(host, timeout=5)
    try:
        conn.request("POST", path, data, {"Authorization": auth + key, "Content-Type": mime})
        response = conn.getresponse()
        if response.status != 200:
            raise OSError(response.status)
        result = json.loads(response.read(65536))
        if model == "nova-2":
            return result["results"]["channels"][0]["alternatives"][0]["transcript"]
        return result["text"]
    finally:
        conn.close()


def recognize(engine, data, lang):
    if lang not in ("es", "en"):
        raise ValueError("language")
    with wave.open(io.BytesIO(data)) as wav:
        if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 16000):
            raise ValueError("format")
        count = wav.getnframes()
        if not 1600 <= count <= 320000:
            raise ValueError("length")
        pcm = wav.readframes(count)
        if len(pcm) != count * 2:
            raise ValueError("length")
    if isinstance(engine, tuple):
        return external(engine[0], data, lang, engine[1])
    import numpy as np
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    segments, _ = engine.transcribe(samples, language=lang, beam_size=2,
                                    condition_on_previous_text=False, vad_filter=True)
    return " ".join(s.text.strip() for s in segments if s.no_speech_prob < .65)


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(6)

    def log_message(self, *args):
        pass

    def reply(self, status, **payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        return hmac.compare_digest(self.headers.get("Authorization", "").encode(),
                                   ("Bearer " + self.server.token).encode())

    def do_GET(self):
        if not self.authorized():
            return self.reply(401)
        if self.path != "/v1/models":
            return self.reply(404)
        self.reply(200, data=[{"id": self.server.model}])

    def do_POST(self):
        if not self.authorized():
            return self.reply(401)
        if self.path != "/v1/capri/transcribe" or self.headers.get("X-Model") != self.server.model:
            return self.reply(404)
        try:
            size = int(self.headers["Content-Length"])
            if not 44 < size <= 640044 or self.headers.get("Content-Type") != "audio/wav":
                return self.reply(413)
            audio = self.rfile.read(size)
            text = recognize(self.server.engine, audio, self.headers.get("X-Language"))
        except (ValueError, TypeError, EOFError, wave.Error):
            return self.reply(400)
        except Exception:
            return self.reply(502)
        self.reply(200, text=text)


if __name__ == "__main__":
    token = os.environ["CAPRI_TOKEN"]
    if len(token) < 24:
        raise SystemExit("CAPRI_TOKEN must contain at least 24 characters")
    model = os.getenv("CAPRI_MODEL", "faster-whisper")
    if model == "faster-whisper":
        from faster_whisper import WhisperModel
        size = os.getenv("CAPRI_SIZE", "base")
        revision = {"base": REV, "small": SMALL_REV}[size]
        folder = Path(os.getenv("CAPRI_DIR", str(Path.home() / ".capri-assistant" / revision)))
        prepare(folder, size)
        engine = WhisperModel(str(folder), device="cpu", compute_type="int8", cpu_threads=2, local_files_only=True)
    else:
        key = {"whisper-1": "OPENAI_API_KEY", "nova-2": "DEEPGRAM_API_KEY"}[model]
        engine = (model, os.environ[key])
    with HTTPServer(("127.0.0.1", 8765), Handler) as server:
        server.engine, server.model, server.token = engine, model, token
        server.serve_forever()
