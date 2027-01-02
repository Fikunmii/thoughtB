"""
The real app on a throwaway Neo4j, with every AI call faked. Never point this at production:
the environment below is overwritten before anything reads a .env file.
"""
import json
import os
import secrets
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ.update(
    NEO4J_URI="bolt://localhost:7687", NEO4J_USER="neo4j", NEO4J_PASSWORD="testpassword",
    JWT_SECRET_KEY=os.environ.get("TEST_JWT") or secrets.token_hex(32),
    ANTHROPIC_API_KEY="test", GROQ_API_KEY="test", GEMINI_API_KEY="",
    FRONTEND_URL="http://localhost:4173", SENTRY_DSN="", POSTHOG_API_KEY="",
)

import anthropic  # noqa: E402

CALLS = []   # every payload any model call received


class _Reply:
    def __init__(self, text):
        self.content = [type("Block", (), {"type": "text", "text": text})()]
        self.usage = type("Usage", (), {"input_tokens": 1, "output_tokens": 1})()
        self.stop_reason = "end_turn"


def _answer(system: str, content: str) -> str:
    if system.startswith("You draft what one person"):
        material, question = content.rsplit("\n\nQUESTION: ", 1)
        material = json.loads(material)
        if "UNKNOWABLE" in question:
            return json.dumps({"enough": False, "answer": ""})
        return json.dumps({"enough": True, "answer": "I would take it slow and talk first.",
                           "statements": list(material["STATEMENTS"])[:1]})
    if system.startswith("You check a draft"):
        return json.dumps({"breaks": "BREAK" in content})
    if system.startswith("You describe how one person words"):
        first = json.loads(content.split("\n", 1)[1])[0]
        return json.dumps([{"kind": "directness", "text": "You say what you mean early.",
                            "evidence": [{"entry_id": first["id"], "quote": first["text"][:30]}]}])
    return json.dumps({"concepts": [], "relationships": [], "people_mentioned": [], "sources_referenced": []})


class FakeAnthropic:
    def __init__(self, *_, **__):
        self.messages = self

    def create(self, system="", messages=(), **_):
        content = "\n".join(str(m["content"]) for m in messages)
        CALLS.append(f"{system}\n{content}")
        return _Reply(_answer(str(system), content))

    def stream(self, system="", messages=(), **_):
        CALLS.append(f"{system}\n" + "\n".join(str(m["content"]) for m in messages))
        return _Stream()


class _Stream:
    text_stream = ["A synthetic reply."]

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


anthropic.Anthropic = FakeAnthropic

import api  # noqa: E402
import auth  # noqa: E402

app = api.app
api.setup_indexes()   # normally done at startup, which TestClient does not run here
with api.driver.session() as _s:
    _s.run("CALL db.awaitIndexes()").consume()


def make_user(client, email: str) -> dict:
    """Register, give a paid plan and one confirmed statement. Returns auth headers and the id."""
    body = client.post("/auth/register", json={"email": email, "password": "synthetic-pass-1",
                                               "display_name": "Synthetic"}).json()
    with api.driver.session() as s:
        uid = s.run("""MATCH (u:User {email: $email})
                       SET u.plan = 'personal', u.subscription_status = 'active' RETURN u.id AS id""",
                    email=email).single()["id"]
        s.run("""CREATE (:IdentityStatement {id: randomUUID(), user_id: $uid, type: 'decision',
                   text: 'You talk things through before deciding.', status: 'confirmed',
                   corrected: true, created_at: datetime()})""", uid=uid)
    auth.invalidate_access(uid)
    return {"uid": uid, "headers": {"Authorization": f"Bearer {body['access_token']}"}, "tokens": body}
