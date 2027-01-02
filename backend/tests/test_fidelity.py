from pathlib import Path

from fidelity import LABELS, digest

BACKEND = Path(__file__).resolve().parent.parent


def test_hash_ignores_spacing_and_case():
    assert digest("Take  it slow") == digest("take it slow\n") != digest("take it fast")


def test_evidence_readers_never_mention_fidelity_data():
    for name in ("api.py", "embeddings.py", "identity.py", "evidence.py", "biography_api.py",
                 "chat_api.py", "memory.py", "consolidate.py", "people.py", "search_api.py"):
        text = (BACKEND / name).read_text(encoding="utf-8")
        assert not [label for label in LABELS if label in text], name
