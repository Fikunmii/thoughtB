import pytest
from fastapi import HTTPException

import consolidate
from consolidate import (apply_aliases, combine, decide, find_candidates, group_pairs, pair_key,
                         plan_merge, propose_merges, resolve, scrub)


class Result(list):
    def data(self):
        return list(self)


class Graph:
    def __init__(self, labels):
        self.labels, self.merges, self.writes = labels, [], []

    def session(self):
        return self

    __enter__ = session

    def __exit__(self, *a):
        pass

    def execute_write(self, fn, *a):
        self.writes.append(a)

    def run(self, query, **p):
        assert "$uid" in query
        uid = p["uid"]
        if "MERGE (m:ConceptMerge" in query:
            self.merges.append({"uid": uid, "id": p["id"], "a": p["a"], "b": p["b"], "reason": p["reason"],
                                "status": "proposed", "kept": None, "dropped": None})
        elif "m.status = 'rejected'" in query:
            for m in self.merges:
                if m["uid"] == uid and m["id"] == p["id"]:
                    m["status"] = "rejected"
        elif "ConceptMerge" in query:
            return Result(dict(m) for m in self.merges if m["uid"] == uid)
        elif "RETURN c.label AS label" in query:
            return Result({"label": x} for x in self.labels.get(uid, []))
        return Result()


def graph(monkeypatch, **labels):
    monkeypatch.setattr(consolidate.embeddings, "available", lambda: False)
    return Graph(labels)


def test_rejection_is_permanent(monkeypatch):
    g = graph(monkeypatch, u1=["Habit", "Habits"])
    assert propose_merges(g, "u1") == 1
    assert decide(g, "u1", g.merges[0]["id"], "reject") == "rejected"
    assert propose_merges(g, "u1") == 0
    with pytest.raises(HTTPException):
        decide(g, "u1", g.merges[0]["id"], "confirm", "Habit")
    assert not g.writes


def test_rejection_follows_later_merges(monkeypatch):
    g = graph(monkeypatch, u1=["Habit", "Rituals"])
    g.merges = [{"uid": "u1", "id": "1", "a": "Habits", "b": "Rituals", "status": "rejected", "kept": None, "dropped": None},
                {"uid": "u1", "id": "2", "a": "Habit", "b": "Habits", "status": "confirmed", "kept": "Habit", "dropped": "Habits"}]
    monkeypatch.setattr(consolidate, "find_candidates", lambda labels, blocked, v: [] if pair_key("Habit", "Rituals") in blocked else ["x"])
    assert propose_merges(g, "u1") == 0


def test_another_user_cannot_see_or_decide(monkeypatch):
    g = graph(monkeypatch, u1=["Habit", "Habits"])
    propose_merges(g, "u1")
    with pytest.raises(HTTPException) as err:
        decide(g, "u2", g.merges[0]["id"], "reject")
    assert err.value.status_code == 404 and propose_merges(g, "u2") == 0


def test_nothing_merges_without_a_chosen_name(monkeypatch):
    g = graph(monkeypatch, u1=["Habit", "Habits"])
    propose_merges(g, "u1")
    assert not g.writes
    with pytest.raises(HTTPException):
        decide(g, "u1", g.merges[0]["id"], "confirm", "Other")
    decide(g, "u1", g.merges[0]["id"], "confirm", "Habit")
    assert g.writes[0][-2:] == ("Habit", "Habits")


def test_candidates():
    assert find_candidates(["Habit", "habits", "Faith"], set()) == [("Habit", "habits", "same name")]
    assert find_candidates(["Work", "Labour"], set(), {"Work": [1, 0], "Labour": [1, 0.1]})[0][2] == "similar meaning"


def test_groups_do_not_chain():
    pairs = [{"a": "1", "b": "2", "score": .95}, {"a": "2", "b": "3", "score": .95}, {"a": "3", "b": "4", "score": .95}]
    assert all("1" not in g or "4" not in g for g in group_pairs(pairs))


def edge(rid, type, other, **props):
    return {"rid": rid, "type": type, "other": other, "other_label": other, "outgoing": True, "self": False, "props": props}


def test_merge_keeps_evidence_and_rejections():
    out = combine({"status": "confirmed", "evidence_entry_ids": ["e1"], "evidence_quotes": ["a"]},
                  {"status": "rejected", "evidence_entry_ids": ["e2"], "evidence_quotes": ["b"]})
    assert out["status"] == "rejected"
    assert out["evidence_entry_ids"] == ["e1", "e2"] and out["evidence_quotes"] == ["a", "b"]
    plan = plan_merge([edge("1", "CONTRADICTS", "Keep", status="rejected"), edge("2", "REINFORCES", "X", status="confirmed"),
                       edge("3", "CONTRADICTS", "Y", status="unreviewed")],
                      [edge("4", "CONTRADICTS", "Y", status="rejected")], "Keep")
    assert plan[0]["type"] == "MERGED_LINK" and plan[0]["props"]["original_type"] == "CONTRADICTS"
    assert plan[1]["op"] == "create" and plan[1]["props"]["status"] == "confirmed"
    assert plan[2]["op"] == "update" and plan[2]["props"]["status"] == "rejected"
    with pytest.raises(ValueError):
        plan_merge([edge("5", "UNKNOWN", "X")], [], "Keep")
    assert scrub({"status": "x", "evidence_quotes": ["secret"], "context_snippet": "secret"}) == {"status": "x"}


def test_new_entries_use_the_kept_name(monkeypatch):
    g = graph(monkeypatch)
    g.merges = [{"uid": "u1", "status": "confirmed", "kept": "Habit", "dropped": "Habits", "a": "Habit", "b": "Habits"}]
    extraction = {"concepts": [{"label": "Habits"}, {"label": "Habit"}], "relationships": [{"from": "habits", "to": "Faith"}]}
    apply_aliases(g, "u1", extraction)
    assert [c["label"] for c in extraction["concepts"]] == ["Habit"]
    assert extraction["relationships"][0]["from"] == "Habit"
    assert resolve("a", {"a": "b", "b": "a"}) in ("a", "b")
