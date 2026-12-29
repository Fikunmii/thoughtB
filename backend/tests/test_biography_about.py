import biography_about


def test_private_lines_and_unchosen_people_stay_out(monkeypatch):
    person = {"id": "a", "name": "Ada", "role": "Friend", "status": "current"}
    monkeypatch.setattr(biography_about, "list_statements", lambda *_: [
        {"text": "You research first.", "status": "confirmed"}, {"text": "Guess.", "status": "unreviewed"}])
    monkeypatch.setattr(biography_about, "all_people", lambda *_: [person, {**person, "id": "b", "name": "Bo"}])
    monkeypatch.setattr(biography_about, "all_boundaries", lambda *_: [])
    monkeypatch.setattr(biography_about, "list_facts", lambda *_: [
        {"field": f, "text": f"{f} line", "status": "confirmed", "happened_on": ""}
        for f in ("story", "unsaid", "mixed", "limits", "trust", "friction", "cares")])
    about = biography_about.gather(None, "u", ["a"])
    assert about["statements"] == ["You research first."]
    assert [p["name"] for p in about["people"]] == ["Ada"]
    assert about["people"][0]["lines"] == ["story: story line"]
