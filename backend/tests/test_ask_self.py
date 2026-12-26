import json
import os
import secrets

# auth.py needs these at import time
for name, value in (("NEO4J_URI", "bolt://localhost:1"), ("NEO4J_USER", "test"), ("NEO4J_PASSWORD", "test"),
                    ("JWT_SECRET_KEY", secrets.token_hex(32))):
    os.environ.setdefault(name, value)

from ask_self import parse  # noqa: E402
from readable import readable  # noqa: E402


def test_answer_must_rest_on_real_material():
    reply = lambda **over: json.dumps({"enough": True, "answer": "I would wait.", "statements": ["s1"], **over})
    assert parse(reply(), {"s1": "You wait."}, {})["statements"] == ["You wait."]
    assert parse(reply(statements=["made-up"]), {"s1": "x"}, {})["answer"] is None
    assert parse(reply(enough=False), {"s1": "x"}, {})["answer"] is None


def test_scrambled_pdf_text_is_spotted():
    assert not readable("/G37/G4B/G48/G03/G3C/G52/G58 /G10 /G14/G16")
    assert not readable("(cid:12)(cid:44)(cid:3)")
    assert readable("I went to the marriage registry today. Flat number /G12 is mine.")
