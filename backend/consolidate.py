"""
consolidate.py: ideas that recur across entries, and concepts that look like duplicates.

Nothing is merged without the user. A rejection is permanent. Entry text is never touched.
"""
import difflib
import json
import logging
import os
import re
import uuid

from fastapi import Depends, HTTPException
from pydantic import BaseModel

import embeddings
from readable import readable

log = logging.getLogger("consolidate")

# Neo4j cosine runs 0 to 1. Starting values: tune against real journals.
THREAD_MIN = float(os.getenv("MEMORY_THREAD_MIN_SCORE", "0.90"))
LABEL_MIN = float(os.getenv("MEMORY_LABEL_MIN_SCORE", "0.93"))   # plain cosine, -1 to 1
THREAD_ENTRIES = 300
THREAD_SIZE = 8
MAX_LABELS = 100          # one embedding request
MAX_PROPOSALS = 20

REVIEWED = ("CONTRADICTS", "REINFORCES")
MOVABLE = (*REVIEWED, "EVOLVED_INTO", "MERGED_LINK", "SURFACES", "INTRODUCED", "CATALYZED", "HAD_DEFINITION")
TEXT_PROPS = ("evidence_quotes", "context_snippet", "other_snippets", "definition", "resolution_note",
              "drift_narrative", "drift_inflections")
RANK = {"rejected": 2, "confirmed": 1, "unreviewed": 0}


# ── Pure logic ───────────────────────────────────────────────────────────────
def name_key(label: str) -> str:
    words = re.sub(r"[^\w\s]", " ", label.lower()).split()
    return " ".join(w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in words)


def pair_key(a: str, b: str) -> str:
    return json.dumps(sorted([a.lower(), b.lower()]))


def resolve(label: str, aliases: dict) -> str:
    """Follow confirmed merges: {dropped label (lower): kept label}."""
    seen = set()
    while label.lower() in aliases and label.lower() not in seen:
        seen.add(label.lower())
        label = aliases[label.lower()]
    return label


def _cosine(a, b) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    return dot / ((sum(x * x for x in a) * sum(y * y for y in b)) ** 0.5 or 1)


def find_candidates(labels: list, blocked: set, vectors: dict | None = None) -> list:
    """[(a, b, reason)] for pairs not already decided."""
    out = []
    for i, a in enumerate(labels):
        for b in labels[i + 1:]:
            if pair_key(a, b) in blocked:
                continue
            if name_key(a) == name_key(b):
                reason = "same name"
            elif difflib.SequenceMatcher(None, name_key(a), name_key(b)).ratio() >= 0.9:
                reason = "similar spelling"
            elif vectors and _cosine(vectors[a], vectors[b]) >= LABEL_MIN:
                reason = "similar meaning"
            else:
                continue
            out.append((a, b, reason))
    return out


def group_pairs(pairs: list) -> list:
    """Each group is one entry and the entries close to it, so groups cannot chain away."""
    near = {}
    for p in pairs:
        near.setdefault(p["a"], {})[p["b"]] = p["score"]
        near.setdefault(p["b"], {})[p["a"]] = p["score"]
    used, groups = set(), []
    for seed in sorted(near, key=lambda k: (-len(near[k]), k)):
        if seed in used:
            continue
        close = [k for k in sorted(near[seed], key=near[seed].get, reverse=True) if k not in used]
        if close:
            group = [seed, *close[:THREAD_SIZE - 1]]
            used.update(group)
            groups.append(group)
    return groups


def combine(kept: dict, moved: dict) -> dict:
    """Properties of one edge standing in for two. No evidence is lost; a rejection wins."""
    out = {**moved, **kept}
    if "status" in kept or "status" in moved:
        winner = max((kept, moved), key=lambda p: RANK.get(p.get("status") or "unreviewed", 0))
        out["status"] = winner.get("status") or "unreviewed"
        if winner.get("reviewed_at") is not None:
            out["reviewed_at"] = winner["reviewed_at"]
    if "evidence_entry_ids" in kept or "evidence_entry_ids" in moved:
        pairs = []
        for p in (kept, moved):
            quotes = list(p.get("evidence_quotes") or [])
            for i, eid in enumerate(p.get("evidence_entry_ids") or []):
                pair = (eid, quotes[i] if i < len(quotes) else "")
                if pair not in pairs:
                    pairs.append(pair)
        out["evidence_entry_ids"] = [p[0] for p in pairs]
        out["evidence_quotes"] = [p[1] for p in pairs]
    for key in ("confidence", "strength", "tension_score", "weight"):
        values = [p[key] for p in (kept, moved) if p.get(key) is not None]
        if values:
            out[key] = max(values)
    if "resolved" in kept or "resolved" in moved:
        out["resolved"] = bool(kept.get("resolved") or moved.get("resolved"))
    if moved.get("first_observed") is not None and kept.get("first_observed") is not None:
        out["first_observed"] = min(kept["first_observed"], moved["first_observed"])
    snippets = [s for p in (kept, moved) for s in [p.get("context_snippet"), *(p.get("other_snippets") or [])] if s]
    extra = [s for s in dict.fromkeys(snippets) if s != out.get("context_snippet")]
    if extra:
        out["other_snippets"] = extra
    return out


def scrub(props: dict) -> dict:
    """History keeps ids, statuses and dates, never a copy of entry text."""
    return {k: v for k, v in props.items() if k not in TEXT_PROPS}


# ── Graph ────────────────────────────────────────────────────────────────────
def merges(session, uid: str) -> list:
    return session.run("""
        MATCH (m:ConceptMerge {user_id: $uid})
        RETURN m.id AS id, m.a AS a, m.b AS b, m.reason AS reason, m.status AS status,
               m.kept AS kept, m.dropped AS dropped, m.merge_record AS merge_record,
               toString(m.created_at) AS created_at, toString(m.decided_at) AS decided_at
        ORDER BY m.created_at DESC
    """, uid=uid).data()


def alias_map(rows: list) -> dict:
    return {m["dropped"].lower(): m["kept"] for m in rows if m["status"] == "confirmed"}


def apply_aliases(session, uid: str, extraction: dict):
    """Send a merged concept's old name to the one the user kept, before anything is written."""
    aliases = alias_map(merges(session, uid))
    if not aliases:
        return
    concepts = {}
    for c in extraction.get("concepts") or []:
        label = resolve((c.get("label") or "").strip(), aliases)
        if label:
            concepts.setdefault(label, {**c, "label": label})
    extraction["concepts"] = list(concepts.values())
    for r in extraction.get("relationships") or []:
        if isinstance(r, dict):
            for end in ("from", "to"):
                r[end] = resolve(str(r.get(end) or "").strip(), aliases)


def propose_merges(driver, uid: str) -> int:
    with driver.session() as s:
        labels = [r["label"] for r in s.run("""
            MATCH (c:Concept {user_id: $uid})
            RETURN c.label AS label ORDER BY coalesce(c.entry_count, 0) DESC LIMIT $limit
        """, uid=uid, limit=MAX_LABELS).data()]
        rows = merges(s, uid)
    aliases = alias_map(rows)
    # A rejection follows its concepts through later merges
    blocked = {pair_key(m["a"], m["b"]) for m in rows}
    blocked |= {pair_key(resolve(m["a"], aliases), resolve(m["b"], aliases))
                for m in rows if m["status"] == "rejected"}
    vectors = None
    if embeddings.available() and len(labels) > 1:
        try:
            vectors = dict(zip(labels, embeddings.embed(labels, "SEMANTIC_SIMILARITY")))
        except Exception as exc:     # names are still compared
            log.warning("label embeddings failed: %s", type(exc).__name__)
    waiting = sum(m["status"] == "proposed" for m in rows)
    found = find_candidates(labels, blocked, vectors)[:max(0, MAX_PROPOSALS - waiting)]
    with driver.session() as s:
        for a, b, reason in found:
            s.run("""
                MERGE (m:ConceptMerge {user_id: $uid, pair: $pair})
                ON CREATE SET m.id = $id, m.a = $a, m.b = $b, m.reason = $reason,
                              m.status = 'proposed', m.created_at = datetime()
            """, uid=uid, pair=pair_key(a, b), id=str(uuid.uuid4()), a=a, b=b, reason=reason)
    return len(found)


def _edges(tx, uid: str, label: str) -> list:
    return tx.run("""
        MATCH (c:Concept {user_id: $uid, label: $label})-[r]-(o) WHERE NOT o:User
        RETURN elementId(r) AS rid, type(r) AS type, properties(r) AS props,
               startNode(r) = c AS outgoing, elementId(o) AS other, o = c AS self,
               CASE WHEN o:Concept THEN o.label END AS other_label
    """, uid=uid, label=label).data()


def plan_merge(drop_edges: list, keep_edges: list, keep_label: str) -> list:
    """Where each edge of the dropped concept goes. Pure, so it can be tested."""
    def slot(e):
        return (e["type"], e["other"], None if e["type"] in REVIEWED else e["outgoing"])

    have = {slot(e): dict(e) for e in keep_edges if not e["self"]}
    plan = []
    for edge in drop_edges:
        if edge["type"] not in MOVABLE:
            raise ValueError(f"cannot move {edge['type']}")
        inward = edge["self"] or edge["other_label"] == keep_label
        if edge["type"] == "HAD_DEFINITION" and inward:
            plan.append({"op": "self", "type": edge["type"], "props": edge["props"]})
        elif edge["type"] == "MERGED_LINK" or (inward and edge["type"] in (*REVIEWED, "EVOLVED_INTO")):
            # A link between the two is kept, under a type no view reads
            original = edge["props"].get("original_type") or edge["type"]
            plan.append({"op": "self", "type": "MERGED_LINK",
                         "props": {**edge["props"], "original_type": original}})
        elif slot(edge) in have:
            match = have[slot(edge)]
            match["props"] = combine(match["props"], edge["props"])
            plan.append({"op": "update", "rid": match["rid"], "props": match["props"]})
        else:
            plan.append({"op": "create", "type": edge["type"], "other": edge["other"],
                         "outgoing": edge["outgoing"], "props": edge["props"]})
    return plan


def _merge_tx(tx, uid: str, merge_id: str, keep: str, drop: str):
    nodes = {r["label"]: r for r in tx.run("""
        MATCH (c:Concept {user_id: $uid}) WHERE c.label IN [$keep, $drop]
        SET c._lock = true REMOVE c._lock
        RETURN c.label AS label, properties(c) AS props
    """, uid=uid, keep=keep, drop=drop).data()}
    if len(nodes) != 2:
        raise HTTPException(status_code=409, detail="One of these concepts no longer exists")
    drop_edges, keep_edges = _edges(tx, uid, drop), _edges(tx, uid, keep)
    record = json.dumps({
        "concept": scrub(nodes[drop]["props"]),
        "edges": [{"from": owner, "type": e["type"], "other": e["other_label"] or e["other"],
                   "outgoing": e["outgoing"], "props": scrub(e["props"])}
                  for owner, edges in ((drop, drop_edges), (keep, keep_edges))
                  for e in edges if e["type"] != "SURFACES" or owner == drop],
    }, default=str)
    for step in plan_merge(drop_edges, keep_edges, keep):
        if step["op"] == "update":
            tx.run("MATCH (:Concept {user_id: $uid, label: $keep})-[r]-() WHERE elementId(r) = $rid SET r += $props",
                   uid=uid, keep=keep, rid=step["rid"], props=step["props"])
        elif step["op"] == "self":   # type comes from MOVABLE, safe to interpolate
            tx.run(f"""MATCH (k:Concept {{user_id: $uid, label: $keep}})
                       CREATE (k)-[r:{step['type']}]->(k) SET r = $props""",
                   uid=uid, keep=keep, props=step["props"])
        else:
            arrow = f"(k)-[r:{step['type']}]->(o)" if step["outgoing"] else f"(o)-[r:{step['type']}]->(k)"
            tx.run(f"""MATCH (k:Concept {{user_id: $uid, label: $keep}})
                       MATCH (o) WHERE elementId(o) = $other AND o.user_id = $uid
                       CREATE {arrow} SET r = $props""",
                   uid=uid, keep=keep, other=step["other"], props=step["props"])
    tx.run("""
        MATCH (k:Concept {user_id: $uid, label: $keep}), (d:Concept {user_id: $uid, label: $drop})
        SET k.first_seen = CASE WHEN k.first_seen IS NULL OR d.first_seen < k.first_seen
                                THEN coalesce(d.first_seen, k.first_seen) ELSE k.first_seen END,
            k.last_seen = CASE WHEN k.last_seen IS NULL OR d.last_seen > k.last_seen
                               THEN coalesce(d.last_seen, k.last_seen) ELSE k.last_seen END,
            k.is_core = coalesce(k.is_core, false) OR coalesce(d.is_core, false)
        REMOVE k.stability_score, k.previous_stability, k.drift_direction, k.drift_narrative, k.drift_inflections
        DETACH DELETE d
        WITH k
        OPTIONAL MATCH (e:Entry {user_id: $uid})-[:SURFACES]->(k)
        WITH k, count(e) AS n
        SET k.entry_count = n, k.frequency = n
    """, uid=uid, keep=keep, drop=drop)
    tx.run("""
        MATCH (m:MemorySummary {user_id: $uid, kind: 'concept'}) WHERE m.key IN [$keep, $drop] DELETE m
    """, uid=uid, keep=keep, drop=drop)
    tx.run("""
        MATCH (m:ConceptMerge {user_id: $uid, id: $id})
        SET m.status = 'confirmed', m.kept = $keep, m.dropped = $drop, m.merge_record = $record,
            m.decided_at = datetime()
        WITH m
        OPTIONAL MATCH (other:ConceptMerge {user_id: $uid, status: 'proposed'})
          WHERE $drop IN [other.a, other.b]
        DELETE other
    """, uid=uid, id=merge_id, keep=keep, drop=drop, record=record)


def decide(driver, uid: str, merge_id: str, action: str, keep: str | None = None) -> str:
    with driver.session() as s:
        merge = next((m for m in merges(s, uid) if m["id"] == merge_id), None)
        if not merge:
            raise HTTPException(status_code=404, detail="Suggestion not found")
        if merge["status"] != "proposed":
            raise HTTPException(status_code=409, detail="Already decided")
        if action == "reject":
            s.run("""MATCH (m:ConceptMerge {user_id: $uid, id: $id, status: 'proposed'})
                     SET m.status = 'rejected', m.decided_at = datetime()""", uid=uid, id=merge_id)
            return "rejected"
        if action != "confirm" or keep not in (merge["a"], merge["b"]):
            raise HTTPException(status_code=422, detail="Send reject, or confirm with the name to keep")
        drop = merge["b"] if keep == merge["a"] else merge["a"]
        s.execute_write(_merge_tx, uid, merge_id, keep, drop)
    return "confirmed"


def recurring_ideas(session, uid: str) -> list:
    """Groups of the user's own entries that are close in meaning. No AI wording."""
    pairs = session.run("""
        MATCH (e:Entry {user_id: $uid})
        WHERE coalesce(e.authorship, 'self') = 'self' AND e.embedding IS NOT NULL
          AND e.embedding_hash = e.content_hash AND e.embedding_model = $model
        WITH e ORDER BY e.created_at DESC LIMIT $limit
        WITH collect(e) AS entries
        UNWIND entries AS a
        UNWIND entries AS b
        WITH a, b WHERE a.id < b.id AND a.content_hash <> b.content_hash
        WITH a, b, vector.similarity.cosine(a.embedding, b.embedding) AS score
        WHERE score >= $min
        RETURN a.id AS a, b.id AS b, score ORDER BY score DESC LIMIT 2000
    """, uid=uid, model=embeddings.MODEL, limit=THREAD_ENTRIES, min=THREAD_MIN).data()
    groups = group_pairs(pairs)
    texts = {r["id"]: r for r in session.run("""
        MATCH (e:Entry {user_id: $uid}) WHERE e.id IN $ids AND coalesce(e.authorship, 'self') = 'self'
        RETURN e.id AS id, e.content AS content,
               CASE WHEN coalesce(e.date_source, '') = 'unknown' THEN null
                    ELSE left(toString(e.created_at), 10) END AS date
    """, uid=uid, ids=[i for g in groups for i in g]).data()}
    out = []
    for group in groups:
        entries = [{"entry_id": i, "date": texts[i]["date"], "quote": " ".join(texts[i]["content"][:200].split())}
                   for i in group if i in texts and readable(texts[i]["content"])]
        if len(entries) > 1:
            out.append({"entries": sorted(entries, key=lambda e: e["date"] or ""), "status": "unreviewed"})
    return out


class MergeDecision(BaseModel):
    action: str                  # confirm | reject
    keep: str | None = None      # the name to keep when confirming


def register_consolidation_routes(app, driver):
    from auth import get_current_user, require_subscription

    @app.get("/memory/recurring", tags=["memory"])
    def recurring(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            return {"ideas": recurring_ideas(s, current_user["user_id"])}

    @app.get("/memory/merges", tags=["memory"])
    def proposals(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            rows = merges(s, current_user["user_id"])
        return {"merges": [{k: m[k] for k in ("id", "a", "b", "reason")}
                           for m in rows if m["status"] == "proposed"]}

    @app.post("/memory/merges/find", tags=["memory"])
    def find(current_user: dict = Depends(require_subscription)):
        return {"added": propose_merges(driver, current_user["user_id"])}

    @app.put("/memory/merges/{merge_id}", tags=["memory"])
    def review(merge_id: str, req: MergeDecision, current_user: dict = Depends(require_subscription)):
        return {"status": decide(driver, current_user["user_id"], merge_id, req.action, req.keep)}
