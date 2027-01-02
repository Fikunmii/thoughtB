QUESTION = "A friend wants advice about a new job. What would you say?"


def test_rating_is_private_exported_and_never_evidence(client, users, calls):
    a, b = users
    run = client.post("/identity/ask", json={"question": QUESTION}, headers=a["headers"]).json()
    rating = {"run_id": run["run_id"], "question": QUESTION, "draft": run["answer"], "verdict": "close",
              "tags": ["wording"], "rewrite": "ZZREWRITE I would sleep on it."}

    assert client.post("/fidelity/ratings", json=rating, headers=b["headers"]).status_code == 404
    assert client.post("/fidelity/ratings", json={**rating, "draft": "forged"},
                       headers=a["headers"]).status_code == 409
    rid = client.post("/fidelity/ratings", json=rating, headers=a["headers"]).json()["id"]
    assert client.get("/fidelity/ratings", headers=b["headers"]).json()["ratings"] == []
    assert client.delete(f"/fidelity/ratings/{rid}", headers=b["headers"]).status_code == 404

    calls.clear()
    client.post("/identity/ask", json={"question": QUESTION}, headers=a["headers"])
    client.post("/entries", json={"content": "Today I planted tomatoes in the yard."}, headers=a["headers"])
    sid = client.post("/chat/sessions", json={}, headers=a["headers"]).json()
    sid = sid.get("id") or sid.get("session_id")
    chat = client.post(f"/chat/sessions/{sid}/messages", headers=a["headers"],
                       json={"content": "What have I written about work overall?"})
    assert chat.status_code == 200
    assert client.get("/biography/generate", headers=a["headers"]).status_code == 200
    assert calls and not [c for c in calls if "ZZREWRITE" in c]
    assert "ZZREWRITE" not in str(client.get("/entries", headers=a["headers"]).json())

    exported = client.get("/export?format=json", headers=a["headers"]).json()["content"]
    assert exported["fidelity"]["DraftRating"][0]["rewrite"].startswith("ZZREWRITE")
    assert client.delete("/fidelity/data", headers=a["headers"]).status_code == 200
    after = client.get("/export?format=json", headers=a["headers"]).json()["content"]["fidelity"]
    assert not any(after.values())
