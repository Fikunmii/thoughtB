from api import driver


def seed(uid, n=20):
    with driver.session() as s:
        s.run("""MATCH (u:User {id: $uid}) UNWIND range(1, $n) AS i
                 CREATE (u)<-[:BELONGS_TO]-(:Entry {id: $uid + '-' + toString(i), user_id: $uid, authorship: 'self',
                   input_mode: 'typed', created_at: datetime(),
                   content: 'I will be honest with you, this was day ' + toString(i) + ' of the garden.', word_count: 12})""",
              uid=uid, n=n)


def test_profile_lifecycle(client, users, calls):
    a, b = users
    seed(a["uid"], 19)
    build = lambda u: client.post("/fidelity/style/build", headers=u["headers"]).json()
    assert build(a)["built"] is False
    with driver.session() as s:
        s.run("MATCH (e:Entry {user_id: $uid}) DETACH DELETE e", uid=a["uid"])
    seed(a["uid"])
    profile = build(a)
    trait = next(i for i in profile["items"] if i["key"] == "trait:directness")
    assert trait["status"] == "unreviewed" and trait["evidence"]
    assert client.get("/fidelity/style", headers=b["headers"]).json()["items"] == []
    change = {"key": "trait:directness", "action": "correct", "text": "ZZSTYLE plain and blunt."}
    assert client.put("/fidelity/style/items", json=change, headers=b["headers"]).status_code == 404
    assert client.put("/fidelity/style/items", json=change, headers=a["headers"]).status_code == 200
    assert "ZZSTYLE" in str(build(a)["items"])          # survives a rebuild

    calls.clear()
    client.post("/identity/ask", json={"question": "How was the week?"}, headers=a["headers"])
    assert any("ZZSTYLE" in c for c in calls)

    res = client.put(f"/entries/{a['uid']}-1", json={"content": "Something new."}, headers=a["headers"])
    assert res.status_code == 200, res.text
    stale = client.get("/fidelity/style", headers=a["headers"]).json()
    assert stale["stale"] and not [i for i in stale["items"] if i["evidence"]]
    calls.clear()
    client.post("/identity/ask", json={"question": "And this week?"}, headers=a["headers"])
    assert not [c for c in calls if "ZZSTYLE" in c]
