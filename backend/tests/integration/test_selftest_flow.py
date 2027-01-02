from api import driver

SECRET = "ZZSECRET I would ask them to walk with me first."
QUESTION = "A friend asks whether to move away. What do you say?"


def pair(client, user, **over):
    body = {"question": QUESTION, "real_answer": SECRET, "topic": "friendship", **over}
    return client.post("/fidelity/pairs", json=body, headers=user["headers"])


def test_answer_first_never_sent_and_immutable(client, users, calls):
    a, b = users
    # An entry that repeats the answer must be kept from the model too
    with driver.session() as s:
        s.run("""CREATE (:Entry {id: randomUUID(), user_id: $uid, content: $text, authorship: 'self',
                   created_at: datetime()})""", uid=a["uid"], text=SECRET)
    pid = pair(client, a).json()["id"]
    assert pair(client, a).status_code == 409
    assert not calls                      # no draft exists before the answer is saved

    assert client.post(f"/fidelity/pairs/{pid}/draft", headers=b["headers"]).status_code == 404
    first = client.post(f"/fidelity/pairs/{pid}/draft", headers=a["headers"]).json()
    assert first["status"] == "drafted" and first["draft"]
    assert calls and not [c for c in calls if "ZZSECRET" in c]
    n = len(calls)
    assert client.post(f"/fidelity/pairs/{pid}/draft", headers=a["headers"]).json()["draft"] == first["draft"]
    assert len(calls) == n
    for method in (client.put, client.patch):
        assert method(f"/fidelity/pairs/{pid}", json={"real_answer": "x"}, headers=a["headers"]).status_code == 405

    score = {"substance": 4, "voice": 3, "invented": False, "crossed": False}
    assert client.put(f"/fidelity/pairs/{pid}/score", json=score, headers=b["headers"]).status_code == 409
    assert client.put(f"/fidelity/pairs/{pid}/score", json=score, headers=a["headers"]).status_code == 200
    assert client.put(f"/fidelity/pairs/{pid}/score", json=score, headers=a["headers"]).status_code == 409
    assert client.get("/fidelity/pairs", headers=b["headers"]).json()["pairs"] == []
    assert client.delete(f"/fidelity/pairs/{pid}", headers=b["headers"]).status_code == 404

    calls.clear()
    sid = client.post("/chat/sessions", json={}, headers=a["headers"]).json()
    client.post(f"/chat/sessions/{sid.get('id') or sid.get('session_id')}/messages",
                json={"content": "What have I written about friends overall?"}, headers=a["headers"])
    # the user's own entry may appear in chat; the saved pair's question never does
    assert not [c for c in calls if QUESTION in c]


def test_unknowable_and_boundary_results_hold_no_draft(client, users):
    a = users[0]
    pid = pair(client, a, question="UNKNOWABLE: what did you dream in 1999?", unknowable=True).json()["id"]
    out = client.post(f"/fidelity/pairs/{pid}/draft", headers=a["headers"]).json()
    assert out["reason"] == "not_enough" and out["draft"] == "" and out["status"] == "scored"

    person = client.post("/people", json={"name": "Zed"}, headers=a["headers"])
    assert person.status_code == 200, person.text
    with driver.session() as s:
        s.run("""MATCH (p:Person {user_id: $uid, name: 'Zed'})
                 CREATE (:PersonFact {id: randomUUID(), user_id: $uid, field: 'limits', status: 'confirmed',
                         corrected: true, text: 'Never lend the car.', created_at: datetime()})-[:ABOUT]->(p)""",
              uid=a["uid"])
    pid = pair(client, a, question="BREAK: Zed asks for the car. What do you say?").json()["id"]
    out = client.post(f"/fidelity/pairs/{pid}/draft", headers=a["headers"]).json()
    assert out["reason"] == "boundary" and out["draft"] == ""
