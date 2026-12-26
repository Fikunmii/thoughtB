"""
evidence.py: the raw record. When an entry was written, who wrote it,
what it is about, its earlier versions, and whether it has been processed.
"""
from ai_model import CLAUDE_MODEL
import hashlib
import logging
import re
import uuid
from datetime import date, datetime, timedelta, timezone


log = logging.getLogger("evidence")

AUTHORSHIP = ("self", "other", "mixed")
INPUT_MODES = ("typed", "voice", "mixed")
DOMAINS = ("work", "family", "health", "money", "faith", "other")
MAX_ATTEMPTS = 5


def content_hash(text: str) -> str:
    return hashlib.sha256(" ".join((text or "").split()).lower().encode()).hexdigest()


def parse_date(raw) -> str | None:
    """ISO string for a recognisable past date, else None. Never guesses 'now'."""
    if not raw:
        return None
    text = str(raw).strip()
    parsed = None
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        cleaned = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", text).replace(",", "")
        for fmt in ("%d %B %Y", "%d %b %Y", "%B %d %Y", "%b %d %Y", "%d/%m/%Y"):
            try:
                parsed = datetime.strptime(cleaned, fmt)
                break
            except ValueError:
                continue
    if not parsed or parsed.year < 1900 or parsed.date() > date.today() + timedelta(days=1):
        return None
    return parsed.isoformat()


_WEEKDAY = r"(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s+)?"
_DATE = (r"(\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9},?\s+\d{4}"
         r"|[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})")
_HEADING = re.compile(rf"^\s*#{{0,6}}\s*{_WEEKDAY}{_DATE}\s*:?\s*$", re.IGNORECASE)


def own_concept(var: str) -> str:
    """Cypher predicate: at least one entry the user wrote surfaces this concept."""
    return (f"EXISTS {{ MATCH (oe:Entry)-[:SURFACES]->({var}) "
            "WHERE coalesce(oe.authorship, 'self') = 'self' }")


def split_dated_sections(text: str) -> list[tuple[str | None, str]]:
    """Split a document on lines that are only a date. Text before the first one is undated."""
    sections, current, when = [], [], None
    for line in (text or "").splitlines():
        match = _HEADING.match(line)
        found = parse_date(match.group(1)) if match else None
        if found:
            if "\n".join(current).strip():
                sections.append((when, "\n".join(current).strip()))
            current, when = [], found
        else:
            current.append(line)
    if "\n".join(current).strip():
        sections.append((when, "\n".join(current).strip()))
    return sections


def date_from_filename(name: str) -> str | None:
    match = re.search(r"(?<!\d)(\d{4})[-_](\d{2})[-_](\d{2})(?!\d)", name or "")
    return parse_date("-".join(match.groups())) if match else None


def split_long_text(text: str, max_words: int = 800) -> list[str]:
    """Chunks of at most max_words, even when the text has no blank lines (common in PDFs)."""
    pieces = []
    for para in re.split(r"\n\s*\n", text or ""):
        for unit in [para] if len(para.split()) <= max_words else re.split(r"\n|(?<=[.!?])\s+", para):
            words = unit.split()
            if len(words) <= max_words:
                if words:
                    pieces.append(unit.strip())
            else:
                pieces += [" ".join(words[i:i + max_words]) for i in range(0, len(words), max_words)]
    chunks, current, count = [], [], 0
    for piece in pieces:
        n = len(piece.split())
        if current and count + n > max_words:
            chunks.append("\n\n".join(current))
            current, count = [], 0
        current.append(piece)
        count += n
    if current:
        chunks.append("\n\n".join(current))
    return chunks


def clean_names(names) -> list[str]:
    out = []
    for name in names or []:
        name = str(name).strip()[:80]
        if name and name not in out:
            out.append(name)
    return out[:20]


def insert_entry(driver, uid: str, content: str, source: str, *, authorship="self",
                 written_at=None, date_source=None, dedupe=False, extra=None):
    """
    Save the raw text before any AI reads it. Returns (entry_id, created).
    created_at is when it was written; if that is unknown it holds the import
    time and date_source says 'unknown'.
    """
    now = datetime.now(timezone.utc).isoformat()
    when = parse_date(written_at)
    props = {k: v for k, v in (extra or {}).items() if v not in (None, "", [])}
    digest = content_hash(content)
    with driver.session() as s:
        if dedupe:
            found = s.run("""
                MATCH (e:Entry {user_id: $uid, content_hash: $hash}) RETURN e.id AS id LIMIT 1
            """, uid=uid, hash=digest).single()
            if found:
                return found["id"], False
        entry_id = str(uuid.uuid4())
        s.run("""
            MATCH (u:User {id: $uid})
            CREATE (e:Entry {
                id: $id, user_id: $uid, content: $content, source: $source,
                created_at: datetime($created_at), imported_at: datetime($now),
                date_source: $date_source, authorship: $authorship,
                content_hash: $hash, word_count: $words,
                is_indexed: false, extraction_status: 'pending',
                extraction_attempts: 0, last_attempt_at: datetime($now)
            })
            SET e += $props
            CREATE (e)-[:BELONGS_TO]->(u)
        """, uid=uid, id=entry_id, content=content, source=source,
             created_at=when or now, now=now,
             date_source=(date_source or "stated") if when else "unknown",
             authorship=authorship if authorship in AUTHORSHIP else "mixed",
             hash=digest, words=len(content.split()), props=props)
    return entry_id, True


def reprocess(driver, uid: str, entry_id: str) -> bool:
    """Rebuild everything derived from one entry. Confirmed and rejected reviews are kept."""
    from api import extract_with_claude, write_extraction_to_graph
    from cleanup import detach_derived, drop_orphan_concepts

    with driver.session() as s:
        row = s.run("""
            MATCH (e:Entry {id: $id, user_id: $uid})
            SET e.extraction_status = 'pending', e.last_attempt_at = datetime()
            RETURN e.content AS content
        """, id=entry_id, uid=uid).single()
    if not row:
        return False
    extraction = extract_with_claude(row["content"])
    with driver.session() as s:
        labels = s.execute_write(detach_derived, uid, entry_id)
    write_extraction_to_graph(uid, entry_id, extraction)
    with driver.session() as s:
        s.execute_write(drop_orphan_concepts, uid, labels)
    return not extraction.get("failed")


def legacy_sources_filter(source: str) -> str:
    """Cypher predicate for one imported source group. Raises KeyError for anything else."""
    return {"file": "e.source STARTS WITH 'file_import'",
            "limitless": "e.source = 'limitless_import'",
            "forwarded": "e.source = 'email_forward'"}[source]


def reprocess_many(driver, uid: str, ids: list):
    for entry_id in ids:
        try:
            reprocess(driver, uid, entry_id)
        except Exception as exc:  # stays 'pending', so the retry job picks it up
            log.warning("reprocess failed for %s: %s", entry_id, exc)


def retry_pending(driver, limit: int = 20) -> int:
    """Failed or interrupted entries, oldest attempt first."""
    with driver.session() as s:
        # Entries that failed on another model get a fresh set of attempts. That includes
        # older failures saved as if they had worked: the fallback values and no ideas.
        s.run("""
            MATCH (e:Entry)
            WHERE coalesce(e.extraction_model, '') <> $model
              AND (e.extraction_status = 'failed'
                   OR (e.emotional_tone = 'searching' AND e.significance_score = 0.5
                       AND NOT EXISTS { MATCH (e)-[:SURFACES]->() }))
            SET e.extraction_status = 'failed', e.extraction_attempts = 0,
                e.extraction_model = $model, e.last_attempt_at = null
        """, model=CLAUDE_MODEL)
        rows = s.run("""
            MATCH (e:Entry)
            WHERE (e.extraction_status IN ['failed', 'pending'] OR e.extraction_failed = true)
              AND coalesce(e.extraction_attempts, 0) < $max
              AND (e.last_attempt_at IS NULL OR e.last_attempt_at < datetime() - duration('PT30M'))
            RETURN e.id AS id, e.user_id AS uid
            ORDER BY e.last_attempt_at LIMIT $limit
        """, max=MAX_ATTEMPTS, limit=limit).data()
    done = 0
    for row in rows:
        try:
            done += reprocess(driver, row["uid"], row["id"])
        except Exception as exc:
            log.warning("retry failed for %s: %s", row["id"], exc)
    return done


def start_retry_scheduler(driver):
    from apscheduler.schedulers.background import BackgroundScheduler
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(retry_pending, "interval", minutes=15, args=[driver],
                      max_instances=1, coalesce=True)
    scheduler.start()
    return scheduler
