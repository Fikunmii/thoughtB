import json
from datetime import date
from pathlib import Path

import memory
from memory import (build_targets, clean_sentences, current_summaries, invalidate, months_in,
                    refresh_user, signature)

TEXT = "I chose to ship the small version first."


def sentence(**over):
    return {"text": "You chose to ship small.", "evidence": [{"entry_id": "e1", "quote": "ship the small version"}], **over}


class Result(list):
    def data(self):
        return list(self)


class Graph:
    """Answers memory.py's queries from dicts, keyed by user."""

    def __init__(self):
        self.entries, self.summaries, self.rejected, self.queries = {}, [], [], []

    def add(self, uid, eid, text=TEXT, day="2026-03-02", concepts=()):
        self.entries[eid] = {"uid": uid, "id": eid, "hash": str(hash(text)), "day": day,
                             "at": f"{day or '2026-01-01'}T00:00:00Z", "content": text, "concepts": list(concepts)}

    def session(self):
        return self

    __enter__ = session

    def __exit__(self, *a):
        pass

    def execute_write(self, fn, *a):
        return fn(self, *a)

    def run(self, query, **p):
        self.queries.append((query, p))
        uid = p.get("uid")
        mine = [m for m in self.summaries if m["uid"] == uid]
        if "MERGE (m:MemorySummary" in query:
            self.summaries = [m for m in self.summaries if (m["uid"], m["kind"], m["key"]) != (uid, p["kind"], p["key"])]
            self.summaries.append({"uid": uid, "id": p["id"], "kind": p["kind"], "key": p["key"],
                                   "sentences": p["sentences"], "source_ids": p["ids"], "signatures": p["signatures"],
                                   "fingerprint": p["fingerprint"], "stale": p["failed"],
                                   "updated_at": None, "attempted_at": None})
        elif "SET m.stale = true" in query:
            for m in mine:
                if set(m["source_ids"]) & set(p["ids"]):
                    m.update(stale=True, sentences="[]")
        elif "RETURN m.id" in query:
            return Result(dict(m) for m in mine)
        elif "DELETE m" in query:
            self.summaries = [m for m in self.summaries if m["id"] != p["id"]]
        elif "r.status = 'rejected'" in query:
            return Result({"a": a, "b": b} for u, a, b in self.rejected if u == uid)
        elif "RETURN e.id AS id" in query:
            return Result(dict(e) for e in self.entries.values()
                          if e["uid"] == uid and ("ids" not in p or e["id"] in p["ids"]))
        return Result()


class Claude:
    def __init__(self, sentences):
        self.sentences, self.messages, self.seen = sentences, self, []

    def create(self, system, messages, **_):
        self.seen.append(messages[0]["content"])
        reply = self.sentences if system == memory.PROMPT else list(range(len(self.sentences)))
        return type("R", (), {"content": [type("B", (), {"text": json.dumps(reply)})()]})()


def built(uid="u1"):
    g = Graph()
    g.add(uid, "e1")
    refresh_user(g, Claude([sentence()]), uid, 5)
    return g


def test_quotes_are_verbatim_from_a_known_entry():
    entries = {"e1": TEXT}
    assert clean_sentences([sentence()], entries)
    for bad in ([{"entry_id": "e1", "quote": "ship the big version"}], [{"entry_id": "zz", "quote": "ship the small version"}],
                [{"entry_id": "e1", "quote": "ship"}], []):
        assert not clean_sentences([sentence(evidence=bad)], entries)


def test_clinical_claims_and_rejected_pairs_are_dropped():
    entries = {"e1": TEXT}
    assert not clean_sentences([sentence(text="You show signs of depression.")], entries)
    assert not clean_sentences([sentence(text="Speed undermines Craft for you.")], entries, [("Speed", "Craft")])


def test_undated_entries_never_join_a_month():
    rows = [{"id": str(i), "day": None, "at": "2026-01-01", "concepts": ["Craft"]} for i in range(3)]
    assert list(build_targets(rows)) == [("concept", "Craft")]


def test_edit_marks_stale_and_wipes_text():
    g = built()
    assert current_summaries(g, "u1")
    invalidate(g, "u1", ["e1"])
    assert g.summaries[0]["stale"] and g.summaries[0]["sentences"] == "[]"
    assert current_summaries(g, "u1") == []


def test_unhooked_change_or_delete_is_never_served_and_is_wiped():
    g = built()
    g.add("u1", "e1", "Something else entirely now.")
    assert current_summaries(g, "u1") == []
    refresh_user(g, Claude([sentence()]), "u1", 5)
    assert "ship small" not in g.summaries[0]["sentences"]
    g = built()
    del g.entries["e1"]
    assert current_summaries(g, "u1") == []
    refresh_user(g, Claude([]), "u1", 5)
    assert g.summaries == []


def test_users_are_isolated():
    g = built("u1")
    g.add("u2", "e2", "Private words of another person.")
    claude = Claude([sentence(evidence=[{"entry_id": "e1", "quote": "ship the small version"}])])
    refresh_user(g, claude, "u2", 5)
    assert all("ship the small" not in c for c in claude.seen)   # u1's text never sent
    assert current_summaries(g, "u2") == []                       # nor citable
    invalidate(g, "u2", ["e1"])
    assert current_summaries(g, "u1")
    assert all("$uid" in q for q, _ in g.queries)


def test_month_questions():
    today = date(2027, 1, 2)
    assert months_in("what did I think last month?", today) == ["2026-12"]
    assert months_in("how was in March", today) == ["2026-03"]
    assert months_in("may I ask something", today) == []


def test_words_for_later_are_never_read():
    assert "LaterMessage" not in Path(memory.__file__).read_text()
    assert signature({"id": "a", "hash": "h", "day": None}) == "a:h:"


def test_delete_wipes_summaries_in_the_same_transaction():
    from cleanup import remove_entries

    class Tx(Graph):
        def run(self, query, **p):
            self.queries.append((query, p))
            if "collect(DISTINCT e.id) AS ids" in query:
                return type("R", (), {"single": lambda s: {"ids": ["e1"], "labels": [], "people": []}})()
            return Result()

    tx = Tx()
    remove_entries(tx, "u1", ["e1"])
    assert any("SET m.stale = true" in q and p == {"uid": "u1", "ids": ["e1"]} for q, p in tx.queries)
