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
from evidence import own_concept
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
def fulltext_search(user_id: str, query: str, limit: int = 20) -> list[dict]:
    with driver.session() as session:
        result = session.run("""
            CALL db.index.fulltext.queryNodes('entry_content', $query)
            YIELD node, score
            WHERE (node)-[:BELONGS_TO]->(:User {id: $user_id})
            MATCH (node)-[:SURFACES]->(c:Concept)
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
        """, query=query, user_id=user_id, limit=limit)
        return [dict(r) for r in result]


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
        return [dict(r) for r in result]


# ── Semantic search via Claude embeddings ─────────────────────────────────────
def semantic_search(user_id: str, query: str, limit: int = 20) -> list[dict]:
    """
    True semantic search requires a vector database (Pinecone / Weaviate).
    This implementation uses Claude to identify relevant concepts, then
    queries the graph for entries containing those concepts.
    Production path: store entry embeddings in Pinecone, use cosine similarity.
    """
    # Step 1: Ask Claude to expand the query into related concepts
    response = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=200,
        system="Extract 3-5 philosophical concepts or themes from the user's search query. Return ONLY a JSON array of strings. No explanation.",
        messages=[{"role": "user", "content": f"Search query: {query}"}],
    )

    try:
        expanded = json.loads(response.content[0].text)
    except Exception:
        expanded = [query]

    # Step 2: Find entries containing any of the expanded concepts
    with driver.session() as session:
        results = []
        seen = set()
        for concept in expanded:
            r = session.run("""
                MATCH (c:Concept)
                WHERE toLower(c.label) CONTAINS toLower($concept)
                MATCH (e:Entry)-[s:SURFACES]->(c)
                WHERE (e)-[:BELONGS_TO]->(:User {id: $user_id})
                  AND NOT e.id IN $seen
                MATCH (e)-[:SURFACES]->(allC:Concept)
                WITH e, s, collect(DISTINCT allC.label)[0..5] AS concepts
                RETURN
                    e.id           AS id,
                    e.created_at   AS created_at,
                    e.emotional_tone AS emotional_tone,
                    substring(e.content, 0, 300) AS excerpt,
                    concepts,
                    s.weight       AS similarity_score
                ORDER BY s.weight DESC
                LIMIT 10
            """, concept=concept, user_id=user_id, seen=list(seen))

            for record in r:
                d = dict(record)
                if d["id"] not in seen:
                    seen.add(d["id"])
                    results.append(d)

        return sorted(results, key=lambda x: -(x.get("similarity_score") or 0))[:limit]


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