"""Listens for spoken commands on this computer. No audio is saved or sent anywhere."""

import hashlib
import shutil
import tarfile
import tempfile
import threading
import urllib.request
from collections.abc import Callable
from pathlib import Path

from .voice_commands import RATINGS, find_command

try:
    import numpy as np
    import sherpa_onnx
except ImportError:
    np = sherpa_onnx = None

RATE = 16_000
RELEASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/"
SPEECH_MODEL = "sherpa-onnx-streaming-zipformer-en-kroko-2025-08-06"
DOWNLOADS = {
    f"{SPEECH_MODEL}.tar.bz2": "c8676e5ff9ac2a85296e53ee0fd4d5fb1db6770e7a7647166eeafe349ade6834",
    "silero_vad.onnx": "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6",
}
DOWNLOAD_BYTES = 57_911_454
SPEECH_FILES = ["encoder.onnx", "decoder.onnx", "joiner.onnx", "tokens.txt"]

LONGEST_COMMAND = 2.5
"""Seconds. Anything longer is conversation and is never turned into text."""
LONGEST_SENTENCE = 12
"""Seconds. The same limit when talking to the practice patient, where whole sentences count."""
PAUSE_IN_COMMAND = 0.35
PAUSE_IN_SENTENCE = 0.7
"""Seconds without speech that end an utterance. People pause for breath inside a question."""
QUIET_AROUND_RATING = 0.6
"""Seconds without speech before and after a rating, so a word inside a sentence can't rate."""
LEAD_IN = 0.3


class VoiceModel:
    """The recognizer's files, downloaded once, and the recognizer itself."""

    def __init__(self, folder: Path):
        self._folder = folder
        self._lock = threading.Lock()
        self._recognizer = None
        self._downloading = False
        self._received = 0
        self._error = ""

    def _ready(self) -> bool:
        return all((self._folder / name).is_file() for name in [*SPEECH_FILES, "silero_vad.onnx"])

    def status(self) -> dict:
        if sherpa_onnx is None:
            state = "unsupported"
        elif self._ready():
            state = "ready"
        elif self._downloading:
            state = "downloading"
        else:
            state = "failed" if self._error else "missing"
        return {
            "state": state,
            "progress": min(self._received / DOWNLOAD_BYTES, 1) if state == "downloading" else 0,
            "message": self._error if state == "failed" else "",
        }

    def download(self) -> None:
        with self._lock:
            if self._downloading or sherpa_onnx is None or self._ready():
                return
            self._downloading, self._received, self._error = True, 0, ""
        threading.Thread(target=self._download, daemon=True).start()

    def _download(self) -> None:
        try:
            self._folder.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=self._folder.parent) as temporary:
                work = Path(temporary)
                for name, checksum in DOWNLOADS.items():
                    self._fetch(name, checksum, work / name)
                complete = work / "complete"
                complete.mkdir()
                with tarfile.open(work / f"{SPEECH_MODEL}.tar.bz2") as archive:
                    for name in SPEECH_FILES:
                        source = archive.extractfile(f"{SPEECH_MODEL}/{name}")
                        with source, open(complete / name, "wb") as target:
                            shutil.copyfileobj(source, target)
                shutil.move(work / "silero_vad.onnx", complete)
                # Moved into place only when whole, so a stopped download never looks finished.
                if self._folder.exists():
                    shutil.rmtree(self._folder)
                complete.rename(self._folder)
        except Exception as error:  # noqa: BLE001 - shown on the settings screen
            self._error = f"The download didn't finish ({type(error).__name__})."
        finally:
            self._downloading = False

    def _fetch(self, name: str, checksum: str, target: Path) -> None:
        digest = hashlib.sha256()
        with urllib.request.urlopen(RELEASE + name, timeout=30) as response, open(target, "wb") as file:
            while chunk := response.read(1 << 16):
                file.write(chunk)
                digest.update(chunk)
                self._received += len(chunk)
        if digest.hexdigest() != checksum:
            raise ValueError("unexpected file")

    def listener(self, conversation: bool = False) -> "Listener":
        with self._lock:
            if self._recognizer is None:
                files = {name.split(".")[0]: str(self._folder / name) for name in SPEECH_FILES}
                self._recognizer = sherpa_onnx.OnlineRecognizer.from_transducer(**files, num_threads=1)
        config = sherpa_onnx.VadModelConfig()
        config.sample_rate = RATE
        config.silero_vad.model = str(self._folder / "silero_vad.onnx")
        config.silero_vad.threshold = 0.5
        config.silero_vad.min_silence_duration = PAUSE_IN_SENTENCE if conversation else PAUSE_IN_COMMAND
        config.silero_vad.min_speech_duration = 0.1
        detector = sherpa_onnx.VoiceActivityDetector(config, buffer_size_in_seconds=60)
        return Listener(detector, self._transcribe, conversation)

    def _transcribe(self, samples) -> str:
        stream = self._recognizer.create_stream()
        stream.accept_waveform(RATE, samples)
        # The recognizer works in blocks and drops the last sound without silence after it.
        stream.accept_waveform(RATE, np.zeros(RATE, dtype=np.float32))
        stream.input_finished()
        while self._recognizer.is_ready(stream):
            self._recognizer.decode_stream(stream)
        return self._recognizer.get_result(stream)


class Listener:
    """Follows one microphone. Audio goes in, and what was heard comes out.

    In a conversation, sentences come out as text and nothing can rate a card.
    """

    def __init__(self, detector, transcribe: Callable, conversation: bool = False):
        self._conversation = conversation
        self._longest = LONGEST_SENTENCE if conversation else LONGEST_COMMAND
        self._detector = detector
        self._transcribe = transcribe
        self._window = 512
        self._waiting = np.zeros(0, dtype=np.float32)
        self._recent = np.zeros(0, dtype=np.float32)
        self._total = 0
        self._last_speech_end = -RATE * 10
        self._pending: dict | None = None
        self._speech_began: int | None = None
        self._told_long = False

    def feed(self, pcm: bytes) -> list[dict]:
        """Takes 16-bit samples. Returns `{command, text, start, end}` for each utterance.

        What was not turned into text has `ignored`, either `long` or `noise`.
        """
        samples = np.frombuffer(pcm[: len(pcm) // 2 * 2], dtype="<i2").astype(np.float32) / 32768
        self._waiting = np.concatenate([self._waiting, samples])
        heard = []
        while len(self._waiting) >= self._window:
            window, self._waiting = self._waiting[: self._window], self._waiting[self._window :]
            heard += self._step(window)
        return heard

    def milliseconds_since(self, sample: int) -> int:
        return round((self._total + len(self._waiting) - sample) * 1000 / RATE)

    def _step(self, window) -> list[dict]:
        self._recent = np.concatenate([self._recent, window])[-int(RATE * (self._longest + 3.5)) :]
        self._total += len(window)
        self._detector.accept_waveform(window)
        heard = []
        while not self._detector.empty():
            segment = self._detector.front
            start, end = segment.start, segment.start + len(segment.samples)
            self._detector.pop()
            heard += self._utterance(start, end)
        heard += self._long_speech()
        if self._pending:
            if self._detector.is_speech_detected():
                heard.append({**self._pending, "command": None})
                self._pending = None
            elif self._total - self._pending["end"] >= QUIET_AROUND_RATING * RATE:
                heard.append(self._pending)
                self._pending = None
        return heard

    def _long_speech(self) -> list[dict]:
        """Reports talk that has gone on too long while it is still going on, once."""
        if not self._detector.is_speech_detected():
            self._speech_began, self._told_long = None, False
            return []
        if self._speech_began is None:
            self._speech_began = self._total
        if self._told_long or self._total - self._speech_began <= self._longest * RATE:
            return []
        self._told_long = True
        return [{"command": None, "text": "", "ignored": "long", "start": self._speech_began, "end": self._total}]

    def _utterance(self, start: int, end: int) -> list[dict]:
        before = start - self._last_speech_end
        if end - start > self._longest * RATE:
            self._last_speech_end = end
            return []
        first = self._total - len(self._recent)
        clip = self._recent[max(0, start - int(LEAD_IN * RATE) - first) : end + RATE // 10 - first]
        text = self._transcribe(clip).strip()
        if not text:
            return [{"command": None, "text": "", "ignored": "noise", "start": start, "end": end}]
        self._last_speech_end = end
        result = {"command": find_command(text), "text": text, "start": start, "end": end}
        if result["command"] not in RATINGS:
            return [result]
        if self._conversation:
            return [{**result, "command": None}]
        if before < QUIET_AROUND_RATING * RATE:
            return [{**result, "command": None}]
        self._pending = result
        return []
