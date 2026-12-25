import re as _re

def serialize_dt(val):
    """Convert Neo4j DateTime to clean ISO string JS can parse."""
    if val is None:
        return None
    s = str(val)
    s = _re.sub(r'(\.\d{3})\d+([+\-Z])', r'\1\2', s)
    s = _re.sub(r'(\.\d{3})\d+$', r'\1', s)
    return s

"""
search_api.py — Full-text and semantic search for Thought Biography
Registers /search endpoint on the FastAPI app.
"""
from neo4j import GraphDatabase
import logging
from embeddings import available, similar_entries
from evidence import own_concept
log = logging.getLogger("search")
from fastapi import APIRouter, Query, Depends
from neo4j import GraphDatabase
import anthropic
import os
import json
from auth import get_current_user
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(tags=["search"])

from config import NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD

driver = GraphDatabase.driver(
    NEO4J_URI,
    auth=(NEO4J_USER, NEO4J_PASSWORD)
)

client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))


# ── Full-text search ──────────────────────────────────────────────────────────
def _rows(result) -> list[dict]:
    """Neo4j dates are not JSON: convert them before the response is built."""
    return [{**dict(r), "created_at": serialize_dt(r["created_at"])} for r in result]


def _plain(query: str) -> str:
    """Treat punctuation as text, so it can't break the search index's query syntax."""
    return _re.sub(r'([+\-&|!(){}\[\]^"~*?:\\/])', r'\\\1', query)


def fulltext_search(user_id: str, query: str, limit: int = 20) -> list[dict]:
    with driver.session() as session:
        result = session.run("""
            CALL db.index.fulltext.queryNodes('entry_content', $query)
            YIELD node, score
            WHERE (node)-[:BELONGS_TO]->(:User {id: $user_id})
            OPTIONAL MATCH (node)-[:SURFACES]->(c:Concept)
            WITH node, score, collect(c.label)[0..5] AS concepts
            RETURN
                node.id          AS id,
                node.created_at  AS created_at,
                node.emotional_tone AS emotional_tone,
                substring(node.content, 0, 300) AS excerpt,
                concepts,
                score
            ORDER BY score DESC
            LIMIT $limit
        """, query=_plain(query), user_id=user_id, limit=limit)
        return _rows(result)


# ── Concept search ────────────────────────────────────────────────────────────
def concept_search(user_id: str, query: str, limit: int = 20) -> list[dict]:
    with driver.session() as session:
        result = session.run("""
            MATCH (c:Concept)
            WHERE toLower(c.label) CONTAINS toLower($query)
            MATCH (e:Entry)-[:SURFACES]->(c)
            WHERE (e)-[:BELONGS_TO]->(:User {id: $user_id})
            MATCH (e)-[:SURFACES]->(allC:Concept)
            WITH e, collect(DISTINCT allC.label)[0..5] AS concepts
            RETURN
                e.id           AS id,
                e.created_at   AS created_at,
                e.emotional_tone AS emotional_tone,
                substring(e.content, 0, 300) AS excerpt,
                concepts
            ORDER BY e.created_at DESC
            LIMIT $limit
        """, query=query, user_id=user_id, limit=limit)
        return _rows(result)


# ── Search by meaning ─────────────────────────────────────────────────────────
def semantic_search(user_id: str, query: str, limit: int = 20) -> list[dict]:
    """Closest entries in meaning. Falls back to word search if the AI service is unavailable."""
    try:
        if not available():
            return fulltext_search(user_id, query, limit)
        rows = similar_entries(driver, user_id, query, limit)
        if not rows:   # not indexed yet, or nothing close enough
            return fulltext_search(user_id, query, limit)
    except Exception as exc:
        log.warning("search by meaning failed: %s", exc)
        return fulltext_search(user_id, query, limit)
    return [{
        "id": r["id"],
        "created_at": serialize_dt(r["created_at"]),
        "emotional_tone": r["emotional_tone"],
        "excerpt": (r["content"] or "")[:300],
        "concepts": r["concepts"],
        "similarity_score": max(0.0, 2 * r["score"] - 1),
    } for r in rows]


# ── Dashboard data ────────────────────────────────────────────────────────────
def get_dashboard_data(user_id: str) -> dict:
    with driver.session() as session:
        # Stats
        stats = {}
        for label, cypher in [
            ("entries",       "MATCH (e:Entry)-[:BELONGS_TO]->(:User {id: $uid}) RETURN count(e) AS n"),
            ("concepts",      "MATCH (c:Concept)-[:BELONGS_TO]->(:User {id: $uid}) WHERE " + own_concept("c") + " RETURN count(c) AS n"),
            ("contradictions","MATCH (a:Concept)-[r:CONTRADICTS]->(b:Concept) WHERE r.user_id = $uid AND NOT coalesce(r.resolved,false) AND a.label <> b.label AND coalesce(r.status,'unreviewed') <> 'rejected' RETURN count(r) AS n"),
            ("resolved",      "MATCH (:Concept)-[r:CONTRADICTS]-(:Concept) WHERE r.user_id = $uid AND r.resolved = true RETURN count(r) AS n"),
            ("influences",    "MATCH (p)-[:INTRODUCED|CATALYZED]->(:Concept) WHERE p.user_id = $uid RETURN count(DISTINCT p) AS n"),
        ]:
            res = session.run(cypher, uid=user_id)
            stats[label] = (res.single() or {}).get("n", 0)

        # Latest entry
        le = session.run("""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {id: $uid})
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            WITH e, collect(c.label)[0..5] AS concepts
            RETURN e, concepts ORDER BY e.created_at DESC LIMIT 1
        """, uid=user_id).single()

        latest = None
        if le:
            e = dict(le["e"])
            latest = {
                "id":            e.get("id"),
                "created_at":    serialize_dt(e.get("created_at")),
                "emotional_tone": e.get("emotional_tone", ""),
                "excerpt":        e.get("content", "")[:280],
                "concepts":       le["concepts"],
            }

        # Open questions
        oq = session.run("""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {id: $uid})
            WHERE e.open_question IS NOT NULL AND coalesce(e.authorship, 'self') = 'self'
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            WITH e, collect(c.label)[0] AS concept
            RETURN e.open_question AS question, toString(e.created_at) AS entry_date,
                   concept
            ORDER BY e.created_at DESC LIMIT 20
        """, uid=user_id)
        seen_questions = set()
        open_questions = []
        for r in oq:
            row = dict(r)
            if row["question"] in seen_questions:
                continue
            seen_questions.add(row["question"])
            open_questions.append(row)

        # Today's reflection: an older question of the user's own, rotating daily (no AI call)
        from datetime import date
        older = open_questions[3:]
        daily_prompt = older[date.today().toordinal() % len(older)]["question"] if older else None
        open_questions = open_questions[:5]

        # Contradictions
        contra = session.run("""
            MATCH (c1:Concept)-[r:CONTRADICTS]->(c2:Concept)
            WHERE r.user_id = $uid AND r.resolved = false AND coalesce(r.status,'unreviewed') <> 'rejected'
            RETURN c1.label AS c1, c2.label AS c2, r.tension_score AS tension_score
            ORDER BY r.tension_score DESC LIMIT 5
        """, uid=user_id)
        contradictions = [dict(r) for r in contra]

        # Shifting concepts
        shifting = session.run("""
            MATCH (c:Concept)-[:BELONGS_TO]->(:User {id: $uid})
            WHERE c.stability_score < 0.75 AND """ + own_concept("c") + """
            RETURN c.label AS label, c.stability_score AS stability
            ORDER BY c.stability_score ASC LIMIT 8
        """, uid=user_id)
        shifting_concepts = [dict(r) for r in shifting]

        # Days since last entry
        last_entry_ago = 0
        if latest and latest["created_at"]:
            try:
                from datetime import datetime
                last = datetime.fromisoformat(latest["created_at"].split(".")[0])
                last_entry_ago = (datetime.utcnow() - last).days
            except Exception:
                pass

    return {
        "last_entry_ago":   last_entry_ago,
        "stats":            stats,
        "latest_entry":     latest,
        "open_questions":   open_questions,
        "contradictions":   contradictions,
        "shifting_concepts": shifting_concepts,
        "daily_prompt":     daily_prompt,
    }


# ── Routes ─────────────────────────────────────────────────────────────────────
@router.get("/search")
def search(
    q:    str = Query(..., min_length=1),
    mode: str = Query("fulltext", regex="^(fulltext|semantic|concept)$"),
    limit: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    if mode == "fulltext":
        results = fulltext_search(uid, q, limit)
    elif mode == "concept":
        results = concept_search(uid, q, limit)
    else:
        results = semantic_search(uid, q, limit)

    return {"results": results, "query": q, "mode": mode, "count": len(results)}


@router.get("/dashboard")
def dashboard(current_user: dict = Depends(get_current_user)):
    return get_dashboard_data(current_user["user_id"])


def register_search_routes(app):
    app.include_router(router)