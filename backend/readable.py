"""Spot text a PDF failed to decode (glyph codes such as /G37/G4B or (cid:12))."""
import re

_GLYPH = re.compile(r"/G[0-9A-Fa-f]{2}|\(cid:\d+\)")


def readable(text: str) -> bool:
    text = text or ""
    codes = sum(len(m) for m in _GLYPH.findall(text))
    return codes <= 0.3 * len("".join(text.split()))
