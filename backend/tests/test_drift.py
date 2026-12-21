from drift import direction_for, validate

PASSAGES = {"Freedom": [{"date": "2026-01-01", "text": "Freedom is having no ties."}]}


def test_direction_thresholds():
    assert [direction_for(s) for s in (0.75, 0.45, 0.44)] == ["stable", "shifting", "transforming"]


def test_unverifiable_quotes_and_unknown_concepts_are_dropped():
    out = validate([
        {"label": "Freedom", "stability": 0.5, "inflections": [
            {"date": "2026-01-01", "quote": "no ties"},
            {"date": "2026-01-01", "quote": "invented words"},
        ]},
        {"label": "Other", "stability": 0.5},
        {"label": "Freedom", "stability": 7},
    ], PASSAGES)
    assert len(out) == 1
    assert [i["quote"] for i in out[0]["inflections"]] == ["no ties"]
