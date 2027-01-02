from api import driver

import testers


def scored_pair(client, user, n=0):
    pid = client.post("/fidelity/pairs", headers=user["headers"],
                      json={"question": f"Question {n}?", "real_answer": f"ZZREAL answer {n}, honestly."}).json()["id"]
    client.post(f"/fidelity/pairs/{pid}/draft", headers=user["headers"])
    client.put(f"/fidelity/pairs/{pid}/score", headers=user["headers"], json={"substance": 4, "voice": 4})
    return pid


def invite(client, user, ids):
    return client.post("/fidelity/invites", json={"pair_ids": ids}, headers=user["headers"])


def test_invite_lifecycle(client, users, calls):
    testers._hits.clear()
    a, b = users
    pid = scored_pair(client, a)
    assert invite(client, a, [pid]).status_code == 409                       # not approved yet
    assert client.put(f"/fidelity/pairs/{pid}/share", json={"approved": True}, headers=b["headers"]).status_code == 409
    client.put(f"/fidelity/pairs/{pid}/share", json={"approved": True}, headers=a["headers"])
    assert invite(client, b, [pid]).status_code == 409
    made = invite(client, a, [pid]).json()
    token = made["token"]
    with driver.session() as s:
        stored = s.run("MATCH (i:TesterInvite {id: $id}) RETURN properties(i) AS p", id=made["id"]).single()["p"]
    assert token not in str(stored)

    seen = client.post("/fidelity/tester/view", json={"token": token})
    assert seen.headers["x-robots-tag"].startswith("noindex")
    assert set(seen.json()["items"][0]) == {"n", "question", "a", "b"}
    assert seen.json() == client.post("/fidelity/tester/view", json={"token": token}).json()   # stable order
    sent = {"token": token, "first_name": "Tee", "picks": [{"n": 0, "pick": "A", "neither": True}]}
    assert client.post("/fidelity/tester/submit", json=sent).json() == {"received": 1}
    assert client.post("/fidelity/tester/submit", json=sent).status_code == 409              # reused
    assert client.post("/fidelity/tester/view", json={"token": token}).status_code == 410
    assert client.post("/fidelity/tester/view", json={"token": "x" * 43}).status_code == 404

    report = client.get("/fidelity/score", headers=a["headers"]).json()
    assert report["verdict"] == "not_enough_data" and report["overall"]["testers"] == 1
    assert client.get("/fidelity/score", headers=b["headers"]).json()["overall"]["pairs"] == 0

    other = invite(client, a, [pid]).json()
    assert client.delete(f"/fidelity/invites/{other['id']}", headers=b["headers"]).status_code == 404
    client.delete(f"/fidelity/invites/{other['id']}", headers=a["headers"])
    assert client.post("/fidelity/tester/view", json={"token": other["token"]}).status_code == 410
    old = invite(client, a, [pid]).json()
    with driver.session() as s:
        s.run("MATCH (i:TesterInvite {id: $id}) SET i.expires_at = 0", id=old["id"])
    assert client.post("/fidelity/tester/view", json={"token": old["token"]}).status_code == 410

    calls.clear()
    client.post("/identity/ask", json={"question": "Anything new?"}, headers=a["headers"])
    client.post("/entries", json={"content": "I fixed the gate today."}, headers=a["headers"])
    assert client.get("/biography/generate", headers=a["headers"]).status_code == 200
    assert not [c for c in calls if "ZZREAL" in c]

    exported = client.get("/export?format=json", headers=a["headers"]).json()["content"]["fidelity"]
    assert exported["TesterPick"][0]["first_name"] == "Tee" and "token_hash" not in str(exported)
    client.delete("/fidelity/data", headers=a["headers"])
    with driver.session() as s:
        left = s.run("""MATCH (n {user_id: $uid}) WHERE any(l IN labels(n) WHERE l IN
                        ['AskRun','DraftRating','BlindPair','StyleProfile','StyleCorrection','TesterInvite','TesterPick'])
                        RETURN count(n) AS n""", uid=a["uid"]).single()["n"]
    assert left == 0
