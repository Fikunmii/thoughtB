import json

from identity import build_history, clean_candidates, propose

ENTRIES = [{"id": "e1", "text": "Family comes first, even before work.", "date": "2026-01-01"}]


def candidate(**over):
    return {"type": "value", "text": "You put family before work.",
            "evidence": [{"entry_id": "e1", "quote": "Family comes first"}], **over}


def test_quote_must_be_verbatim_and_from_a_known_entry():
    entries = {"e1": ENTRIES[0]["text"]}
    assert clean_candidates([candidate()], entries, [])
    assert not clean_candidates([candidate(evidence=[{"entry_id": "e1", "quote": "Family is everything"}])], entries, [])
    assert not clean_candidates([candidate(evidence=[{"entry_id": "zz", "quote": "Family comes first"}])], entries, [])


def test_seen_statements_are_not_proposed_again():
    assert not clean_candidates([candidate()], {"e1": ENTRIES[0]["text"]}, ["you put FAMILY before work."])


class FakeClaude:
    def __init__(self, *replies):
        self.replies = list(replies)
        self.messages = self

    def create(self, **_):
        text = json.dumps(self.replies.pop(0))
        return type("R", (), {"content": [type("B", (), {"text": text})()]})()


def test_screening_pass_can_drop_a_reworded_rejection():
    assert propose(FakeClaude([candidate()], []), ENTRIES, ["Work never beats family."]) == []
    assert len(propose(FakeClaude([candidate()], [0]), ENTRIES, [])) == 1


def test_history_keeps_what_was_true_on_each_day():
    def change(kind, text, at):
        return {"kind": kind, "text": text, "at": at}

    days = build_history([
        {"id": "a", "status": "retired", "text": "B", "changes": [
            change("confirmed", "A", "2026-01-01T10:00:00Z"),
            change("reworded", "B", "2026-02-01T10:00:00Z"),
            change("retired", "B", "2026-03-01T10:00:00Z")]},
        {"id": "b", "status": "confirmed", "text": "C", "reviewed_at": "2026-02-01T11:00:00Z", "changes": []},
        {"id": "c", "status": "unreviewed", "text": "D", "reviewed_at": None, "changes": []},
    ])
    assert [d["date"] for d in days] == ["2026-03-01", "2026-02-01", "2026-01-01"]
    assert days[0]["held"] == ["C"]
    assert days[1]["held"] == ["B", "C"] and days[1]["changes"][0]["before"] == "A"
    assert days[2]["held"] == ["A"]
