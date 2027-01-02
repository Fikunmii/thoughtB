from style import build_items, clean_traits, compute_stats, merge_corrections, usable

TEXTS = ["I no go lie, this one hard. I no go lie, e pain!"] * 3


def test_counted_features():
    stats = dict(compute_stats(TEXTS))
    assert stats["sentence_words"] == "Sentences average 6 words."
    assert "exclamation marks" in stats["punctuation"] and "“i no”" in stats["openers"]
    assert "“i no go”" in stats["phrases"]
    assert "punctuation" not in dict(compute_stats(TEXTS, punctuation=False))
    assert compute_stats([]) == []


def test_trait_quotes_must_be_verbatim():
    entries = {"e1": TEXTS[0]}
    good = {"kind": "pidgin", "text": "You use Pidgin.", "evidence": [{"entry_id": "e1", "quote": "I no go lie"}]}
    assert clean_traits([good], entries)[0]["status"] == "unreviewed"
    for bad in ({**good, "kind": "politics"}, {**good, "text": "You sound depressed."},
                {**good, "evidence": [{"entry_id": "e1", "quote": "I will not lie"}]},
                {**good, "evidence": [{"entry_id": "e2", "quote": "I no go lie"}]}):
        assert clean_traits([bad], entries) == []


def test_register_needs_five_entries_to_that_person_and_stays_with_them():
    people = [{"id": "p1", "name": "Ada", "aliases": []}]
    rows = [{"content": TEXTS[0], "input_mode": "typed", "addressed_to": ["ada"]}] * 4
    assert not [i for i in build_items(rows, people) if i["key"].startswith("person:")]
    items = build_items(rows + rows[:1], people)
    assert usable(items, "p1") != usable(items, None)
    assert not [t for t in usable(items, None) if t.startswith("To Ada")]


def test_corrections_survive_and_unconfirmed_traits_are_unused():
    items = [{"key": "trait:humour", "text": "You joke.", "evidence": [], "status": "unreviewed"},
             {"key": "typed:openers", "text": "x", "evidence": [], "status": "computed"}]
    assert usable(items) == ["x"]
    fixed = merge_corrections(items, {"trait:humour": {"action": "correct", "text": "Dry jokes."},
                                      "typed:openers": {"action": "delete", "text": ""}})
    assert usable(fixed) == ["Dry jokes."]
    assert usable(merge_corrections([], {"trait:humour": {"action": "correct", "text": "Dry jokes."}})) == ["Dry jokes."]
