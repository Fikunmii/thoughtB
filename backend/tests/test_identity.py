import json

from identity import clean_candidates, propose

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
