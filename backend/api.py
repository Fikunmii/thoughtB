"""
api.py — Main FastAPI application for Thought Biography
Registers all routes and contains core entry/graph endpoints.

All routes in one place:
  /health                          — connection check
  /auth/*                          — register, login, refresh, me, logout
  /entries                         — create and list journal entries
  /entries/{id}                    — get, update, delete a single entry
  /graph                           — full graph data for visualization
  /graph/stats                     — node/edge counts
  /concepts                        — list all concepts
  /concepts/{label}                — get a single concept + history
  /search                          — full-text, semantic, concept search
  /dashboard                       — home screen data
  /export                          — JSON, Markdown, graph topology
  /biography/*                     — AI biography generation (streaming)
  /reminders/*                     — reflection prompts, digest, settings
  /shares/*                        — create/revoke share links
  /shared/*                        — public shared graph viewer
  /transcribe                      — Whisper voice transcription

Run with:
  python api.py
  or
  uvicorn api:app --reload --port 8000
"""
from ai_model import CLAUDE_MODEL
from neo4j import GraphDatabase
import os
import uuid
import json
import logging
from datetime import datetime

# Suppress neo4j "property/relationship does not exist" notification spam
logging.getLogger("neo4j.notifications").setLevel(logging.ERROR)

def serialize_dt(val):
    """Convert a Neo4j DateTime (or string) to an ISO string browsers can parse."""
    if val is None:
        return None
    if hasattr(val, "to_native"):  # neo4j.time.DateTime -> datetime (nanoseconds truncated)
        try:
            return val.to_native().isoformat()
        except Exception:
            pass
    import re
    # "2026-06-17T16:13:18.594149000+00:00" -> keep milliseconds only
    return re.sub(r"(\.\d{3})\d+", r"\1", str(val))


from contextlib import asynccontextmanager

from fastapi import FastAPI, BackgroundTasks, Depends, HTTPException, Query, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from neo4j import GraphDatabase
import anthropic
from dotenv import load_dotenv

from identity import register_identity_routes
from ask_self import register_ask_routes
from people import register_people_routes
from later import register_later_routes
from memory import invalidate, register_memory_routes, start_memory_scheduler
from consolidate import apply_aliases, register_consolidation_routes
from fidelity import register_fidelity_routes
from selftest import register_selftest_routes
from style import register_style_routes
from testers import register_tester_routes
from score import register_score_routes
from dates import register_date_routes, start_date_scheduler
from embeddings import public, start_index_scheduler
from evidence import (AUTHORSHIP, DOMAINS, INPUT_MODES, clean_names, content_hash,
                      insert_entry, legacy_sources_filter, own_concept, parse_date,
                      reprocess, reprocess_many, start_retry_scheduler)

from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

# ── Database + AI clients ─────────────────────────────────────────────────────
from config import NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD
from health_routes import create_health_router

driver     = GraphDatabase.driver(
    NEO4J_URI,
    auth=(NEO4J_USER, NEO4J_PASSWORD),
)

claude = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

# ── Import route registrars ───────────────────────────────────────────────────
from auth                  import register_auth_routes, get_current_user, require_subscription
from transcribe            import router as transcribe_router
from search_api            import register_search_routes
from export_api            import register_export_routes
from reminders_sharing_api import register_reminders_sharing_routes

# Biography routes (from biography_api.py — built in earlier session)
try:
    from biography_api import register_biography_routes
    BIOGRAPHY_AVAILABLE = True
except ImportError:
    BIOGRAPHY_AVAILABLE = False
    print("⚠ biography_api.py not found — biography routes disabled")

# ── Startup: create Neo4j indexes ─────────────────────────────────────────────
def setup_indexes():
    with driver.session() as s:
        indexes = [
            "CREATE INDEX entry_hash IF NOT EXISTS FOR (e:Entry) ON (e.user_id, e.content_hash)",
            "CREATE INDEX entry_created   IF NOT EXISTS FOR (e:Entry)   ON (e.created_at)",
            "CREATE INDEX entry_user      IF NOT EXISTS FOR (e:Entry)   ON (e.user_id)",
            "CREATE INDEX concept_label   IF NOT EXISTS FOR (c:Concept) ON (c.label)",
            "CREATE INDEX concept_user    IF NOT EXISTS FOR (c:Concept) ON (c.user_id)",
            "CREATE INDEX person_name     IF NOT EXISTS FOR (p:Person)  ON (p.name)",
            "CREATE FULLTEXT INDEX entry_content IF NOT EXISTS FOR (e:Entry) ON EACH [e.content]",
            # Folder schema indexes - pre-creates labels so Neo4j stops warning about unknown types
            "CREATE INDEX folder_user       IF NOT EXISTS FOR (f:Folder)            ON (f.user_id)",
            "CREATE INDEX folder_id         IF NOT EXISTS FOR (f:Folder)            ON (f.id)",
            "CREATE INDEX suggestion_user   IF NOT EXISTS FOR (fs:FolderSuggestion) ON (fs.user_id)",
            "CREATE INDEX suggestion_status IF NOT EXISTS FOR (fs:FolderSuggestion) ON (fs.status)",
        ]
        for idx in indexes:
            try:
                s.run(idx)
            except Exception:
                pass  # index may already exist

        # Pre-register relationship types so Neo4j does not warn on first-use queries.
        # Creates and immediately deletes dummy nodes to touch the schema.
        try:
            s.run("""
                MERGE (df:Folder {id: '__schema_init__'})
                MERGE (dfs:FolderSuggestion {id: '__schema_init__'})
                MERGE (de:Entry {id: '__schema_init__'})
                ON CREATE SET de.user_id = '__schema_init__'
                MERGE (de)-[:IN_FOLDER]->(df)
                MERGE (de)-[:SUGGESTED_FOR]->(dfs)
                WITH df, dfs, de
                DETACH DELETE df, dfs, de
            """)
        except Exception:
            pass


_start_digest_scheduler = None
_stop_digest_scheduler = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        setup_indexes()
        print("✓ Neo4j indexes ready")
        print("✓ Thought Biography API running")

        try:
            start_retry_scheduler(driver)
            start_index_scheduler(driver)
            start_date_scheduler(driver)
            start_memory_scheduler(driver, claude)
        except Exception as exc:
            print(f"⚠ retry scheduler not started: {exc}")
        if _start_digest_scheduler is not None:
            _start_digest_scheduler()

        yield
    finally:
        try:
            if _stop_digest_scheduler is not None:
                _stop_digest_scheduler()
        finally:
            driver.close()


# ── Sentry ────────────────────────────────────────────────────────────────────
_sentry_dsn = os.getenv("SENTRY_DSN")
def _scrub_tester(event, _hint):
    """Tester requests carry the invite token in their body. Keep it out of error reports."""
    request = event.get("request") or {}
    if "/fidelity/tester" in str(request.get("url", "")):
        request.pop("data", None)
        for frame in (f for v in (event.get("exception") or {}).get("values", [])
                      for f in (v.get("stacktrace") or {}).get("frames", [])):
            frame.pop("vars", None)
    return event


if _sentry_dsn:
    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration

    sentry_sdk.init(
        dsn=_sentry_dsn,
        before_send=_scrub_tester,
        before_send_transaction=_scrub_tester,
        integrations=[FastApiIntegration()],
        traces_sample_rate=0.1,
        environment=os.getenv("ENVIRONMENT", "production"),
    )

# ── PostHog ───────────────────────────────────────────────────────────────────
_posthog_key = os.getenv("POSTHOG_API_KEY")
if _posthog_key:
    import posthog as _posthog

    _posthog.api_key = _posthog_key
    _posthog.host = os.getenv("POSTHOG_HOST", "https://us.i.posthog.com")
else:
    _posthog = None

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Thought Biography API",
    description="Backend for Thought Biography — personal knowledge graph",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
_frontend_url = os.getenv("FRONTEND_URL", "").strip().strip('"').rstrip("/")
_extra_origins = [o.strip() for o in os.getenv("EXTRA_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "https://thoughtbiography.site",
        "https://www.thoughtbiography.site",
        "https://tbfrontend.netlify.app",
        _frontend_url,
        *_extra_origins,
    ],
    allow_origin_regex=r"https://(.*\.up\.railway\.app|.*\.netlify\.app|.*\.thoughtbiography\.site)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Register all route modules ────────────────────────────────────────────────
register_auth_routes(app)
register_search_routes(app)
register_export_routes(app)
register_reminders_sharing_routes(app)

try:
    from digest import (
        register_digest_routes,
        start_digest_scheduler,
        stop_digest_scheduler,
    )
    register_digest_routes(app, driver, claude)
    _start_digest_scheduler = start_digest_scheduler
    _stop_digest_scheduler = stop_digest_scheduler
    print("✓ digest routes registered")
except Exception as e:
    print(f"⚠ digest module not loaded: {e}")

from folders_api import register_folder_routes
register_folder_routes(app)
register_identity_routes(app, driver, claude)
register_ask_routes(app, driver, claude)
register_people_routes(app, driver, claude)
register_later_routes(app, driver)
register_date_routes(app, driver)
register_memory_routes(app, driver)
register_consolidation_routes(app, driver)
register_fidelity_routes(app, driver)
register_selftest_routes(app, driver, claude)
register_style_routes(app, driver, claude)
register_tester_routes(app, driver)
register_score_routes(app, driver)

try:
    from stripe_api import register_stripe_routes
    register_stripe_routes(app)
    print("✓ stripe routes registered")
except Exception as e:
    print(f"⚠ stripe_api not loaded: {e}")

try:
    from limitless_import import register_import_routes
    register_import_routes(app)
    print("✓ limitless import routes registered")
except Exception as e:
    print(f"⚠ limitless_import not loaded: {e}")

try:
    from file_import import register_file_import_routes
    register_file_import_routes(app)
    print("✓ file import routes registered")
except Exception as e:
    print(f"⚠ file_import not loaded: {e}")

if BIOGRAPHY_AVAILABLE:
    register_biography_routes(app)

try:
    from chat_api import register_chat_routes
    register_chat_routes(app)

    from team_api import register_team_routes
    register_team_routes(app)
    print("✓ chat routes registered")
except Exception as e:
    print(f"⚠ chat_api not loaded: {e}")

app.include_router(transcribe_router)

# email_inbound registered below after extract_with_claude / write_extraction_to_graph are defined


app.include_router(create_health_router(driver))


# ─────────────────────────────────────────────────────────────────────────────
# ENTRIES  —  POST /entries  |  GET /entries  |  GET /entries/{id}
#             PUT /entries/{id}  |  DELETE /entries/{id}
# ─────────────────────────────────────────────────────────────────────────────

class Decision(BaseModel):
    chosen:   str
    rejected: str = ""
    why:      str = ""

class CreateEntryRequest(BaseModel):
    content: str = ""
    source:  str = "journal"       # journal | voice | import
    date:    str | None = None     # when it was written, defaults to now
    input_mode:   str | None = None      # typed | voice | mixed
    authorship:   str = "self"           # self | other | mixed
    about:        list[str] = []
    addressed_to: list[str] = []
    domain:       str | None = None
    decision:     Decision | None = None

class UpdateEntryRequest(BaseModel):
    content: str | None = None
    is_indexed: bool | None = None
    title: str | None = None
    pinned: bool | None = None
    archived: bool | None = None
    written_at:   str | None = None
    authorship:   str | None = None
    about:        list[str] | None = None
    addressed_to: list[str] | None = None
    domain:       str | None = None


@app.post("/entries", tags=["entries"])
def create_entry(
    req: CreateEntryRequest,
    current_user: dict = Depends(require_subscription),
):
    """
    Create a new entry and process it through the AI pipeline.
    Returns the entry ID plus the extracted graph data.
    """
    uid        = current_user["user_id"]
    content    = req.content
    extra      = {
        "input_mode":   req.input_mode if req.input_mode in INPUT_MODES else "typed",
        "about":        clean_names(req.about),
        "addressed_to": clean_names(req.addressed_to),
        "domain":       req.domain if req.domain in DOMAINS else None,
    }
    if req.decision:
        d = req.decision
        content = "\n\n".join(part for part in (
            f"I decided: {d.chosen.strip()}",
            d.rejected.strip() and f"I rejected: {d.rejected.strip()}",
            d.why.strip() and f"Why: {d.why.strip()}",
            content.strip(),
        ) if part)
        extra.update(kind="decision", decision_chosen=d.chosen.strip(),
                     decision_rejected=d.rejected.strip(), decision_why=d.why.strip())
    if not content.strip():
        raise HTTPException(status_code=422, detail="Entry cannot be empty")
    if req.date and not parse_date(req.date):
        raise HTTPException(status_code=422, detail="Date must be a valid past date")
    created_at = req.date or datetime.utcnow().isoformat()

    # ── Step 1: Write raw entry to Neo4j ─────────────────────────────────────
    entry_id, _ = insert_entry(
        driver, uid, content, req.source, authorship=req.authorship,
        written_at=created_at, date_source="stated" if req.date else "recorded",
        extra=extra)

    # ── Step 2: Extract structure via Claude ──────────────────────────────────
    extraction = extract_with_claude(content)

    # ── Step 3: Write extracted data to graph ─────────────────────────────────
    write_extraction_to_graph(uid, entry_id, extraction)

    # ── Step 4: Smart folders — auto-assign or queue a suggestion (non-fatal) ──
    try:
        from folders_api import process_entry_for_folders
        concept_labels = [c.get("label", "").strip() for c in extraction.get("concepts", []) if c.get("label")]
        process_entry_for_folders(uid, entry_id, concept_labels)
    except Exception as _fe:
        print(f"[folders] skipped for entry {entry_id}: {_fe}")

    if _posthog:
        try:
            _posthog.capture(uid, "entry_created", {
                "word_count": len(content.split()),
                "concept_count": len(extraction.get("concepts", [])),
            })
        except Exception as _ph:
            print(f"[posthog] capture failed: {_ph}")

    return {
        "id":                entry_id,
        "created_at":        created_at,
        "word_count":        len(content.split()),
        "extraction_failed": bool(extraction.get("failed")),
        "significance_score": extraction.get("significance_score", 0),
        "emotional_tone":    extraction.get("emotional_tone", ""),
        "concepts":          extraction.get("concepts", []),
        "open_question":     extraction.get("open_question"),
        "contradicts_concepts": extraction.get("contradicts_concepts", []),
        "reinforces_concepts":  extraction.get("reinforces_concepts", []),
    }


ENTRY_DATES = ("created_at", "imported_at", "last_attempt_at", "edited_at")


def _query_entries(uid: str, archived: bool, q: str | None, limit: int, offset: int) -> dict:
    """Shared by /entries and /entries/archived. Pinned entries sort first in the active list."""
    needle = (q or "").strip().lower() or None
    order = (
        "ORDER BY e.created_at DESC"
        if archived
        else "ORDER BY coalesce(e.pinned, false) DESC, e.created_at DESC"
    )
    where = """
        WHERE coalesce(e.archived, false) = $archived
          AND (
            $q IS NULL
            OR toLower(coalesce(e.title, ''))   CONTAINS $q
            OR toLower(coalesce(e.content, '')) CONTAINS $q
            OR EXISTS {
                MATCH (e)-[:SURFACES]->(sc:Concept)
                WHERE toLower(sc.label) CONTAINS $q
            }
          )
    """
    with driver.session() as s:
        result = s.run(f"""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {{id: $uid}})
            {where}
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            WITH e, collect(c.label)[0..5] AS concepts
            RETURN e, concepts
            {order}
            SKIP $offset LIMIT $limit
        """, uid=uid, archived=archived, q=needle, offset=offset, limit=limit)

        entries = []
        for r in result:
            e = public(dict(r["e"]))
            content = e.pop("content", None) or ""
            for key in ENTRY_DATES:
                if key in e:
                    e[key] = serialize_dt(e[key])
            e["concepts"]   = r["concepts"]
            e["pinned"]     = bool(e.get("pinned", False))
            e["archived"]   = bool(e.get("archived", False))
            e["excerpt"]    = content[:280]
            entries.append(e)

        total = s.run(f"""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {{id: $uid}})
            {where}
            RETURN count(e) AS n
        """, uid=uid, archived=archived, q=needle).single()["n"]

    return {"entries": entries, "total": total, "offset": offset, "limit": limit, "q": needle}


@app.get("/entries", tags=["entries"])
def list_entries(
    limit:  int = Query(20, ge=1, le=100),
    offset: int = Query(0,  ge=0),
    q: str | None = Query(None, max_length=200),
    current_user: dict = Depends(get_current_user),
):
    return _query_entries(current_user["user_id"], False, q, limit, offset)


@app.get("/entries/archived", tags=["entries"])
def list_archived_entries(
    limit:  int = Query(50, ge=1, le=100),
    offset: int = Query(0,  ge=0),
    q: str | None = Query(None, max_length=200),
    current_user: dict = Depends(get_current_user),
):
    return _query_entries(current_user["user_id"], True, q, limit, offset)


class BulkAuthorship(BaseModel):
    source:     str   # file | limitless | forwarded
    authorship: str   # self | other | mixed


@app.get("/authorship/imports", tags=["entries"])
def imported_authorship(current_user: dict = Depends(get_current_user)):
    uid = current_user["user_id"]
    out = []
    with driver.session() as s:
        for source in ("file", "limitless", "forwarded"):
            rows = s.run(f"""
                MATCH (e:Entry {{user_id: $uid}}) WHERE {legacy_sources_filter(source)}
                RETURN coalesce(e.authorship, 'self') AS authorship, count(e) AS n
            """, uid=uid).data()
            if rows:
                out.append({"source": source, "counts": {r["authorship"]: r["n"] for r in rows}})
    return out


@app.post("/authorship/imports", tags=["entries"])
def set_imported_authorship(req: BulkAuthorship, background: BackgroundTasks,
                            current_user: dict = Depends(require_subscription)):
    if req.authorship not in AUTHORSHIP or req.source not in ("file", "limitless", "forwarded"):
        raise HTTPException(status_code=422, detail="Unknown source or authorship")
    uid = current_user["user_id"]
    with driver.session() as s:
        ids = [r["id"] for r in s.run(f"""
            MATCH (e:Entry {{user_id: $uid}})
            WHERE {legacy_sources_filter(req.source)} AND coalesce(e.authorship, 'self') <> $authorship
            SET e.authorship = $authorship, e.extraction_status = 'pending',
                e.extraction_attempts = 0, e.last_attempt_at = datetime()
            RETURN e.id AS id
        """, uid=uid, authorship=req.authorship)]
        invalidate(s, uid, ids)
    if ids:
        background.add_task(reprocess_many, driver, uid, ids)
    return {"updated": len(ids)}


@app.get("/entries/{entry_id}", tags=["entries"])
def get_entry(
    entry_id: str,
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    with driver.session() as s:
        result = s.run("""
            MATCH (e:Entry {id: $id})-[:BELONGS_TO]->(:User {id: $uid})
            OPTIONAL MATCH (e)-[r:SURFACES]->(c:Concept)
            RETURN e, collect({label: c.label, weight: r.weight}) AS concepts
        """, id=entry_id, uid=uid).single()

    if not result:
        raise HTTPException(status_code=404, detail="Entry not found")

    e = public(dict(result["e"]))
    for key in ENTRY_DATES:
        if key in e:
            e[key] = serialize_dt(e[key])
    e["concepts"]   = result["concepts"]
    return e


@app.put("/entries/{entry_id}", tags=["entries"])
@app.patch("/entries/{entry_id}", tags=["entries"])
def update_entry(
    entry_id: str,
    req: UpdateEntryRequest,
    background: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    props = {k: v for k, v in req.dict().items() if v is not None}

    # Organising your own entries (pin / archive) is never paywalled, matching delete.
    # Editing content, title or indexing still requires an active subscription.
    if set(props) - {"pinned", "archived"}:
        require_subscription(current_user)

    if "title" in props:
        props["title"] = props["title"].strip()
        if not props["title"]:
            raise HTTPException(status_code=422, detail="Title cannot be empty")
        if len(props["title"]) > 80:
            raise HTTPException(status_code=422, detail="Title must be 80 characters or fewer")

    written_at = props.pop("written_at", None)
    if written_at is not None and not parse_date(written_at):
        raise HTTPException(status_code=422, detail="Date must be a valid past date")
    if "authorship" in props and props["authorship"] not in AUTHORSHIP:
        raise HTTPException(status_code=422, detail="authorship must be self, other or mixed")
    if props.get("domain") and props["domain"] not in DOMAINS:
        raise HTTPException(status_code=422, detail="Unknown domain")
    for key in ("about", "addressed_to"):
        if key in props:
            props[key] = clean_names(props[key])
    content = props.pop("content", None)
    if content is not None and not content.strip():
        raise HTTPException(status_code=422, detail="Entry cannot be empty")

    with driver.session() as s:
        current = s.run("""
            MATCH (e:Entry {id: $id})-[:BELONGS_TO]->(:User {id: $uid})
            RETURN e.content AS content, coalesce(e.authorship, 'self') AS authorship
        """, id=entry_id, uid=uid).single()
        if not current:
            raise HTTPException(status_code=404, detail="Entry not found")

        edited = content is not None and content != current["content"]
        if edited:
            # The earlier text is kept, never overwritten
            s.run("""
                MATCH (e:Entry {id: $id, user_id: $uid})
                CREATE (e)-[:HAS_VERSION]->(:EntryVersion {
                    id: $vid, user_id: $uid, content: e.content, replaced_at: datetime()})
                SET e.content = $content, e.content_hash = $hash,
                    e.word_count = $words, e.edited_at = datetime(),
                    e.extraction_status = 'pending', e.extraction_attempts = 0
            """, id=entry_id, uid=uid, vid=str(uuid.uuid4()), content=content,
                 hash=content_hash(content), words=len(content.split()))
        s.run("MATCH (e:Entry {id: $id, user_id: $uid}) SET e += $props",
              id=entry_id, uid=uid, props=props)
        if written_at is not None:
            s.run("""
                MATCH (e:Entry {id: $id, user_id: $uid})
                SET e.created_at = datetime($when), e.date_source = 'stated'
            """, id=entry_id, uid=uid, when=parse_date(written_at))

    changed_author = props.get("authorship") not in (None, current["authorship"])
    if edited or changed_author or written_at is not None:
        with driver.session() as s:
            invalidate(s, uid, [entry_id])
    if edited or changed_author or written_at is not None:
        background.add_task(reprocess, driver, uid, entry_id)
    return {"status": "updated", "reprocessing": bool(edited or changed_author or written_at)}


@app.get("/entries/{entry_id}/versions", tags=["entries"])
def entry_versions(entry_id: str, current_user: dict = Depends(get_current_user)):
    with driver.session() as s:
        rows = s.run("""
            MATCH (e:Entry {id: $id, user_id: $uid})-[:HAS_VERSION]->(v:EntryVersion)
            RETURN v.content AS content, v.replaced_at AS replaced_at
            ORDER BY v.replaced_at DESC
        """, id=entry_id, uid=current_user["user_id"])
        return [{"content": r["content"], "replaced_at": serialize_dt(r["replaced_at"])} for r in rows]


@app.post("/entries/{entry_id}/reprocess", tags=["entries"])
def retry_entry(entry_id: str, background: BackgroundTasks,
                current_user: dict = Depends(require_subscription)):
    uid = current_user["user_id"]
    with driver.session() as s:
        if not s.run("MATCH (e:Entry {id: $id, user_id: $uid}) RETURN 1", id=entry_id, uid=uid).single():
            raise HTTPException(status_code=404, detail="Entry not found")
    background.add_task(reprocess, driver, uid, entry_id)
    return {"status": "queued"}


@app.delete("/entries/{entry_id}", tags=["entries"])
def delete_entry(
    entry_id: str,
    current_user: dict = Depends(get_current_user),
):
    from cleanup import remove_entries
    remove_entries(driver, current_user["user_id"], [entry_id])
    return {"status": "deleted"}


# ─────────────────────────────────────────────────────────────────────────────
# GRAPH  —  GET /graph  |  GET /graph/stats
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/graph", tags=["graph"])
def get_graph(current_user: dict = Depends(get_current_user)):
    """
    Returns all nodes and edges shaped for D3 force simulation.
    Used by ThoughtGraph.jsx and TemporalPlayback.jsx.
    """
    uid = current_user["user_id"]
    with driver.session() as s:

        # Nodes: concepts (primary), also people/sources if any
        nodes_r = s.run("""
            MATCH (n:Concept {user_id: $uid})
            WHERE """ + own_concept("n") + """
            RETURN
                n.id             AS id,
                n.label          AS label,
                'Concept'        AS type,
                coalesce(n.entry_count, 1)     AS frequency,
                coalesce(n.entry_count, 1)     AS entry_count,
                coalesce(n.stability_score, 1) AS stability,
                coalesce(n.stability_score, 1) AS stability_score,
                coalesce(n.is_core, false)      AS is_core,
                n.first_seen     AS first_seen
        """, uid=uid)

        nodes = []
        for r in nodes_r:
            node = dict(r)
            node["first_seen"] = serialize_dt(node.get("first_seen"))
            nodes.append(node)

        # Edges — filter by user_id on concepts, use label for D3 matching
        edges_r = s.run("""
            MATCH (a:Concept {user_id: $uid})-[r:REINFORCES|CONTRADICTS|EVOLVED_INTO]->(b:Concept {user_id: $uid})
            WHERE NOT coalesce(r.resolved, false) AND a.label <> b.label AND coalesce(r.status,'unreviewed') <> 'rejected'
              AND """ + own_concept("a") + " AND " + own_concept("b") + """
            RETURN
                a.label AS source,
                b.label AS target,
                type(r) AS type,
                coalesce(r.strength, r.tension_score, r.shift_magnitude, r.weight, 1.0) AS weight,
                coalesce(r.status, 'unreviewed') AS status,
                coalesce(r.confidence, r.tension_score) AS confidence,
                size(coalesce(r.evidence_entry_ids, [])) AS evidence_count,
                r.first_observed AS first_observed
        """, uid=uid)

        node_labels = {n["label"] for n in nodes}
        edges = []
        for r in edges_r:
            edge = dict(r)
            edge["first_observed"] = serialize_dt(edge.get("first_observed"))
            if edge["source"] in node_labels and edge["target"] in node_labels:
                edges.append(edge)

        tensions     = sum(1 for e in edges if e["type"] == "CONTRADICTS")
        reinforcing  = sum(1 for e in edges if e["type"] == "REINFORCES")

        entry_count_r = s.run(
            "MATCH (e:Entry {user_id: $uid}) RETURN count(e) AS n", uid=uid
        ).single()
        entry_count = entry_count_r["n"] if entry_count_r else 0

    return {
        "nodes": nodes,
        "edges": edges,
        "stats": {
            "concepts":       len(nodes),
            "entries":        entry_count,
            "contradictions": tensions,
            "reinforcing":    reinforcing,
        }
    }


@app.post("/contradictions/resolve", tags=["graph"])
def resolve_contradiction(
    body: dict,
    current_user: dict = Depends(require_subscription)
):
    uid = current_user["user_id"]
    ca  = body.get("concept_a", "")
    cb  = body.get("concept_b", "")
    note = body.get("resolution_note", "")
    with driver.session() as s:
        s.run("""
            MATCH (a:Concept {label: $ca, user_id: $uid})-[r:CONTRADICTS]->(b:Concept {label: $cb, user_id: $uid})
            SET r.resolved = true,
                r.resolved_at = datetime(),
                r.resolution_note = $note
        """, ca=ca, cb=cb, uid=uid, note=note)
        # Also try reverse direction
        s.run("""
            MATCH (a:Concept {label: $cb, user_id: $uid})-[r:CONTRADICTS]->(b:Concept {label: $ca, user_id: $uid})
            SET r.resolved = true,
                r.resolved_at = datetime(),
                r.resolution_note = $note
        """, ca=ca, cb=cb, uid=uid, note=note)
    if _posthog:
        try:
            _posthog.capture(uid, "contradiction_resolved", {
                "pair": f"{ca}|{cb}",
                "note_length": len(note),
            })
        except Exception as _ph:
            print(f"[posthog] capture failed: {_ph}")
    return {"status": "resolved", "concept_a": ca, "concept_b": cb}


@app.post("/relationships/review", tags=["graph"])
def review_relationship(body: dict, current_user: dict = Depends(require_subscription)):
    """Confirm or reject an AI-inferred CONTRADICTS/REINFORCES edge. Rejected edges are hidden everywhere."""
    uid = current_user["user_id"]
    a, b = body.get("concept_a", ""), body.get("concept_b", "")
    typ = str(body.get("type", "")).upper()
    status = body.get("status", "")
    if typ not in REL_TYPES or status not in ("confirmed", "rejected", "unreviewed"):
        raise HTTPException(status_code=400, detail="type must be CONTRADICTS|REINFORCES; status confirmed|rejected|unreviewed")
    with driver.session() as s:
        n = s.run(f"""
            MATCH (a:Concept {{label: $a, user_id: $uid}})-[r:{typ}]-(b:Concept {{label: $b, user_id: $uid}})
            SET r.status = $status, r.reviewed_at = datetime()
            RETURN count(r) AS n
        """, a=a, b=b, uid=uid, status=status).single()["n"]
    if n == 0:
        raise HTTPException(status_code=404, detail="Relationship not found")
    return {"status": status, "concept_a": a, "concept_b": b, "type": typ}


@app.get("/relationships/evidence", tags=["graph"])
def relationship_evidence(concept_a: str, concept_b: str, type: str,
                          current_user: dict = Depends(require_subscription)):
    """The entries and quotes that justify one relationship."""
    uid = current_user["user_id"]
    typ = type.upper()
    if typ not in REL_TYPES:
        raise HTTPException(status_code=400, detail="invalid type")
    with driver.session() as s:
        rec = s.run(f"""
            MATCH (a:Concept {{label: $a, user_id: $uid}})-[r:{typ}]-(b:Concept {{label: $b, user_id: $uid}})
            RETURN coalesce(r.status,'unreviewed') AS status, r.confidence AS confidence,
                   coalesce(r.evidence_entry_ids, []) AS ids, coalesce(r.evidence_quotes, []) AS quotes
            LIMIT 1
        """, a=concept_a, b=concept_b, uid=uid).single()
        if not rec:
            raise HTTPException(status_code=404, detail="Relationship not found")
        dates = {r["id"]: r["created_at"] for r in s.run(
            "MATCH (e:Entry {user_id: $uid}) WHERE e.id IN $ids RETURN e.id AS id, e.created_at AS created_at",
            uid=uid, ids=rec["ids"])}
    evidence = [{
        "entry_id": eid,
        "quote": rec["quotes"][i] if i < len(rec["quotes"]) else "",
        "created_at": serialize_dt(dates.get(eid)) if dates.get(eid) else None,
    } for i, eid in enumerate(rec["ids"])]
    return {"status": rec["status"], "confidence": rec["confidence"], "evidence": evidence}


@app.post("/contradictions/analyze", tags=["graph"])
def analyze_contradiction(
    body: dict,
    current_user: dict = Depends(require_subscription)
):
    """Use Claude to explain why two concepts contradict and suggest resolution paths."""
    uid = current_user["user_id"]
    ca  = body.get("concept_a", "")
    cb  = body.get("concept_b", "")

    # Fetch journal entries that surface both concepts
    with driver.session() as s:
        rows = s.run("""
            MATCH (e:Entry {user_id: $uid})-[:SURFACES]->(c:Concept {user_id: $uid})
            WHERE c.label IN [$ca, $cb]
            WITH e, collect(c.label) AS concepts
            WHERE size(concepts) >= 1
            RETURN e.content AS content, concepts
            ORDER BY e.created_at DESC LIMIT 6
        """, uid=uid, ca=ca, cb=cb).data()

    # Build context from real entries
    context_lines = []
    for r in rows:
        snippet = (r["content"] or "")[:300]
        context_lines.append(f"[{', '.join(r['concepts'])}] {snippet}")
    context = "\n\n".join(context_lines) if context_lines else "No journal entries found yet."

    prompt = f"""You are analyzing a person's philosophical journal. Two concepts appear to be in tension:

CONCEPT A: {ca}
CONCEPT B: {cb}

RELEVANT JOURNAL EXCERPTS:
{context}

Respond in this exact JSON format, no markdown:
{{
  "why_contradiction": "2-3 sentences explaining why these two beliefs are in tension based on the journal excerpts above. Be specific and personal, not generic.",
  "resolution_paths": [
    {{
      "title": "Short title (4-6 words)",
      "description": "1-2 sentences describing this resolution path concretely."
    }},
    {{
      "title": "Short title (4-6 words)",
      "description": "1-2 sentences describing this resolution path concretely."
    }},
    {{
      "title": "Short title (4-6 words)",
      "description": "1-2 sentences describing this resolution path concretely."
    }}
  ]
}}"""

    resp = claude.messages.create(
        model=CLAUDE_MODEL,
        max_tokens=600,
        messages=[{"role": "user", "content": prompt}],
    )
    import json, re
    raw = resp.content[0].text.strip()
    raw = re.sub(r"^```json|^```|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    analysis = json.loads(raw)
    return analysis


@app.get("/graph/stats", tags=["graph"])
def get_graph_stats(current_user: dict = Depends(get_current_user)):
    uid = current_user["user_id"]
    with driver.session() as s:
        stats = {}
        queries = {
            "entries":        "MATCH (e:Entry)-[:BELONGS_TO]->(:User {id:$uid}) RETURN count(e) AS n",
            "concepts":       "MATCH (c:Concept)-[:BELONGS_TO]->(:User {id:$uid}) WHERE " + own_concept("c") + " RETURN count(c) AS n",
            "contradictions": "MATCH ()-[r:CONTRADICTS {user_id:$uid}]->() WHERE coalesce(r.status,'unreviewed') <> 'rejected' RETURN count(r) AS n",
            "resolved":       "MATCH ()-[r:CONTRADICTS {user_id:$uid, resolved:true}]->() RETURN count(r) AS n",
            "influences":     "MATCH (p)-[:INTRODUCED|CATALYZED]->(:Concept {user_id:$uid}) RETURN count(DISTINCT p) AS n",
        }
        for key, q in queries.items():
            result = s.run(q, uid=uid).single()
            stats[key] = result["n"] if result else 0
    return stats


# ─────────────────────────────────────────────────────────────────────────────
# CONCEPTS  —  GET /concepts  |  GET /concepts/{label}
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/concepts", tags=["concepts"])
def list_concepts(
    core_only: bool = False,
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    with driver.session() as s:
        where = "AND c.is_core = true" if core_only else ""
        result = s.run(f"""
            MATCH (c:Concept)-[:BELONGS_TO]->(:User {{id: $uid}})
            WHERE {own_concept("c")} {where}
            OPTIONAL MATCH (e:Entry)-[r:SURFACES]->(c)
            WITH c, count(e) AS entry_count,
                 collect(CASE WHEN e IS NOT NULL THEN {{date: toString(e.created_at), score: r.weight}} ELSE null END) AS raw_points
            RETURN c, entry_count, raw_points ORDER BY c.frequency DESC
        """, uid=uid)
        concepts = []
        for r in result:
            c = dict(r["c"])
            c["first_seen"] = serialize_dt(c.get("first_seen"))
            c["last_seen"]  = serialize_dt(c.get("last_seen"))
            c["entry_count"] = r["entry_count"]
            points = [p for p in (r["raw_points"] or []) if p and p.get("date")]
            points.sort(key=lambda p: p["date"])
            c["drift_points"] = points or None
            concepts.append(c)
    return {"concepts": concepts}


@app.get("/concepts/{label}/drift", tags=["concepts"])
def get_concept_drift(
    label: str,
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    with driver.session() as s:
        result = s.run("""
            MATCH (c:Concept {label: $label})-[:BELONGS_TO]->(:User {id: $uid})
            OPTIONAL MATCH (e:Entry)-[r:SURFACES]->(c)
            WITH c, collect(CASE WHEN e IS NOT NULL THEN {date: toString(e.created_at), score: r.weight} ELSE null END) AS raw_points
            RETURN c, raw_points
        """, label=label, uid=uid).single()

        if not result:
            raise HTTPException(status_code=404, detail="Concept not found")

        concept = dict(result["c"])
        points = [p for p in (result["raw_points"] or []) if p and p.get("date")]
        points.sort(key=lambda p: p["date"])

        direction = concept.get("drift_direction") or "unassessed"
        narrative = concept.get("drift_narrative") or (
            "Not assessed yet. Drift is judged once a concept appears in at least 3 entries.")

    return {
        "concept": label,
        "points": points,
        "overall_direction": direction,
        "narrative": narrative,
        "inflection_points": json.loads(concept.get("drift_inflections") or "[]"),
    }


@app.get("/concepts/{label}", tags=["concepts"])
def get_concept(
    label: str,
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]
    with driver.session() as s:
        # Concept node
        result = s.run("""
            MATCH (c:Concept {label: $label})-[:BELONGS_TO]->(:User {id: $uid})
            RETURN c
        """, label=label, uid=uid).single()

        if not result:
            raise HTTPException(status_code=404, detail="Concept not found")

        concept = dict(result["c"])
        concept["first_seen"] = serialize_dt(concept.get("first_seen"))
        concept["last_seen"]  = serialize_dt(concept.get("last_seen"))

        # Definition history (drift snapshots)
        snapshots_r = s.run("""
            MATCH (c:Concept {label: $label})-[d:HAD_DEFINITION]->(c)
            WHERE c.user_id = $uid
            RETURN d.at AS at, d.definition AS definition,
                   d.stability AS stability
            ORDER BY d.at
        """, label=label, uid=uid)
        concept["definition_history"] = [
            {"at": str(r["at"]), "definition": r["definition"], "stability": r["stability"]}
            for r in snapshots_r
        ]

        # Connected concepts (same edge types and filters as /graph)
        related_r = s.run("""
            MATCH (c:Concept {label: $label, user_id: $uid})-[r:REINFORCES|CONTRADICTS|EVOLVED_INTO]-(other:Concept {user_id: $uid})
            WHERE NOT coalesce(r.resolved, false) AND other.label <> c.label AND coalesce(r.status,'unreviewed') <> 'rejected'
            RETURN other.label AS label, type(r) AS relationship,
                   coalesce(r.strength, r.tension_score, r.shift_magnitude, r.weight, 1.0) AS weight
            ORDER BY weight DESC
            LIMIT 10
        """, label=label, uid=uid)
        concept["connected_concepts"] = [dict(r) for r in related_r]
        concept["related"] = concept["connected_concepts"]  # deprecated alias

        # Influences: people/sources that introduced or catalyzed this concept
        infl_r = s.run("""
            MATCH (p)-[:INTRODUCED|CATALYZED]->(c:Concept {label: $label, user_id: $uid})
            WHERE (p:Person OR p:Source) AND (p.user_id = $uid OR p.user_id IS NULL)
            RETURN DISTINCT coalesce(p.name, p.title) AS name,
                   labels(p)[0] AS type,
                   coalesce(p.influence_weight, 0.0) AS weight
            ORDER BY weight DESC
            LIMIT 10
        """, label=label, uid=uid)
        concept["influences"] = [dict(r) for r in infl_r if r["name"]]

        # Source entries
        entries_r = s.run("""
            MATCH (e:Entry)-[s:SURFACES]->(c:Concept {label: $label})
            WHERE e.user_id = $uid
            RETURN e.id AS id, e.created_at AS date,
                   substring(e.content, 0, 200) AS excerpt,
                   s.weight AS weight
            ORDER BY e.created_at DESC LIMIT 5
        """, label=label, uid=uid)
        concept["entries"] = [
            {"id": r["id"], "date": str(r["date"]), "excerpt": r["excerpt"], "weight": r["weight"]}
            for r in entries_r
        ]

    return concept


# ─────────────────────────────────────────────────────────────────────────────
# INFLUENCE TREES  —  GET /influence-trees
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/influence-trees", tags=["graph"])
def get_influence_trees(current_user: dict = Depends(get_current_user)):
    uid = current_user["user_id"]
    with driver.session() as s:
        # Primary: Person/Source nodes with INTRODUCED/CATALYZED edges (new data)
        result = s.run("""
            MATCH (p)-[:INTRODUCED|CATALYZED]->(c:Concept)
            WHERE p.user_id = $uid OR c.user_id = $uid
            WITH p, collect(DISTINCT {
                id:    coalesce(c.id, c.label),
                label: c.label,
                weight: coalesce(p.influence_weight, 0.5)
            }) AS concepts
            RETURN
                coalesce(p.id, p.name, p.title) AS id,
                coalesce(p.name, p.title)        AS name,
                labels(p)[0]                     AS type,
                coalesce(p.influence_weight, size(concepts) * 0.1) AS impact_score,
                coalesce(p.first_mentioned, p.consumed_at) AS first_mentioned,
                concepts
            ORDER BY impact_score DESC
        """, uid=uid)

        influences = []
        seen = set()
        for r in result:
            inf = dict(r)
            inf["first_mentioned"] = str(inf.get("first_mentioned") or "")
            inf["impact_score"]    = float(inf.get("impact_score") or 0.5)
            key = inf.get("name") or inf.get("id")
            if key and key not in seen:
                seen.add(key)
                influences.append(inf)

        # People and sources mentioned but not tied to a specific concept
        result2 = s.run("""
            MATCH (e:Entry {user_id: $uid})-[:MENTIONS]->(p:Person)
            WITH p, count(DISTINCT e) AS mention_count
            OPTIONAL MATCH (e2:Entry {user_id: $uid})-[:MENTIONS]->(p)
            WITH p, mention_count
            RETURN
                coalesce(p.id, p.name) AS id,
                p.name                 AS name,
                'Person'               AS type,
                mention_count * 0.2    AS impact_score,
                p.first_mentioned      AS first_mentioned,
                []                     AS concepts
            ORDER BY mention_count DESC
        """, uid=uid)
        for r in result2:
            if r["name"] in seen:
                continue
            inf = dict(r)
            inf["first_mentioned"] = str(inf.get("first_mentioned") or "")
            inf["impact_score"]    = float(inf.get("impact_score") or 0.1)
            influences.append(inf)

        result3 = s.run("""
            MATCH (e:Entry {user_id: $uid})-[:REFERENCES]->(s:Source)
            WITH s, count(DISTINCT e) AS ref_count
            RETURN
                coalesce(s.id, s.title) AS id,
                s.title                 AS name,
                'Book'                  AS type,
                ref_count * 0.2         AS impact_score,
                s.consumed_at           AS first_mentioned,
                []                      AS concepts
            ORDER BY ref_count DESC
        """, uid=uid)
        for r in result3:
            if r["name"] in seen:
                continue
            inf = dict(r)
            inf["first_mentioned"] = str(inf.get("first_mentioned") or "")
            inf["impact_score"]    = float(inf.get("impact_score") or 0.1)
            influences.append(inf)

    return {"influences": influences}


# ─────────────────────────────────────────────────────────────────────────────
# TEMPORAL DATA  —  GET /temporal-data
# Used by TemporalPlayback.jsx
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/temporal-data", tags=["graph"])
def get_temporal_data(current_user: dict = Depends(get_current_user)):
    uid = current_user["user_id"]
    with driver.session() as s:
        nodes_r = s.run("""
            MATCH (n {user_id: $uid})
            WHERE (n:Concept OR n:Person OR n:Source)
              AND (NOT n:Concept OR """ + own_concept("n") + """)
            RETURN
                n.id       AS id,
                coalesce(n.label, n.name, n.title) AS label,
                labels(n)[0] AS type,
                coalesce(n.frequency, 1) AS frequency,
                toString(coalesce(n.first_seen, n.first_mentioned, n.consumed_at, datetime())) AS first_seen
        """, uid=uid)
        nodes = [dict(r) for r in nodes_r]

        edges_r = s.run("""
            MATCH (a)-[r]->(b)
            WHERE r.user_id = $uid
              AND type(r) IN ['REINFORCES','CONTRADICTS','EVOLVED_INTO','INTRODUCED','CATALYZED']
              AND coalesce(r.status,'unreviewed') <> 'rejected'
              AND (NOT a:Concept OR """ + own_concept("a") + """)
              AND (NOT b:Concept OR """ + own_concept("b") + """)
            RETURN
                a.id AS source, b.id AS target,
                type(r) AS type,
                toString(coalesce(r.first_observed, r.at, datetime())) AS first_observed
        """, uid=uid)
        edges = [dict(r) for r in edges_r]

    all_dates = sorted(set(
        [n["first_seen"] for n in nodes if n.get("first_seen")] +
        [e["first_observed"] for e in edges if e.get("first_observed")]
    ))

    return {"nodes": nodes, "edges": edges, "all_dates": all_dates}


# ─────────────────────────────────────────────────────────────────────────────
# AI EXTRACTION  (used internally by create_entry)
# ─────────────────────────────────────────────────────────────────────────────

EXTRACTION_PROMPT = """You are a philosophical analyst reading a journal entry.
Extract structured data and return ONLY valid JSON — no preamble, no markdown.

Return this exact shape:
{
  "significance_score": 0.0-1.0,
  "emotional_tone": "searching|resolved|ambivalent|certain|grieving|joyful|anxious|curious",
  "concepts": [
    {
      "label": "ConceptName",
      "weight": 0.0-1.0,
      "context_snippet": "the sentence where it appeared",
      "is_new_definition": true|false,
      "definition_note": "brief description of how this concept is framed"
    }
  ],
  "people_mentioned": ["Name1", "Name2"],
  "sources_referenced": ["Book/Article Title"],
  "relationships": [
    {
      "from": "ConceptA",
      "to": "ConceptB",
      "type": "CONTRADICTS|REINFORCES",
      "quote": "an exact, verbatim sentence or fragment copied from the entry that shows this relationship",
      "confidence": 0.0-1.0
    }
  ],
  "open_question": "a single question the entry raises but doesn't answer, or null",
  "life_context_hint": "a short label for the life period, or null"
}

Rules for "relationships":
- "from" and "to" MUST each exactly match a "label" in your "concepts" list, and must differ.
- Only include a relationship the entry itself shows. Do not infer from general knowledge.
- "quote" must be copied word for word from the entry. If you cannot quote it, omit the relationship.
- CONTRADICTS = the author expresses two beliefs/values that pull against each other. REINFORCES = one supports the other.
- "confidence": how clearly the entry shows it (0.9 explicit, 0.5 implied, below 0.4 do not include).
- Return an empty list if there are none."""


def extract_with_claude(content: str) -> dict:
    try:
        response = claude.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=1800,
            system=EXTRACTION_PROMPT,
            messages=[{"role": "user", "content": content}],
        )
        text = response.content[0].text.strip()
        print(f"CLAUDE RAW RESPONSE: {text[:500]}")
        # Strip markdown fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        return json.loads(text)
    except Exception as e:
        import traceback
        print(f"Extraction error: {e}")
        traceback.print_exc()
        return {
            "failed": True,
            "significance_score": 0.5,
            "emotional_tone": "searching",
            "concepts": [],
            "people_mentioned": [],
            "sources_referenced": [],
            "relationships": [],
            "open_question": None,
            "life_context_hint": None,
        }


REL_TYPES = {"CONTRADICTS", "REINFORCES"}
UNVERIFIED_QUOTE_CAP = 0.4


def _norm(t: str) -> str:
    return " ".join((t or "").lower().split())


def clean_relationships(extraction: dict, entry_text: str) -> list:
    """Validate model-proposed relationships against the extracted concepts and the entry text."""
    canon = {}
    for c in extraction.get("concepts", []):
        lab = (c.get("label") or "").strip()
        if lab:
            canon[lab.lower()] = lab
    text = _norm(entry_text)
    out, seen = [], set()
    for r in extraction.get("relationships") or []:
        if not isinstance(r, dict):
            continue
        a = canon.get(str(r.get("from", "")).strip().lower())
        b = canon.get(str(r.get("to", "")).strip().lower())
        typ = str(r.get("type", "")).strip().upper()
        if not a or not b or a == b or typ not in REL_TYPES:
            continue
        try:
            conf = max(0.0, min(1.0, float(r.get("confidence", 0.5))))
        except (TypeError, ValueError):
            conf = 0.5
        quote = str(r.get("quote") or "").strip()
        if quote and _norm(quote) in text:
            verified = True
        else:
            verified, quote = False, ""
            conf = min(conf, UNVERIFIED_QUOTE_CAP)
        key = (typ, *sorted([a, b]))
        if key in seen:
            continue
        seen.add(key)
        out.append({"from": a, "to": b, "type": typ, "quote": quote[:400], "confidence": conf})
    return out


def upsert_relationship(s, uid: str, entry_id: str, rel: dict, when: str):
    """Create or update one CONTRADICTS/REINFORCES edge, appending this entry as evidence."""
    typ = rel["type"]  # validated against REL_TYPES, safe to interpolate
    found = s.run(f"""
        MATCH (a:Concept {{label: $a, user_id: $uid}})-[r:{typ}]-(b:Concept {{label: $b, user_id: $uid}})
        RETURN elementId(r) AS rid LIMIT 1
    """, a=rel["from"], b=rel["to"], uid=uid).single()
    if found:
        rid = found["rid"]
    else:
        lo, hi = sorted([rel["from"], rel["to"]])
        created = s.run(f"""
            MATCH (a:Concept {{label: $lo, user_id: $uid}})
            MATCH (b:Concept {{label: $hi, user_id: $uid}})
            CREATE (a)-[r:{typ} {{
                user_id: $uid, first_observed: datetime($when), status: 'unreviewed',
                confidence: 0.0, resolved: false,
                evidence_entry_ids: [], evidence_quotes: []
            }}]->(b)
            RETURN elementId(r) AS rid
        """, lo=lo, hi=hi, uid=uid, when=when).single()
        if not created:
            return
        rid = created["rid"]
    s.run("""
        MATCH ()-[r]->() WHERE elementId(r) = $rid
        WITH r, coalesce(r.evidence_entry_ids, []) AS ids
        SET r.confidence = CASE WHEN $conf > coalesce(r.confidence, 0.0) THEN $conf ELSE coalesce(r.confidence, 0.0) END,
            r.status = coalesce(r.status, 'unreviewed'),
            r.previous_score = r.tension_score, r.last_updated = datetime()
        FOREACH (_ IN CASE WHEN $eid IN ids THEN [] ELSE [1] END |
            SET r.evidence_entry_ids = ids + $eid,
                r.evidence_quotes = coalesce(r.evidence_quotes, []) + $quote)
        SET r.strength = r.confidence, r.tension_score = r.confidence
    """, rid=rid, conf=rel["confidence"], eid=entry_id, quote=rel["quote"])


def write_extraction_to_graph(user_id: str, entry_id: str, extraction: dict):
    """Write all Claude-extracted data into Neo4j."""
    with driver.session() as s:
        dated = s.run("MATCH (e:Entry {id: $id}) RETURN toString(e.created_at) AS at", id=entry_id).single()
        when = (dated and dated["at"]) or datetime.utcnow().isoformat()

        if extraction.get("failed"):
            s.run("MATCH (e:Entry {id: $id}) SET e.is_indexed = false, e.extraction_failed = true, "
                  "e.extraction_status = 'failed', e.extraction_attempts = coalesce(e.extraction_attempts, 0) + 1, "
                  "e.extraction_model = $model", id=entry_id, model=CLAUDE_MODEL)
            return

        # Update entry with extracted metadata
        s.run("""
            MATCH (e:Entry {id: $id})
            SET e.significance_score = $sig,
                e.emotional_tone     = $tone,
                e.open_question      = $oq,
                e.is_indexed         = true,
                e.extraction_failed  = false,
                e.extraction_status  = 'done'
        """, id=entry_id,
             sig=extraction.get("significance_score", 0.5),
             tone=extraction.get("emotional_tone", ""),
             oq=extraction.get("open_question"))

        apply_aliases(s, user_id, extraction)   # concepts the user merged

        # Create/update concept nodes and SURFACES edges
        for concept in extraction.get("concepts", []):
            label = concept.get("label", "").strip()
            if not label:
                continue

            s.run("""
                MERGE (c:Concept {label: $label, user_id: $uid})
                ON CREATE SET
                    c.id              = $cid,
                    c.first_seen      = datetime($when),
                    c.last_seen       = datetime($when),
                    c.frequency       = 1,
                    c.is_core         = false,
                    c.user_id         = $uid
                ON MATCH SET
                    c.frequency     = coalesce(c.frequency, 0) + 1,
                    c.previous_seen = c.last_seen,
                    c.first_seen    = CASE WHEN c.first_seen IS NULL OR datetime($when) < c.first_seen THEN datetime($when) ELSE c.first_seen END,
                    c.last_seen     = CASE WHEN c.last_seen IS NULL OR datetime($when) > c.last_seen THEN datetime($when) ELSE c.last_seen END
                WITH c
                MATCH (u:User {id: $uid})
                MERGE (c)-[:BELONGS_TO]->(u)
            """, label=label, uid=user_id, cid=str(uuid.uuid4()), when=when)

            s.run("""
                MATCH (e:Entry {id: $eid})
                MATCH (c:Concept {label: $label, user_id: $uid})
                MERGE (e)-[r:SURFACES]->(c)
                SET r.weight           = $weight,
                    r.context_snippet  = $snippet
                WITH c
                MATCH (e2:Entry)-[:SURFACES]->(c)
                WITH c, count(e2) AS ec
                SET c.entry_count = ec
            """, eid=entry_id, label=label, uid=user_id,
                 weight=concept.get("weight", 0.5),
                 snippet=concept.get("context_snippet", ""))

        # Relationship edges, each carrying the entry + quote that justify it
        entry_text = ""
        row = s.run("MATCH (e:Entry {id: $eid}) RETURN e.content AS c, coalesce(e.authorship, 'self') AS a",
                    eid=entry_id).single()
        # Only the user's own words can show what the user believes
        own_words = not row or row["a"] == "self"
        if row and row["c"]:
            entry_text = row["c"]
        for rel in clean_relationships(extraction, entry_text) if own_words else []:
            upsert_relationship(s, user_id, entry_id, rel, when)

        # People nodes
        for name in extraction.get("people_mentioned", []):
            known = s.run("""MATCH (p:Person {user_id: $uid}) WHERE $name IN coalesce(p.aliases, [])
                             RETURN p.name AS name LIMIT 1""", name=name, uid=user_id).single()
            written, name = name, known["name"] if known else name
            s.run("""
                MERGE (p:Person {name: $name, user_id: $uid})
                ON CREATE SET
                    p.id              = $pid,
                    p.type            = 'person',
                    p.first_mentioned = datetime($when),
                    p.influence_weight = 0.0,
                    p.user_id         = $uid
            """, name=name, uid=user_id, pid=str(uuid.uuid4()), when=when)

            s.run("""
                MATCH (e:Entry {id: $eid})
                MATCH (x:Person {name: $name, user_id: $uid})
                MERGE (e)-[:MENTIONS]->(x)
            """, eid=entry_id, name=name, uid=user_id)


            # Link person to concepts mentioned in same entry
            for concept in extraction.get("concepts", []):
                if written.lower() not in (concept.get("context_snippet") or "").lower():
                    continue
                s.run("""
                    MATCH (p:Person {name: $name, user_id: $uid})
                    MATCH (c:Concept {label: $label, user_id: $uid})
                    MERGE (p)-[r:INTRODUCED]->(c)
                    ON CREATE SET
                        r.via_entry = $eid,
                        r.at        = datetime($when),
                        r.user_id   = $uid
                    WITH p
                    SET p.influence_weight = coalesce(p.influence_weight, 0.0) + 0.1
                """, name=name, label=concept.get("label"), uid=user_id, eid=entry_id, when=when)

        # Source nodes + CATALYZED edges to concepts
        for title in extraction.get("sources_referenced", []):
            s.run("""
                MERGE (src:Source {title: $title, user_id: $uid})
                ON CREATE SET
                    src.id             = $sid,
                    src.type           = 'Book',
                    src.consumed_at    = datetime($when),
                    src.influence_weight = 0.0,
                    src.user_id        = $uid
            """, title=title, uid=user_id, sid=str(uuid.uuid4()), when=when)

            s.run("""
                MATCH (e:Entry {id: $eid})
                MATCH (x:Source {title: $title, user_id: $uid})
                MERGE (e)-[:REFERENCES]->(x)
            """, eid=entry_id, title=title, uid=user_id)


            for concept in extraction.get("concepts", []):
                if title.lower() not in (concept.get("context_snippet") or "").lower():
                    continue
                clabel = concept.get("label", "").strip()
                if not clabel:
                    continue
                s.run("""
                    MATCH (src:Source {title: $title, user_id: $uid})
                    MATCH (c:Concept {label: $label, user_id: $uid})
                    MERGE (src)-[r:CATALYZED]->(c)
                    ON CREATE SET
                        r.via_entry = $eid,
                        r.at        = datetime($when),
                        r.user_id   = $uid
                    WITH src
                    SET src.influence_weight = coalesce(src.influence_weight, 0.0) + 0.1
                """, title=title, label=clabel, uid=user_id, eid=entry_id, when=when)

        # Drift (non-fatal)
        try:
            from drift import update_drift
            update_drift(driver, claude, user_id,
                         [c.get("label", "").strip() for c in extraction.get("concepts", [])])
        except Exception as e:
            print(f"[drift] skipped for entry {entry_id}: {e}")

        # Life context
        if extraction.get("life_context_hint"):
            s.run("""
                MERGE (lc:LifeContext {label: $label, user_id: $uid})
                ON CREATE SET
                    lc.id       = $lid,
                    lc.start    = datetime(),
                    lc.user_id  = $uid
                WITH lc
                MATCH (e:Entry {id: $eid})
                MERGE (e)-[:OCCURRED_DURING]->(lc)
            """, label=extraction["life_context_hint"],
                 uid=user_id, lid=str(uuid.uuid4()), eid=entry_id)


# ─────────────────────────────────────────────────────────────────────────────
# EMAIL INBOUND (registered here so extract_with_claude / write_extraction_to_graph are in scope)
# ─────────────────────────────────────────────────────────────────────────────
try:
    from email_inbound import register_email_routes
    register_email_routes(
        app, driver,
        extract_fn=extract_with_claude,
        write_fn=write_extraction_to_graph,
        posthog=_posthog,
    )
    print("✓ email inbound routes registered")
except Exception as e:
    import traceback
    print(f"⚠ email_inbound not loaded: {e}")
    traceback.print_exc()


# ─────────────────────────────────────────────────────────────────────────────
# ENTRY POINT
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "api:app",
        host="0.0.0.0",
        port=int(os.getenv("PORT", 8000)),
        reload=True,
    )