from testers import EXPIRY_SECONDS, LIMIT, allow, assign, public_item, state


def test_randomisation_covers_both_sides_and_keeps_every_pair():
    ids = [str(i) for i in range(200)]
    items = assign(ids)
    assert sorted(i["pair_id"] for i in items) == sorted(ids)
    assert 50 < sum(i["real"] == "A" for i in items) < 150
    assert assign(["x"], rand=lambda n: 0) == [{"pair_id": "x", "real": "A"}]


def test_tester_sees_untouched_answers_and_nothing_else():
    pair = {"question": "Q", "real_answer": "  mine  ", "draft": "Draft.", "person_id": "p", "topic": "t"}
    assert public_item(0, {"real": "B", "pair_id": "1"}, pair) == {"n": 0, "question": "Q", "a": "Draft.", "b": "  mine  "}


def test_invite_states_and_rate_limit():
    invite = {"expires_at": 1000 + EXPIRY_SECONDS, "revoked": False}
    assert state(invite, 1000) == "open"
    assert state(invite, invite["expires_at"]) == "expired"
    assert state({**invite, "revoked": True}, 1000) == "revoked"
    assert all(allow("k", 5) for _ in range(LIMIT)) and not allow("k", 5) and allow("k", 5000)
