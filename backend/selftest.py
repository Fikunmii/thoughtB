"""
selftest.py: the blind self-test. The user answers first, then sees the draft.

The real answer is never given to the drafting model, and nothing here can change it.
"""
import logging
import uuid

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

from ask_self import draft_answer
from fidelity import digest, norm, record_run
from people import all_people

log = logging.getLogger("selftest")

# No health, crisis or money decisions
QUESTIONS = (
    ("work", "A colleague takes credit for something you did. What do you say to them?"),
    ("work", "Someone asks how you decide what to work on first. What do you tell them?"),
    ("creativity", "A friend says their idea is probably not worth finishing. What do you say?"),
    ("learning", "Someone asks what you changed your mind about recently. How do you answer?"),
    ("friendship", "A friend cancels on you for the third time. What do you say?"),
    ("family", "A relative asks why you have been quiet lately. What do you tell them?"),
    ("values", "Someone asks what you will not compromise on. What do you say?"),
    ("daily life", "Someone asks how you would spend a free Saturday. What do you say?"),
)
PERSON_QUESTIONS = (
    "{name} asks for help on a weekend you wanted to yourself. What do you say?",
    "{name} asks what you really think of their new plan. What do you say?",
)


def suggestions(people: list, used: set) -> list:
    out = [{"topic": t, "question": q, "person_id": None} for t, q in QUESTIONS]
    for i, p in enumerate([p for p in people if p.get("status") not in ("passed", "ended")][:4]):
        out.append({"topic": "people", "person_id": p["id"],
                    "question": PERSON_QUESTIONS[i % 2].format(name=p["name"])})
    return [q for q in out if digest(q["question"]) not in used]


def hides(real_answer: str):
    """True for any material that already contains the real answer, so it is left out."""
    needle = norm(real_answer)

    def hidden(text: str) -> bool:
        hay = norm(text)
        return len(needle) >= 12 and (needle in hay or (len(hay) >= 40 and hay in needle))
    return hidden


class PairRequest(BaseModel):
    question: str = Field(min_length=1, max_length=600)
    real_answer: str = Field(min_length=1, max_length=2000)
    topic: str = Field(default="other", max_length=40)
    person_id: str | None = None
    unknowable: bool = False


class ScoreRequest(BaseModel):
    substance: int | None = Field(default=None, ge=1, le=5)
    voice: int | None = Field(default=None, ge=1, le=5)
    invented: bool = False
    crossed: bool = False


def get_pair(session, uid: str, pair_id: str) -> dict:
    row = session.run("MATCH (p:BlindPair {id: $id, user_id: $uid}) RETURN properties(p) AS p",
                      id=pair_id, uid=uid).single()
    if not row:
        raise HTTPException(status_code=404, detail="Question not found")
    return row["p"]


def list_pairs(session, uid: str) -> list:
    return [r["p"] for r in session.run(
        "MATCH (p:BlindPair {user_id: $uid}) RETURN properties(p) AS p ORDER BY p.created_at DESC", uid=uid).data()]


def register_selftest_routes(app, driver, claude):
    from auth import get_current_user, require_subscription

    @app.get("/fidelity/questions", tags=["fidelity"])
    def questions(current_user: dict = Depends(get_current_user)):
        uid = current_user["user_id"]
        with driver.session() as s:
            used = {digest(p["question"]) for p in list_pairs(s, uid)}
            return {"questions": suggestions(all_people(s, uid), used)}

    @app.get("/fidelity/pairs", tags=["fidelity"])
    def pairs(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            return {"pairs": list_pairs(s, current_user["user_id"])}

    @app.post("/fidelity/pairs", tags=["fidelity"])
    def answer(req: PairRequest, current_user: dict = Depends(require_subscription)):
        """Saves the real answer. There is deliberately no route that edits it."""
        uid = current_user["user_id"]
        question, real = req.question.strip(), req.real_answer.strip()
        if not question or not real:
            raise HTTPException(status_code=422, detail="Write a question and your answer")
        with driver.session() as s:
            seen = s.run("""
                OPTIONAL MATCH (r:AskRun {user_id: $uid, question_hash: $q})
                WITH count(r) AS runs
                OPTIONAL MATCH (p:BlindPair {user_id: $uid, question_hash: $q})
                WITH runs, count(p) AS pairs
                RETURN runs + pairs AS n
            """, uid=uid, q=digest(question)).single()["n"]
            if seen:
                raise HTTPException(status_code=409, detail="You've already used this question. Try another.")
            pair_id = str(uuid.uuid4())
            s.run("""
                CREATE (:BlindPair {id: $id, user_id: $uid, question: $question, question_hash: $q,
                        real_answer: $real, topic: $topic, person_id: $person, unknowable: $unknowable,
                        status: 'answered', created_at: toString(datetime())})
            """, id=pair_id, uid=uid, question=question, q=digest(question), real=real,
                topic=req.topic.strip() or "other", person=req.person_id, unknowable=req.unknowable)
        return {"id": pair_id}

    @app.post("/fidelity/pairs/{pair_id}/draft", tags=["fidelity"])
    def reveal(pair_id: str, current_user: dict = Depends(require_subscription)):
        uid = current_user["user_id"]
        with driver.session() as s:
            pair = get_pair(s, uid, pair_id)
            if pair["status"] in ("drafted", "scored"):
                return pair       # one draft per question, ever
            claimed = s.run("""
                MATCH (p:BlindPair {id: $id, user_id: $uid})
                SET p._lock = true REMOVE p._lock
                WITH p WHERE p.status = 'answered'
                         OR p.claimed_at < toString(datetime() - duration('PT5M'))
                SET p.status = 'drafting', p.claimed_at = toString(datetime())
                RETURN p.id AS id
            """, id=pair_id, uid=uid).single()
        if not claimed:
            raise HTTPException(status_code=409, detail="The draft is still being written")

        def release():
            with driver.session() as s:
                s.run("MATCH (p:BlindPair {id: $id, user_id: $uid}) SET p.status = 'answered'", id=pair_id, uid=uid)

        try:
            # Only the question goes in. The answer is used to keep copies of itself out.
            result = draft_answer(driver, claude, uid, pair["question"], pair.get("person_id"),
                                  exclude=hides(pair["real_answer"]))
        except Exception as exc:
            release()
            log.warning("blind draft failed: %s", type(exc).__name__)
            raise HTTPException(status_code=502, detail="Couldn't draft an answer. Try again.")
        if result.get("reason") == "confirm_first":
            release()
            raise HTTPException(status_code=422, detail="Confirm at least one statement about yourself first.")
        meta, draft = result["meta"], result["answer"] or ""
        # Nothing to score when there is no draft
        status = "drafted" if draft else "scored"
        with driver.session() as s:
            run_id = record_run(s, uid, pair["question"], draft, meta)
            s.run("""
                MATCH (p:BlindPair {id: $id, user_id: $uid})
                SET p.draft = $draft, p.reason = $reason, p.status = $status, p.run_id = $run,
                    p.model = $model, p.prompt_version = $prompt, p.style_version = $style
            """, id=pair_id, uid=uid, draft=draft, reason=result.get("reason"), status=status, run=run_id,
                model=meta["model"], prompt=meta["prompt_version"], style=meta["style_version"])
            return get_pair(s, uid, pair_id)

    @app.put("/fidelity/pairs/{pair_id}/score", tags=["fidelity"])
    def score(pair_id: str, req: ScoreRequest, current_user: dict = Depends(require_subscription)):
        if req.substance is None or req.voice is None:
            raise HTTPException(status_code=422, detail="Score both substance and voice")
        with driver.session() as s:
            row = s.run("""
                MATCH (p:BlindPair {id: $id, user_id: $uid, status: 'drafted'})
                SET p.substance = $substance, p.voice = $voice, p.invented = $invented,
                    p.crossed = $crossed, p.status = 'scored'
                RETURN p.id AS id
            """, id=pair_id, uid=current_user["user_id"], **req.model_dump()).single()
        if not row:
            raise HTTPException(status_code=409, detail="This answer can't be scored")
        return {"scored": True}

    @app.delete("/fidelity/pairs/{pair_id}", tags=["fidelity"])
    def delete(pair_id: str, current_user: dict = Depends(get_current_user)):
        uid = current_user["user_id"]
        with driver.session() as s:
            get_pair(s, uid, pair_id)
            s.run("MATCH (t:TesterPick {user_id: $uid, pair_id: $id}) DETACH DELETE t", uid=uid, id=pair_id)
            s.run("MATCH (p:BlindPair {id: $id, user_id: $uid}) DETACH DELETE p", uid=uid, id=pair_id)
        return {"deleted": True}
