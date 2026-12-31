import io
import json
import os
import secrets
import threading
import unittest
import wave
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch, MagicMock
from assistant import Handler, HTTPServer, external, recognize


def silence():
    out = io.BytesIO()
    with wave.open(out, 'wb') as wav:
        wav.setparams((1, 2, 16000, 0, 'NONE', 'NONE'))
        wav.writeframes(bytes(32000))
    return out.getvalue()


class Checks(unittest.TestCase):
    def test_invalid(self):
        for data, lang in [(b'bad', 'en'), (silence(), 'es&invalid'), (silence()[:-2], 'es')]:
            with self.assertRaises((ValueError, EOFError, wave.Error)):
                recognize(None, data, lang)

    @patch('http.client.HTTPSConnection')
    def test_cloud_formats(self, connect):
        response = connect.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"text":"test"}'
        self.assertEqual(external("whisper-1", silence(), "en", "placeholder"), "test")
        self.assertIn(b'filename="voice.wav"', connect.return_value.request.call_args.args[2])
        response.read.return_value = b'{"results":{"channels":[{"alternatives":[{"transcript":"test"}]}]}}'
        self.assertEqual(external("nova-2", silence(), "en", "placeholder"), "test")
        self.assertEqual(connect.return_value.request.call_args.args[2], silence())

    def test_http(self):
        with HTTPServer(("127.0.0.1", 0), Handler) as server:
            server.token = secrets.token_hex(24)
            server.model = "faster-whisper"
            server.engine = MagicMock()
            server.engine.transcribe.return_value = ([], None)
            if os.getenv('CAPRI_TEST_WAV'):
                from faster_whisper import WhisperModel
                server.engine = WhisperModel(os.environ['CAPRI_DIR'], device='cpu', compute_type='int8',
                                             cpu_threads=2, local_files_only=True)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                def post(data, token, engine):
                    conn = HTTPConnection(*server.server_address, timeout=10)
                    conn.request("POST", "/v1/capri/transcribe", data,
                                 {"Authorization": "Bearer " + token, "Content-Type": "audio/wav",
                                  "X-Model": engine, "X-Language": "en"})
                    res = conn.getresponse()
                    return res.status, json.loads(res.read())
                self.assertEqual(post(silence(), "wrong", server.model)[0], 401)
                self.assertEqual(post(silence(), server.token, "nova-2")[0], 404)
                self.assertEqual(post(silence(), server.token, server.model), (200, {"text": ""}))
                if os.getenv('CAPRI_TEST_WAV'):
                    result = post(Path(os.environ['CAPRI_TEST_WAV']).read_bytes(), server.token, server.model)
                    self.assertIn("yellow lamps", result[1]["text"])
            finally:
                server.shutdown()
