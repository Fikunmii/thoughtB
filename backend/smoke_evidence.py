"""
Run the evidence-layer queries against a throwaway local Neo4j. No AI calls.

    docker run -d --name tb-test -p 7687:7687 -e NEO4J_AUTH=neo4j/testpassword neo4j:5
    python smoke_evidence.py
"""
import os
import secrets
import sys
import traceback


def _report(kind, value, tb):
    print("::error::" + "".join(traceback.format_exception(kind, value, tb))[-900:].replace("\n", "%0A"))
    sys.__excepthook__(kind, value, tb)


sys.excepthook = _report

# Set before any app import, so a .env holding live credentials is never used
os.environ.update(
    NEO4J_URI="bolt://localhost:7687", NEO4J_USER="neo4j", NEO4J_PASSWORD="testpassword",
    JWT_SECRET_KEY=secrets.token_hex(32), ANTHROPIC_API_KEY="test", GROQ_API_KEY="test", GEMINI_API_KEY="test",
)

from fastapi.testclient import TestClient

import api
import auth
import chat_api
import digest
import embeddings
import evidence

UID = "smoke-user"
TEXT = "I value freedom but I also want commitment."


def fake_extract(content: str) -> dict:
    return {
        "concepts": [{"label": "Freedom", "context_snippet": content},
                     {"label": "Commitment", "context_snippet": content}],
        "relationships": [{"from": "Freedom", "to": "Commitment", "type": "CONTRADICTS",
                           "quote": content, "confidence": 0.9}],
        "people_mentioned": ["Ada"], "sources_referenced": [],
    }


api.extract_with_claude = fake_extract

# Stand-in vectors: entries about marriage point one way, everything else another
embeddings.embed = lambda texts, task=None: [[1.0, 0.0] if ("marri" in t.lower() or "settl" in t.lower()) else [0.0, 1.0]
                                  for t in texts]
user = {"user_id": UID, "email": "smoke@example.com"}
api.app.dependency_overrides[auth.get_current_user] = lambda: user
api.app.dependency_overrides[auth.require_subscription] = lambda: user
api.require_subscription = lambda current_user: current_user

failures = []


def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok:
        failures.append(name)
        print(f"::error::{name}")   # shows on the GitHub run without opening the log


def call(client, method, path, **kwargs):
    res = client.request(method, path, **kwargs)
    check(f"{method} {path} -> {res.status_code}", res.status_code < 400)
    return res.json() if res.status_code < 400 else {}


def wipe():
    with api.driver.session() as s:
        s.run("MATCH (n) WHERE n.user_id = $u OR n.id = $u DETACH DELETE n", u=UID)


with TestClient(api.app) as client:
    wipe()
    with api.driver.session() as s:
        s.run("CREATE (:User {id: $u, email: 'smoke@example.com'})", u=UID)

    entry = call(client, "POST", "/entries", json={"content": TEXT, "date": "2021-03-12"})["id"]
    check("own entry draws a tension", call(client, "GET", "/graph/stats").get("contradictions") == 1)

    call(client, "PATCH", f"/entries/{entry}", json={"content": TEXT + " Still."})
    check("old wording kept", len(call(client, "GET", f"/entries/{entry}/versions")) == 1)

    for path in ("/entries", f"/entries/{entry}", "/graph", "/temporal-data", "/concepts",
                 "/dashboard", "/authorship/imports"):
        call(client, "GET", path)
    digest.get_digest_data(UID)
    chat_api.retrieve_context(UID, "freedom")
    check("digest and chat queries run", True)

    first = evidence.insert_entry(api.driver, UID, "An imported page about freedom.",
                                  "file_import_text", authorship="mixed", dedupe=True)
    again = evidence.insert_entry(api.driver, UID, "An imported page about freedom.",
                                  "file_import_text", authorship="mixed", dedupe=True)
    check("second import is skipped", first[1] and not again[1])
    evidence.retry_pending(api.driver)
    check("retry job runs", True)
    bulk = call(client, "POST", "/authorship/imports", json={"source": "file", "authorship": "self"})
    check("bulk marking updates one entry", bulk.get("updated") == 1)

    for i in range(3):
        evidence.insert_entry(api.driver, UID, f"Family comes first, note {i}.", "journal")

    class FakeClaude:
        def create(self, system, messages, **_):
            content = messages[0]["content"]
            if "CANDIDATES:" in content:
                reply = "[0]"
            else:
                import json
                first = json.loads(content.split("ENTRIES:\n")[1])[0]
                reply = json.dumps([{"type": "value", "text": "You put family first.",
                                     "evidence": [{"entry_id": first["id"], "quote": first["text"]}]}])
            return type("R", (), {"content": [type("B", (), {"text": reply})()]})()

    api.claude.messages = FakeClaude()
    check("one suggestion is added", call(client, "POST", "/identity/suggest").get("added") == 1)
    found = call(client, "GET", "/identity/statements").get("statements", [])
    check("it is unconfirmed and quoted", bool(found) and found[0]["status"] == "unreviewed" and bool(found[0]["evidence"]))
    if found:
        path = f"/identity/statements/{found[0]['id']}"
        call(client, "PUT", path, json={"text": "Family first, always."})
        ada = call(client, "POST", "/people", json={"name": "Ada"}).get("id")
        addy = call(client, "POST", "/people", json={"name": "Addy"}).get("id")
        evidence.insert_entry(api.driver, UID, "Ada was upset so I just listened.", "journal")

        class Suggester:
            def create(self, system, messages, **_):
                import json
                content = messages[0]["content"]
                if "CANDIDATES:" in content:
                    reply = "[0]"
                else:
                    first = json.loads(content.split("ENTRIES:\n")[1])[0]
                    reply = json.dumps([{"type": "support", "text": "You listen before advising.",
                                         "evidence": [{"entry_id": first["id"], "quote": "I just listened"}]}])
                return type("R", (), {"content": [type("B", (), {"text": reply})()]})()

        api.claude.messages = Suggester()
        check("a line about a person is suggested", call(client, "POST", f"/people/{ada}/suggest").get("added") == 1)
        facts = call(client, "GET", f"/people/{ada}").get("facts", [])
        if facts:
            call(client, "PUT", f"/people/{ada}/facts/{facts[0]['id']}", json={"action": "confirm"})
        call(client, "POST", f"/people/{addy}/facts", json={"field": "tone", "text": "You tease her."})
        call(client, "PUT", f"/people/{ada}", json={"role": "Friend", "closeness": "close", "status": "current"})
        call(client, "POST", f"/people/{ada}/merge", json={"other_id": addy})
        profile = call(client, "GET", f"/people/{ada}")
        check("merged lines move across", len(profile.get("facts", [])) == 2
              and profile["person"]["aliases"] == ["Addy"])

        class Drafter:
            def create(self, messages, **_):
                import json
                material = json.loads(messages[0]["content"].split("\n\nQUESTION:")[0])
                reply = {"enough": True, "answer": "Family first.", "statements": list(material["STATEMENTS"])}
                return type("R", (), {"content": [type("B", (), {"text": json.dumps(reply)})()]})()

        api.claude.messages = Drafter()
        draft = call(client, "POST", "/identity/ask", json={"question": "What matters most?"})
        check("draft rests on the confirmed statement", "Family first, always." in draft.get("statements", []))
        about = call(client, "POST", "/identity/ask", json={"question": "Addy is sad. What do I say?"})
        check("the person's profile is used", any(x.startswith("About Ada") for x in about.get("statements", [])))
        call(client, "POST", f"/people/{ada}/facts",
             json={"field": "story", "text": "We met at school.", "happened_on": "2019-09"})
        told = call(client, "GET", f"/people/{ada}").get("facts", [])
        check("a dated memory keeps its date", any(f["happened_on"] == "2019-09" for f in told))
        words = call(client, "POST", f"/people/{ada}/later", json={"text": "PRIVATE-WORDS be kind to yourself"})
        call(client, "PUT", f"/people/{ada}/later/{words.get('id')}", json={"text": "PRIVATE-WORDS edited"})
        kept = call(client, "GET", f"/people/{ada}/later").get("messages", [])
        check("words for later are kept", [m["text"] for m in kept] == ["PRIVATE-WORDS edited"])

        sent_to_ai = []

        class Recorder(Drafter):
            def create(self, messages, **kwargs):
                sent_to_ai.append(messages[0]["content"])
                return super().create(messages=messages, **kwargs)

        previous = api.claude.messages
        api.claude.messages = Recorder()
        call(client, "POST", "/identity/ask", json={"question": "What would I say to Ada?"})
        check("words for later never reach the AI", bool(sent_to_ai) and "PRIVATE-WORDS" not in sent_to_ai[0])
        api.claude.messages = previous

        call(client, "POST", f"/people/{ada}/facts", json={"field": "shaped", "text": "She taught you patience."})
        import people
        with api.driver.session() as s:
            notes = people.relationship_notes(s, UID, "Tell me about Addy")
        check("chat is told about the person", "She taught you patience." in notes and "PRIVATE-WORDS" not in notes)

        import dates
        import mailer
        today = dates.today_utc().isoformat()
        call(client, "POST", "/dates", json={"title": "Ada’s birthday", "date": today, "email": True, "person_id": ada})
        listed = call(client, "GET", "/dates").get("dates", [])
        check("a date is listed as due today", [(d["days"], d["person"]) for d in listed] == [(0, "Ada")])
        mails = []
        mailer.send_email = lambda to, subject, text: mails.append(text) or True
        dates.send_due(api.driver)
        dates.send_due(api.driver)
        check("the reminder email is sent once", len(mails) == 1 and "birthday" in mails[0])
        call(client, "GET", "/people-mentioned", params={"concept": "Freedom"})
        call(client, "GET", "/people-mentioned", params={"entry": entry})

        call(client, "POST", f"/people/{ada}/facts", json={"field": "limits", "text": "You never compare her."})

        class Judge:
            def create(self, system, messages, **_):
                import json
                if "check a draft" in system:
                    reply = json.dumps({"breaks": True})
                else:
                    material = json.loads(messages[0]["content"].split("\n\nQUESTION:")[0])
                    reply = json.dumps({"enough": bool(material["BOUNDARIES"]), "answer": "Be like your sister.",
                                        "statements": list(material["STATEMENTS"])})
                return type("R", (), {"content": [type("B", (), {"text": reply})()]})()

        previous = api.claude.messages
        api.claude.messages = Judge()
        held = call(client, "POST", "/identity/ask", json={"question": "Addy is sad. What do I say?"})
        check("a draft that crosses a limit is held back",
              held.get("answer") is None and held.get("reason") == "boundary")
        api.claude.messages = previous

        import biography_about
        with api.driver.session() as s:
            about = biography_about.gather(s, UID, [ada])
        check("biography gets the chosen person without private lines",
              [p["name"] for p in about["people"]] == ["Ada"]
              and not any("compare" in x for x in about["people"][0]["lines"]))

        now = call(client, "GET", f"/people/{ada}/as-of", params={"date": "2999-01-01"}).get("lines", [])
        before = call(client, "GET", f"/people/{ada}/as-of", params={"date": "2000-01-01"}).get("lines")
        check("time travel shows what was held on a date", "She taught you patience." in now and before == [])

        line = call(client, "GET", f"/people/{ada}")["facts"][0]
        call(client, "PUT", f"/people/{ada}/facts/{line['id']}", json={"action": "retire"})
        call(client, "PUT", f"/people/{ada}", json={"role": "Friend", "closeness": "close", "status": "distant"})
        told = [c["text"] for d in call(client, "GET", "/identity/history").get("days", []) for c in d["changes"]]
        check("profile changes are in history",
              any(t.startswith("About Ada:") for t in told) and "About Ada: you have grown distant" in told)
        call(client, "DELETE", f"/people/{ada}/profile")
        told = [c["text"] for d in call(client, "GET", "/identity/history").get("days", []) for c in d["changes"]]
        check("a deleted profile leaves history", not any(t.startswith("About Ada:") for t in told))
        check("its words for later are deleted too", call(client, "GET", f"/people/{ada}/later").get("messages") == [])
        check("and its dates", call(client, "GET", "/dates").get("dates") == [])
        cleared = call(client, "GET", f"/people/{ada}")
        check("profile can be deleted", cleared.get("facts") == [] and cleared["person"]["role"] == "")

        call(client, "PUT", path, json={"action": "retire"})
        days = call(client, "GET", "/identity/history").get("days", [])
        mine = [c["kind"] for d in days for c in d["changes"] if not c["text"].startswith("About ")]
        check("history keeps the retired statement", mine == ["confirmed", "retired"])
        check("retired leaves the current list", call(client, "GET", "/identity/statements").get("statements") == [])
        call(client, "PUT", path, json={"action": "reject"})
        check("rejected leaves history", call(client, "GET", "/identity/history").get("days") == [])
        check("rejected is hidden", call(client, "GET", "/identity/statements").get("statements") == [])
        call(client, "DELETE", path)
    call(client, "GET", "/export?format=json")

    with api.driver.session() as s:
        s.run("CALL db.awaitIndexes()").consume()
    import time
    time.sleep(2)
    for mode, q in (("fulltext", "freedom"), ("concept", "freedom"), ("fulltext", "freedom (")):
        found = call(client, "GET", "/search", params={"q": q, "mode": mode}).get("results", [])
        check(f"{mode} search '{q}' returns entries with dates", bool(found) and bool(found[0]["created_at"]))

    evidence.insert_entry(api.driver, UID, "A forwarded note nobody here wrote.", "email_forward", authorship="other")
    with api.driver.session() as s:
        s.run("""MATCH (u:User {id: $u})
                 CREATE (u)-[:HAS_SHARE]->(:ShareLink {id: 'smoke-share', token: 'smoke-share', owner_id: $u,
                        role: 'reader_with_entries', user_id: $u, expires_at: datetime() + duration('P1D')})""", u=UID)
    shared = call(client, "GET", "/shared/smoke-share")
    excerpts = [x["excerpt"] for x in shared.get("recent_excerpts", [])]
    check("a shared link shows only the owner's writing",
          bool(excerpts) and not any("forwarded note" in x for x in excerpts))

    wed = evidence.insert_entry(api.driver, UID, "I visited the marriage registry.", "journal")[0]
    embeddings.index_pending(api.driver, 500)
    hits = call(client, "GET", "/search?q=settling+down&mode=semantic").get("results", [])
    check("search by meaning finds different words", [h["id"] for h in hits] == [wed])
    check("chat uses it too", chat_api.retrieve_context(UID, "settling down")["excerpts"][0]["id"] == wed)
    check("index data is not returned", "embedding" not in call(client, "GET", f"/entries/{wed}"))

    old = evidence.insert_entry(api.driver, UID, "An entry the retired model missed.", "journal")[0]
    with api.driver.session() as s:
        s.run("""MATCH (e:Entry {id: $id}) SET e.extraction_status = 'done', e.emotional_tone = 'searching',
                 e.significance_score = 0.5""", id=old)
    evidence.retry_pending(api.driver)
    check("an earlier silent failure is redone",
          bool(call(client, "GET", f"/entries/{old}").get("concepts")))

    call(client, "PATCH", f"/entries/{entry}", json={"authorship": "other"})
    call(client, "DELETE", f"/entries/{entry}")
    with api.driver.session() as s:
        left = s.run("MATCH (v:EntryVersion {user_id: $u}) RETURN count(v) AS n", u=UID).single()["n"]
    check("deleting removes old versions", left == 0)
    wipe()

print(f"\n{len(failures)} failure(s)")
raise SystemExit(1 if failures else 0)
