"""
embeddings.py: search by meaning. Each entry's text is turned into a vector by
Google Gemini and stored on the entry. A background job indexes new and edited entries.
"""
import logging
import os
from datetime import datetime, timezone

import requests

from readable import readable

log = logging.getLogger("embeddings")

MODEL = "gemini-embedding-001"
DIMENSIONS = 1536     # same size as the vectors stored before
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:batchEmbedContents"
MAX_CHARS = 8000      # the model reads about 2,048 tokens of each text
# Neo4j's cosine score runs 0 to 1. A starting value: tune from real searches.
MIN_SCORE = float(os.getenv("SEARCH_MIN_SCORE", "0.75"))
BATCH = 20
BATCH_CHARS = 16000   # small enough to stay under a per-minute allowance
PRIVATE_FIELDS = ("embedding", "embedding_hash", "embedding_model")
STOP_STATUSES = (401, 403, 429)   # bad key or out of quota: retrying each entry won't help


def public(entry: dict) -> dict:
    """An entry without the index data, for API responses and exports."""
    return {k: v for k, v in entry.items() if k not in PRIVATE_FIELDS}


def available() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def embed(texts: list, task: str = "RETRIEVAL_DOCUMENT") -> list:
    response = requests.post(
        URL, timeout=20, headers={"x-goog-api-key": os.getenv("GEMINI_API_KEY", "")},
        json={"requests": [{
            "model": f"models/{MODEL}",
            "content": {"parts": [{"text": t[:MAX_CHARS]}]},
            "taskType": task,
            "outputDimensionality": DIMENSIONS,
        } for t in texts]})
    response.raise_for_status()
    vectors = [item["values"] for item in response.json()["embeddings"]]
    if len(vectors) != len(texts) or any(len(v) != DIMENSIONS for v in vectors):
        raise ValueError("unexpected embedding response")
    return vectors


def _fit(rows: list) -> list:
    """The first rows that fit in one request. Always at least one."""
    picked, size = [], 0
    for row in rows:
        size += min(len(row["content"]), MAX_CHARS)
        if picked and size > BATCH_CHARS:
            break
        picked.append(row)
    return picked


def _reason(exc) -> str:
    """Google's explanation of a refusal (which limit was hit). Holds no entry text."""
    try:
        return exc.response.json()["error"]["message"][:400]
    except Exception:
        return ""


def index_pending(driver, limit: int = BATCH) -> int:
    """Index entries that are new, or edited since they were last indexed."""
    with driver.session() as s:
        rows = s.run("""
            MATCH (e:Entry)
            WHERE e.content_hash IS NOT NULL AND trim(coalesce(e.content, '')) <> ''
              AND (coalesce(e.embedding_hash, '') <> e.content_hash
                   OR coalesce(e.embedding_model, '') <> $model)
            RETURN e.id AS id, e.content AS content, e.content_hash AS hash
            ORDER BY e.imported_at DESC LIMIT $limit
        """, limit=limit, model=MODEL).data()
    if not rows:
        return 0
    unreadable = [{"id": r["id"], "hash": r["hash"]} for r in rows if not readable(r["content"])]
    if unreadable:   # mark as handled, without sending it anywhere
        with driver.session() as s:
            s.run("""
                UNWIND $rows AS row
                MATCH (e:Entry {id: row.id})
                SET e.embedding = null, e.embedding_hash = row.hash, e.embedding_model = $model
            """, rows=unreadable, model=MODEL)
    rows = [r for r in rows if readable(r["content"])]
    if not rows:
        return 0
    rows = _fit(rows)
    try:
        vectors = embed([r["content"] for r in rows])
    except Exception as exc:
        if getattr(getattr(exc, "response", None), "status_code", None) in STOP_STATUSES:
            log.warning("indexing paused: %s %s", exc, _reason(exc))
            return 0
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
            SET e.embedding = row.vector, e.embedding_hash = row.hash, e.embedding_model = $model
        """, rows=done, model=MODEL)
    print(f"search index: added {len(done)} of {len(rows)} entries", flush=True)
    return len(done)


def similar_entries(driver, uid: str, query: str, limit: int) -> list:
    """This user's entries closest in meaning to the query, best first."""
    if not available() or not query.strip():
        return []
    vector = embed([query], "RETRIEVAL_QUERY")[0]
    with driver.session() as s:
        # Counts and scores only: never log the query or entry text
        stats = s.run("""
            MATCH (e:Entry {user_id: $uid})
            WITH e, CASE WHEN e.embedding_model = $model AND e.embedding_hash = e.content_hash
                    THEN vector.similarity.cosine(e.embedding, $vector) END AS score
            RETURN count(e) AS total, count(score) AS indexed, max(score) AS best
        """, uid=uid, vector=vector, model=MODEL).single()
        if stats:
            print(f"search by meaning: {stats['indexed']} of {stats['total']} entries indexed, "
                  f"best score {stats['best']}, needs {MIN_SCORE}", flush=True)
        rows = s.run("""
            MATCH (e:Entry {user_id: $uid})
            WHERE e.embedding IS NOT NULL AND e.embedding_hash = e.content_hash AND e.embedding_model = $model
            WITH e, vector.similarity.cosine(e.embedding, $vector) AS score
            WHERE score >= $min
            ORDER BY score DESC LIMIT $limit
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            RETURN e.id AS id, e.content AS content, e.created_at AS created_at,
                   coalesce(e.authorship, 'self') AS authorship, e.date_source AS date_source,
                   e.emotional_tone AS emotional_tone, score, collect(c.label)[0..5] AS concepts
            ORDER BY score DESC
        """, uid=uid, vector=vector, min=MIN_SCORE, limit=limit, model=MODEL).data()
    return [r for r in rows if readable(r["content"])]   # vectors made before this check


def start_index_scheduler(driver):
    if not available():
        log.warning("GEMINI_API_KEY is not set: search by meaning is off")
        return None
    from apscheduler.schedulers.background import BackgroundScheduler
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(index_pending, "interval", minutes=2, args=[driver],
                      next_run_time=datetime.now(timezone.utc), max_instances=1, coalesce=True)
    scheduler.start()
    return scheduler
