import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from reflex_backend.main import create_app
from reflex_backend.voice import Listener, VoiceModel
from reflex_backend.voice_commands import find_command

np = pytest.importorskip("numpy")
RATE = 16_000


@pytest.mark.parametrize(
    ("heard", "command"),
    [
        ("Good.", "good"),
        ("Show answer", "show"),
        ("show answers", "show"),
        ("joe answer", "show"),
        ("show ans", "show"),
        ("in session", "end"),
        ("start review", "start"),
        ("go home", "home"),
        ("again", "again"),
        ("scroll down", "scroll"),
    ],
)
def test_a_whole_utterance_is_a_command(heard, command):
    assert find_command(heard) == command


@pytest.mark.parametrize(
    "heard",
    ["that sounds good", "good morning", "not again", "it's hard", "take it easy", "going home now", "heart", "", "yes", "the session", "the answer is no", "but again"],
)
def test_ordinary_talk_is_not_a_command(heard):
    assert find_command(heard) is None


class FakeDetector:
    """Treats anything louder than silence as speech, and closes it after 0.35 seconds."""

    def __init__(self):
        self.position, self.started, self.quiet, self.found = 0, None, 0, []

    def accept_waveform(self, window):
        if np.abs(window).max() > 0.01:
            self.started = self.position if self.started is None else self.started
            self.quiet = 0
        elif self.started is not None:
            self.quiet += len(window)
            if self.quiet >= 0.35 * RATE:
                end = self.position + len(window) - self.quiet
                self.found.append(type("Segment", (), {"start": self.started, "samples": range(end - self.started)}))
                self.started = None
        self.position += len(window)

    def is_speech_detected(self):
        return self.started is not None

    def empty(self):
        return not self.found

    @property
    def front(self):
        return self.found[0]

    def pop(self):
        self.found.pop(0)


def hear(*parts, conversation=False):
    """Plays (seconds, words) pairs. No words means silence."""
    words = [text for _, text in parts if text]
    listener = Listener(FakeDetector(), lambda _: words.pop(0), conversation)
    heard = []
    for seconds, text in parts:
        level = 8000 if text else 0
        heard += listener.feed(np.full(int(seconds * RATE), level, dtype="<i2").tobytes())
    return [h["command"] for h in heard]


def test_a_rating_needs_quiet_on_both_sides():
    assert hear((1, ""), (0.4, "good"), (1, "")) == ["good"]
    assert hear((1, ""), (0.4, "easy"), (0.45, ""), (1, "i'll do it later"), (1, "")) == [None, None]
    assert hear((1, ""), (1, "that was"), (0.45, ""), (0.4, "good"), (1, "")) == [None, None]


def test_other_commands_do_not_wait():
    assert hear((1, ""), (0.8, "show answer"), (0.4, "")) == ["show"]


def test_long_speech_is_reported_once_and_never_transcribed():
    listener = Listener(FakeDetector(), lambda _: pytest.fail("transcribed a conversation"))
    heard = listener.feed(np.full(6 * RATE, 8000, dtype="<i2").tobytes())
    heard += listener.feed(np.zeros(RATE, dtype="<i2").tobytes())
    assert [(h["text"], h["ignored"]) for h in heard] == [("", "long")]


def test_a_conversation_hears_long_sentences_and_never_rates():
    assert hear((1, ""), (6, "where does it hurt"), (1, ""), conversation=True) == [None]
    assert hear((1, ""), (0.4, "good"), (1, ""), conversation=True) == [None]


def test_a_sound_without_words_is_reported_as_noise():
    listener = Listener(FakeDetector(), lambda _: "")
    listener.feed(np.full(RATE // 2, 8000, dtype="<i2").tobytes())
    assert [h["ignored"] for h in listener.feed(np.zeros(RATE, dtype="<i2").tobytes())] == ["noise"]


class ReadyModel(VoiceModel):
    def status(self):
        return {"state": "ready", "progress": 0, "message": ""}

    def listener(self, conversation=False):
        return Listener(FakeDetector(), lambda _: "show answer")


def client(tmp_path, model=VoiceModel):
    app = create_app(db_path=tmp_path / "t.db", web_dir=tmp_path / "none", voice=model(tmp_path / "voice"))
    return TestClient(app, base_url="http://127.0.0.1")


@pytest.mark.parametrize("headers", [{"origin": "https://example.com"}, {}])
def test_other_websites_cannot_listen(tmp_path, headers):
    with pytest.raises(WebSocketDisconnect):
        with client(tmp_path, ReadyModel).websocket_connect("ws://127.0.0.1/api/voice/listen", headers=headers):
            pass


def test_the_mirror_hears_commands(tmp_path):
    page = {"origin": "http://127.0.0.1:5173"}
    with client(tmp_path, ReadyModel).websocket_connect("ws://127.0.0.1/api/voice/listen", headers=page) as socket:
        assert socket.receive_json() == {"ready": True}
        socket.send_bytes(np.full(RATE, 8000, dtype="<i2").tobytes())
        socket.send_bytes(np.zeros(RATE, dtype="<i2").tobytes())
        heard = socket.receive_json()
        assert heard["command"] == "show"
        assert 1900 <= heard["ago"] <= 2100


def test_voice_is_off_until_switched_on(tmp_path):
    browser = client(tmp_path)
    assert browser.get("/api/settings").json()["voice"] is False
    assert browser.get("/api/voice").json()["state"] == "missing"
