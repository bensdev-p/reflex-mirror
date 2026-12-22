"""
Records the lines of every case in content/cases with Kokoro (offline, Apache 2.0) and works out when each word is spoken,
so the lips can follow. Writes apps/mirror/public/patient/voice/<case>/*.mp3 and lines.json there.
Only lines that are new or reworded are recorded; delete a case's voice folder to record it all again.

  pip install "sherpa-onnx<1.13" numpy soundfile        (ffmpeg is needed too)

Download and unpack these two from https://github.com/k2-fsa/sherpa-onnx/releases :
  tts-models/kokoro-int8-en-v0_19.tar.bz2
  asr-models/sherpa-onnx-zipformer-small-en-2023-06-26.tar.bz2

  python apps/mirror/scripts/make-voice.py <kokoro folder> <zipformer folder>
"""
import difflib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile as sf

VOICES = {"am_adam": 5, "am_michael": 6}  # the case file names one
SPEED = 0.95

kokoro, asr = Path(sys.argv[1]), Path(sys.argv[2])
repo = Path(__file__).resolve().parents[3]

tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=str(kokoro / "model.int8.onnx"), voices=str(kokoro / "voices.bin"),
        tokens=str(kokoro / "tokens.txt"), data_dir=str(kokoro / "espeak-ng-data")),
    num_threads=4)))
part = lambda n: str(asr / f"{n}-epoch-99-avg-1.onnx")
listener = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=part("encoder"), decoder=part("decoder"), joiner=part("joiner"), tokens=str(asr / "tokens.txt"), num_threads=4)


def plain(word):
    return re.sub(r"[^A-Z']", "", word.upper())


def heard_words(samples, rate):
    """Run speech recognition on the recording to get [word, start time] pairs."""
    stream = listener.create_stream()
    stream.accept_waveform(rate, np.concatenate([samples, np.zeros(rate // 2, np.float32)]))
    listener.decode_stream(stream)
    words = []
    for token, start in zip(stream.result.tokens, stream.result.timestamps):
        if token.startswith((" ", "\u2581")) or not words:
            words.append([token.strip(" \u2581"), start])
        else:
            words[-1][0] += token
    return words


for path in sorted((repo / "content" / "cases").glob("*.json")):
    case = json.loads(path.read_text(encoding="utf-8"))
    voice = VOICES[case["voice"]]
    out = repo / "apps" / "mirror" / "public" / "patient" / "voice" / case["id"]
    out.mkdir(parents=True, exist_ok=True)
    index = out / "lines.json"
    old = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
    lines = {}
    for key, text in case["lines"].items():
        if old.get(key, {}).get("text") == text and (out / f"{key}.mp3").exists():
            lines[key] = old[key]
            continue
        audio = tts.generate(text, sid=voice, speed=SPEED)
        rate = audio.sample_rate
        x = np.array(audio.samples, np.float32)
        loud = np.where(np.abs(x) > 0.01)[0]
        x = x[max(0, loud[0] - rate // 20): loud[-1] + rate * 3 // 20]
        x = x / np.abs(x).max() * 0.85
        length = len(x) / rate

        # Words the recognizer agrees on anchor the timing; anything it misheard is interpolated
        words, heard = text.split(), heard_words(x, rate)
        start = [None] * len(words)
        match = difflib.SequenceMatcher(None, [plain(w) for w in words], [h[0] for h in heard], autojunk=False)
        for m in match.get_matching_blocks():
            for i in range(m.size):
                start[m.a + i] = max(0, heard[m.b + i][1] - 0.04)
        if start[0] is None:
            start[0] = 0.05
        known = [i for i, v in enumerate(start) if v is not None] + [len(words)]
        for a, b in zip(known, known[1:]):
            end = start[b] if b < len(words) else length - 0.15
            for i in range(a + 1, b):
                start[i] = start[a] + (end - start[a]) * (i - a) / (b - a)
        ends = start[1:] + [length - 0.15]
        # Do not stretch a word across a pause
        spans = [min(e - s, 0.13 + 0.075 * len(plain(w))) for s, e, w in zip(start, ends, words)]

        with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
            sf.write(wav.name, x, rate)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav.name, "-c:a", "libmp3lame", "-b:a", "64k",
                            str(out / f"{key}.mp3")], check=True)
        lines[key] = {"text": text, "audio": f"{key}.mp3", "words": words,
                      "wtimes": [round(1000 * v) for v in start], "wdurations": [round(1000 * v) for v in spans]}
        print(f"{key}: {length:.1f} s, heard: {' '.join(h[0] for h in heard)}")

    index.write_text(json.dumps(lines, indent=1) + "\n")
