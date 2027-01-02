"""
fidelity.py: how close a draft comes to the user. Run records, ratings, and the
delete and export of all fidelity data.

Nothing stored here is evidence. None of it is an Entry, so extraction, embeddings,
identity, biography, chat and drafting never read it. Keep it that way.
"""
import hashlib
import uuid

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

# Every node label holding fidelity data. Deletion and export walk this list.
LABELS = ("AskRun", "DraftRating", "BlindPair", "StyleProfile", "StyleCorrection",
          "TesterInvite", "TesterPick")
SECRET = ("token_hash",)
VERDICTS = ("me", "close", "not_me")
TAGS = ("wording", "opinion", "made_up", "wrong_tone")


def norm(text) -> str:
    return " ".join(str(text or "").lower().split())


def digest(text) -> str:
    return hashlib.sha256(norm(text).encode()).hexdigest()


def record_run(session, uid: str, question: str, draft: str, meta: dict) -> str:
    """Versions and hashes only. The draft itself is stored only if the user rates it."""
    run_id = str(uuid.uuid4())
    session.run("""
        CREATE (r:AskRun {id: $id, user_id: $uid, question_hash: $q, draft_hash: $d, model: $model,
                          prompt_version: $prompt, style_version: $style, person_id: $person,
                          created_at: toString(datetime())})
    """, id=run_id, uid=uid, q=digest(question), d=digest(draft), model=meta["model"],
        prompt=meta["prompt_version"], style=meta["style_version"], person=meta.get("person_id"))
    return run_id


def export_all(session, uid: str) -> dict:
    out = {}
    for label in LABELS:   # labels come from the constant above
        rows = session.run(f"MATCH (n:{label} {{user_id: $uid}}) RETURN properties(n) AS p", uid=uid).data()
        out[label] = [{k: v for k, v in r["p"].items() if k not in SECRET} for r in rows]
    return out


def purge(session, uid: str):
    """Remove all fidelity data, tester data included. Any account deletion must call this."""
    for label in LABELS:
        session.run(f"MATCH (n:{label} {{user_id: $uid}}) DETACH DELETE n", uid=uid)


def wipe_style(runner, uid: str, ids: list):
    """An entry behind the style profile changed: its quotes and phrases go at once."""
    runner.run("""
        MATCH (p:StyleProfile {user_id: $uid})
        WHERE any(x IN p.source_ids WHERE x IN $ids)
        SET p.stale = true, p.items = '[]'
    """, uid=uid, ids=list(ids))


class RatingRequest(BaseModel):
    run_id: str
    question: str = Field(max_length=600)
    draft: str = Field(max_length=4000)
    verdict: str
    tags: list[str] = []
    rewrite: str = Field(default="", max_length=4000)


class SavedEntry(BaseModel):
    entry_id: str


def register_fidelity_routes(app, driver):
    from auth import get_current_user, require_subscription

    @app.post("/fidelity/ratings", tags=["fidelity"])
    def rate(req: RatingRequest, current_user: dict = Depends(require_subscription)):
        uid = current_user["user_id"]
        if req.verdict not in VERDICTS or not set(req.tags) <= set(TAGS):
            raise HTTPException(status_code=422, detail="Unknown rating or tag")
        with driver.session() as s:
            run = s.run("MATCH (r:AskRun {id: $id, user_id: $uid}) RETURN properties(r) AS p",
                        id=req.run_id, uid=uid).single()
            if not run:
                raise HTTPException(status_code=404, detail="Draft not found")
            run = run["p"]
            if run["draft_hash"] != digest(req.draft) or run["question_hash"] != digest(req.question):
                raise HTTPException(status_code=409, detail="That isn't the draft that was shown")
            row = s.run("""
                MERGE (d:DraftRating {user_id: $uid, run_id: $run_id})
                ON CREATE SET d.id = $id, d.created_at = toString(datetime())
                SET d.question = $question, d.draft = $draft, d.verdict = $verdict, d.tags = $tags,
                    d.rewrite = $rewrite, d.model = $model, d.prompt_version = $prompt,
                    d.style_version = $style, d.person_id = $person
                RETURN d.id AS id
            """, uid=uid, run_id=req.run_id, id=str(uuid.uuid4()), question=req.question, draft=req.draft,
                verdict=req.verdict, tags=req.tags, rewrite=req.rewrite.strip(), model=run["model"],
                prompt=run["prompt_version"], style=run["style_version"], person=run.get("person_id")).single()
        return {"id": row["id"]}

    @app.get("/fidelity/ratings", tags=["fidelity"])
    def ratings(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            rows = s.run("""MATCH (d:DraftRating {user_id: $uid})
                            RETURN properties(d) AS p ORDER BY d.created_at DESC""",
                         uid=current_user["user_id"]).data()
        return {"ratings": [r["p"] for r in rows]}

    @app.put("/fidelity/ratings/{rating_id}/entry", tags=["fidelity"])
    def saved(rating_id: str, req: SavedEntry, current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            row = s.run("""MATCH (d:DraftRating {id: $id, user_id: $uid})
                           MATCH (e:Entry {id: $entry, user_id: $uid})
                           SET d.entry_id = e.id RETURN d.id AS id""",
                        id=rating_id, entry=req.entry_id, uid=current_user["user_id"]).single()
        if not row:
            raise HTTPException(status_code=404, detail="Not found")
        return {"saved": True}

    @app.delete("/fidelity/ratings/{rating_id}", tags=["fidelity"])
    def delete_rating(rating_id: str, current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            row = s.run("""MATCH (d:DraftRating {id: $id, user_id: $uid})
                           DETACH DELETE d RETURN count(*) AS n""",
                        id=rating_id, uid=current_user["user_id"]).single()
        if not row["n"]:
            raise HTTPException(status_code=404, detail="Rating not found")
        return {"deleted": True}

    @app.delete("/fidelity/data", tags=["fidelity"])
    def delete_all(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            purge(s, current_user["user_id"])
        return {"deleted": True}
