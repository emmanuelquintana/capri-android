"""Compare downloaded engines on local mono 16 kHz test data. Never saves audio or transcripts."""
import argparse
import csv
import json
from pathlib import Path
import re
from time import perf_counter
import wave

from assistant import recognize


def offline(name, folder, lang):
    import numpy as np
    import sherpa_onnx as so
    def local(filename):
        return str(folder / filename)
    if name == "parakeet":
        engine = so.OfflineRecognizer.from_transducer(
            encoder=local("encoder.int8.onnx"), decoder=local("decoder.int8.onnx"),
            joiner=local("joiner.int8.onnx"), tokens=local("tokens.txt"),
            model_type="nemo_transducer", num_threads=2)
    else:
        prefix = "base-" if (folder / "base-tokens.txt").exists() else ""
        engine = so.OfflineRecognizer.from_whisper(
            encoder=local(prefix + "encoder.int8.onnx"), decoder=local(prefix + "decoder.int8.onnx"),
            tokens=local(prefix + "tokens.txt"), language=lang, num_threads=2)

    def run(path):
        with wave.open(str(path)) as wav:
            if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, 16000):
                raise ValueError("Expected mono PCM16 16 kHz")
            pcm = wav.readframes(wav.getnframes())
        stream = engine.create_stream()
        stream.accept_waveform(16000, np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768)
        engine.decode_stream(stream)
        return stream.result.text
    return run


def edits(ref, actual):
    row = list(range(len(actual) + 1))
    for i, word in enumerate(ref, 1):
        old, row = row, [i]
        for j, candidate in enumerate(actual, 1):
            row.append(min(row[-1]+1, old[j]+1, old[j-1]+(word != candidate)))
    return row[-1]


def words(text):
    return re.findall(r"\w+", text.casefold())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("engine", choices=["parakeet", "whisper", "faster-whisper"])
    parser.add_argument("model", type=Path)
    parser.add_argument("csv", type=Path)
    parser.add_argument("lang", choices=["es", "en"])
    args = parser.parse_args()
    if args.engine == "faster-whisper":
        from faster_whisper import WhisperModel
        instance = WhisperModel(str(args.model), device="cpu", compute_type="int8",
                                cpu_threads=2, local_files_only=True)
        def run(path):
            return recognize(instance, path.read_bytes(), args.lang)
    else:
        run = offline(args.engine, args.model, args.lang)
    errors = count = 0
    times = []
    with args.csv.open(encoding="utf8") as handle:
        for item in csv.DictReader(handle):
            expected = words(item["said"])
            start = perf_counter()
            answer = run(args.csv.parent / item["file"])
            times.append(round((perf_counter()-start)*1000))
            count += len(expected)
            errors += edits(expected, words(answer))
    print(json.dumps(dict(engine=args.engine, lang=args.lang, samples=len(times), words=count,
                          errors=errors, wer=errors/count if count else None, decode_ms=times)))


if __name__ == "__main__":
    main()
