"""A small client for the AnkiConnect add-on, version 1 of its API."""

import json
import time
import urllib.error
import urllib.request
from typing import Any

# Skips any system proxy. Anki is always on this computer.
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class AnkiError(Exception):
    """`kind` is what the interface acts on. The message is for people."""

    def __init__(self, kind: str, message: str):
        super().__init__(message)
        self.kind = kind


class AnkiConnect:
    def __init__(self, url: str = "http://127.0.0.1:8765", key: str | None = None, timeout: float = 5):
        self._url = f"{url}/api/v1"
        self._key = key
        self._timeout = timeout

    def call(self, method: str, **params: Any) -> Any:
        headers = {"Content-Type": "application/json"}
        if self._key:
            headers["Authorization"] = f"Bearer {self._key}"
        body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
        request = urllib.request.Request(self._url, json.dumps(body).encode(), headers)
        try:
            with _opener.open(request, timeout=self._timeout) as response:
                reply = json.load(response)
        except urllib.error.HTTPError as error:
            if error.code in (401, 403):
                raise AnkiError("refused", "AnkiConnect needs its API key.") from error
            raise AnkiError("outdated", "Update the AnkiConnect add-on.") from error
        except ValueError as error:
            raise AnkiError("outdated", "Update the AnkiConnect add-on.") from error
        except OSError as error:
            raise AnkiError("offline", "Anki isn't answering.") from error
        if not isinstance(reply, dict) or "jsonrpc" not in reply:
            # Add-on versions without this API answer in their older format.
            raise AnkiError("outdated", "Update the AnkiConnect add-on.")
        if "error" in reply:
            self._fail(reply["error"])
        return reply["result"]

    def run(self, method: str, **params: Any) -> Any:
        """Calls a method that finishes in the background, and waits for it."""
        operation = self.call(method, **params)
        deadline = time.monotonic() + self._timeout
        while True:
            state = self.call("operations.get", operationId=operation["operationId"])
            if state["state"] == "succeeded":
                return state["result"]
            if state["state"] in ("failed", "cancelled"):
                self._fail(state["error"])
            if time.monotonic() > deadline:
                raise AnkiError("offline", "Anki is taking too long. Check its window for a message.")
            time.sleep(0.02)

    @staticmethod
    def _fail(error: dict) -> None:
        kind = (error.get("data") or {}).get("type", "internalError")
        raise AnkiError(kind, error.get("message", "Anki reported an error."))
