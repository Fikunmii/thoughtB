"""
embeddings.py: search by meaning. Each entry's text is turned into a vector by
OpenAI and stored on the entry. A background job indexes new and edited entries.
"""
import logging
import os
from datetime import datetime, timezone

log = logging.getLogger("embeddings")

MODEL = "text-embedding-3-small"
MAX_CHARS = 12000     # stays inside the model's input limit
MIN_SCORE = 0.6       # Neo4j's cosine score runs 0 to 1, with 0.5 meaning unrelated
BATCH = 50
PRIVATE_FIELDS = ("embedding", "embedding_hash")


def public(entry: dict) -> dict:
    """An entry without the index data, for API responses and exports."""
    return {k: v for k, v in entry.items() if k not in PRIVATE_FIELDS}


def available() -> bool:
    return bool(os.getenv("OPENAI_API_KEY"))


def embed(texts: list) -> list:
    from openai import OpenAI
    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"), timeout=20)
    response = client.embeddings.create(model=MODEL, input=[t[:MAX_CHARS] for t in texts])
    return [item.embedding for item in response.data]


def index_pending(driver, limit: int = BATCH) -> int:
    """Index entries that are new, or edited since they were last indexed."""
    with driver.session() as s:
        rows = s.run("""
            MATCH (e:Entry)
            WHERE e.content_hash IS NOT NULL AND trim(coalesce(e.content, '')) <> ''
              AND coalesce(e.embedding_hash, '') <> e.content_hash
            RETURN e.id AS id, e.content AS content, e.content_hash AS hash
            ORDER BY e.imported_at DESC LIMIT $limit
        """, limit=limit).data()
    if not rows:
        return 0
    try:
        vectors = embed([r["content"] for r in rows])
    except Exception as exc:
        log.warning("indexing batch failed, trying one at a time: %s", exc)
        vectors = []
        for row in rows:
            try:
                vectors.append(embed([row["content"]])[0])
            except Exception as one:
                log.warning("could not index entry %s: %s", row["id"], one)
                vectors.append(None)
    done = [{**{k: r[k] for k in ("id", "hash")}, "vector": v} for r, v in zip(rows, vectors) if v]
    with driver.session() as s:
        s.run("""
            UNWIND $rows AS row
            MATCH (e:Entry {id: row.id})
            SET e.embedding = row.vector, e.embedding_hash = row.hash
        """, rows=done)
    return len(done)


def similar_entries(driver, uid: str, query: str, limit: int) -> list:
    """This user's entries closest in meaning to the query, best first."""
    if not available() or not query.strip():
        return []
    vector = embed([query])[0]
    with driver.session() as s:
        return s.run("""
            MATCH (e:Entry {user_id: $uid})
            WHERE e.embedding IS NOT NULL AND e.embedding_hash = e.content_hash
            WITH e, vector.similarity.cosine(e.embedding, $vector) AS score
            WHERE score >= $min
            ORDER BY score DESC LIMIT $limit
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            RETURN e.id AS id, e.content AS content, e.created_at AS created_at,
                   coalesce(e.authorship, 'self') AS authorship, e.date_source AS date_source,
                   e.emotional_tone AS emotional_tone, score, collect(c.label)[0..5] AS concepts
            ORDER BY score DESC
        """, uid=uid, vector=vector, min=MIN_SCORE, limit=limit).data()


def start_index_scheduler(driver):
    if not available():
        log.warning("OPENAI_API_KEY is not set: search by meaning is off")
        return None
    from apscheduler.schedulers.background import BackgroundScheduler
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(index_pending, "interval", minutes=2, args=[driver],
                      next_run_time=datetime.now(timezone.utc), max_instances=1, coalesce=True)
    scheduler.start()
    return scheduler
