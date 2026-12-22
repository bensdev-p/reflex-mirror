"""Decides whether something that was heard is a command.

Only a whole utterance can be a command. "Good" counts, "that sounds good" does not.
"""

import re
from difflib import SequenceMatcher
from typing import Literal

Command = Literal[
    "show", "again", "hard", "good", "easy", "undo", "pause", "resume", "start", "end", "home", "scroll"
]

RATINGS = {"again", "hard", "good", "easy"}

# Single words must match exactly. The extra spellings are what the recognizer writes for that
# word, so nothing here may be a common reply such as "but" or "or".
WORDS: dict[str, Command] = {
    "again": "again",
    "gain": "again",
    "a gain": "again",
    "hard": "hard",
    "good": "good",
    "goody": "good",
    "easy": "easy",
    "easier": "easy",
    "easily": "easy",
    "undo": "undo",
    "and do": "undo",
    "undue": "undo",
    "pause": "pause",
    "paused": "pause",
    "pause it": "pause",
    "paws": "pause",
    "resume": "resume",
    "resumed": "resume",
    "presume": "resume",
    "reveal": "show",
    "scroll": "scroll",
}

# Longer phrases sound like nothing else, so a near miss still counts. None of them rates a card.
PHRASES: dict[str, Command] = {
    "show answer": "show",
    "show the answer": "show",
    "show me the answer": "show",
    "start reviewing": "start",
    "start review": "start",
    "end session": "end",
    "end the session": "end",
    "go home": "home",
    "scroll down": "scroll",
}
CLOSE_ENOUGH = 0.85

# "Show" is easily misheard. Turning a card over by accident does no harm, so this is generous.
SHOW = re.compile(r"(\w+ )?answer(s|ed)?|show an\w*")


def find_command(heard: str) -> Command | None:
    text = " ".join(re.sub(r"[^a-z' ]", " ", heard.lower()).split())
    if text in WORDS:
        return WORDS[text]
    if SHOW.fullmatch(text):
        return "show"
    score, phrase = max((SequenceMatcher(None, text, p).ratio(), p) for p in PHRASES)
    return PHRASES[phrase] if score >= CLOSE_ENOUGH else None
