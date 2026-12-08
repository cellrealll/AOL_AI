"""Minimal UBJSON decoder.

XGBoost pickles its booster as a UBJSON document ``{"Config": ..., "Model": ...}``.
When XGBoost refuses to restore that buffer through pickle (seen with the
comparison model exported from Colab: "input stream corrupted"), the document
itself is still valid. Decoding it lets us hand the ``Model`` section to
``Booster.load_model``, which accepts plain JSON.
"""
from __future__ import annotations

import struct
from typing import Any

_NUMERIC = {"i": "b", "U": "B", "I": "h", "l": "i", "L": "q", "d": "f", "D": "d"}


class _Reader:
    def __init__(self, data: bytes) -> None:
        self.data = data
        self.pos = 0

    def _take(self, n: int) -> bytes:
        if self.pos + n > len(self.data):
            raise ValueError("Unexpected end of UBJSON data")
        chunk = self.data[self.pos:self.pos + n]
        self.pos += n
        return chunk

    def _marker(self) -> str:
        return chr(self._take(1)[0])

    def _peek(self) -> str:
        return chr(self.data[self.pos])

    def _number(self, marker: str) -> int | float:
        fmt = ">" + _NUMERIC[marker]
        return struct.unpack(fmt, self._take(struct.calcsize(fmt)))[0]

    def _length(self) -> int:
        return int(self._number(self._marker()))

    def value(self, marker: str | None = None) -> Any:
        marker = marker or self._marker()
        if marker in _NUMERIC:
            return self._number(marker)
        if marker == "S":
            return self._take(self._length()).decode("utf-8")
        if marker == "C":
            return self._take(1).decode("utf-8")
        if marker == "T":
            return True
        if marker == "F":
            return False
        if marker == "Z":
            return None
        if marker == "{":
            return self._object()
        if marker == "[":
            return self._array()
        raise ValueError(f"Unsupported UBJSON marker {marker!r} at byte {self.pos - 1}")

    def _object(self) -> dict:
        result: dict[str, Any] = {}
        while self._peek() != "}":
            key = self._take(self._length()).decode("utf-8")
            result[key] = self.value()
        self.pos += 1
        return result

    def _array(self) -> list:
        item_type = count = None
        if self._peek() == "$":
            self.pos += 1
            item_type = self._marker()
        if self._peek() == "#":
            self.pos += 1
            count = self._length()
        if count is None:
            items = []
            while self._peek() != "]":
                items.append(self.value())
            self.pos += 1
            return items
        if item_type in _NUMERIC:
            fmt = _NUMERIC[item_type]
            size = struct.calcsize(fmt)
            return list(struct.unpack(f">{count}{fmt}", self._take(size * count)))
        return [self.value(item_type) for _ in range(count)]


def decode(data: bytes) -> Any:
    reader = _Reader(bytes(data))
    result = reader.value()
    if reader.pos != len(reader.data):
        raise ValueError("Trailing bytes after UBJSON document")
    return result
