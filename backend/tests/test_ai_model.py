from pathlib import Path


def test_model_ids_live_in_one_place():
    """A model id written into another file is how a retired one went unnoticed."""
    backend = Path(__file__).resolve().parent.parent
    found = [p.name for p in backend.glob("*.py")
             if p.name != "ai_model.py" and "\"claude-" in p.read_text(encoding="utf-8")]
    assert found == []
