"""
export_api.py — Data export endpoints for Thought Biography
Generates JSON, Markdown, and graph topology exports from Neo4j.
"""
from neo4j import GraphDatabase
from embeddings import public
from memory import current_summaries
from consolidate import merges, recurring_ideas
from fidelity import export_all
from fastapi import APIRouter, Query, Depends
from fastapi.responses import Response
from neo4j import GraphDatabase
from auth import get_current_user
from datetime import datetime
import os, json
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(tags=["export"])

from config import NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD

driver = GraphDatabase.driver(
    NEO4J_URI,
    auth=(NEO4J_USER, NEO4J_PASSWORD)
)


def neo4j_val(v):
    """Convert Neo4j temporal types to strings."""
    if hasattr(v, "isoformat"):
        return v.isoformat()
    if isinstance(v, dict):
        return {k: neo4j_val(val) for k, val in v.items()}
    if isinstance(v, list):
        return [neo4j_val(i) for i in v]
    return v


# ── Export builders ───────────────────────────────────────────────────────────
def build_json_export(user_id: str) -> dict:
    with driver.session() as session:
        # Entries
        entries_r = session.run("""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {id: $uid})
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            WITH e, collect(c.label) AS concepts
            RETURN e, concepts ORDER BY e.created_at
        """, uid=user_id)
        entries = []
        for r in entries_r:
            e = {k: neo4j_val(v) for k, v in public(dict(r["e"])).items()}
            e["concepts"] = r["concepts"]
            entries.append(e)

        identity_statements = [
            {k: neo4j_val(v) for k, v in dict(r["s"]).items()} | {"evidence": r["evidence"]}
            for r in session.run("""
                MATCH (s:IdentityStatement {user_id: $uid})
                OPTIONAL MATCH (s)-[r:SUPPORTED_BY]->(e:Entry {user_id: $uid})
                RETURN s, [x IN collect({entry_id: e.id, quote: r.quote}) WHERE x.entry_id IS NOT NULL] AS evidence
            """, uid=user_id)
        ]

        identity_history = [
            {k: neo4j_val(v) for k, v in dict(r["c"]).items()} | {"statement_id": r["statement_id"]}
            for r in session.run("""
                MATCH (s:IdentityStatement {user_id: $uid})-[:CHANGED]->(c:StatementChange)
                RETURN s.id AS statement_id, c ORDER BY c.at
            """, uid=user_id)
        ]

        relationships = [
            {"name": r["name"], "role": r["role"], "status": r["status"], "other_names": r["aliases"], "lines": r["lines"]}
            for r in session.run("""
                MATCH (p:Person {user_id: $uid})
                OPTIONAL MATCH (f:PersonFact {user_id: $uid})-[:ABOUT]->(p)
                WITH p, [x IN collect({about: f.field, text: f.text, status: f.status, happened_on: f.happened_on}) WHERE x.text IS NOT NULL] AS lines
                WHERE size(lines) > 0 OR p.role IS NOT NULL
                RETURN p.name AS name, p.role AS role, p.status AS status, p.aliases AS aliases, lines
            """, uid=user_id)
        ]

        relationship_history = [
            {k: neo4j_val(v) for k, v in dict(r["c"]).items()} | {"name": r["name"]}
            for r in session.run("""
                MATCH (p:Person {user_id: $uid})
                MATCH (p)-[:ABOUT|CHANGED*1..2]-(c:PersonChange {user_id: $uid})
                RETURN DISTINCT p.name AS name, c ORDER BY c.at
            """, uid=user_id)
        ]

        words_for_later = [
            {"to": r["name"], "text": r["text"], "updated_at": r["updated_at"]}
            for r in session.run("""
                MATCH (m:LaterMessage {user_id: $uid})-[:FOR]->(p:Person {user_id: $uid})
                RETURN p.name AS name, m.text AS text, toString(m.updated_at) AS updated_at ORDER BY m.created_at
            """, uid=user_id)
        ]

        date_reminders = [
            {k: neo4j_val(v) for k, v in dict(r["d"]).items()} | {"person": r["person"]}
            for r in session.run("""
                MATCH (d:DateReminder {user_id: $uid})
                OPTIONAL MATCH (d)-[:FOR_PERSON]->(p:Person {user_id: $uid})
                RETURN d, p.name AS person ORDER BY d.date
            """, uid=user_id)
        ]

        versions = [
            {k: neo4j_val(v) for k, v in dict(r["v"]).items()} | {"entry_id": r["entry_id"]}
            for r in session.run("""
                MATCH (e:Entry {user_id: $uid})-[:HAS_VERSION]->(v:EntryVersion)
                RETURN e.id AS entry_id, v ORDER BY v.replaced_at
            """, uid=user_id)
        ]

        # Concepts with drift history
        concepts_r = session.run("""
            MATCH (c:Concept)-[:BELONGS_TO]->(:User {id: $uid})
            RETURN c ORDER BY c.first_seen
        """, uid=user_id)
        concepts = [{k: neo4j_val(v) for k, v in dict(r["c"]).items()} for r in concepts_r]

        # Relationships
        rels_r = session.run("""
            MATCH (a)-[r]->(b)
            WHERE r.user_id = $uid
            RETURN type(r) AS type,
                   a.id    AS from_id,
                   a.label AS from_label,
                   b.id    AS to_id,
                   b.label AS to_label,
                   properties(r) AS props
        """, uid=user_id)
        relationships = []
        for r in rels_r:
            relationships.append({
                "type": r["type"],
                "from": {"id": r["from_id"], "label": r["from_label"]},
                "to":   {"id": r["to_id"],   "label": r["to_label"]},
                "properties": {k: neo4j_val(v) for k, v in dict(r["props"]).items()},
            })

        # People and sources
        influences_r = session.run("""
            MATCH (p)-[:INTRODUCED|CATALYZED]->(:Concept)
            WHERE p.user_id = $uid
            RETURN DISTINCT p ORDER BY p.first_mentioned
        """, uid=user_id)
        influences = [{k: neo4j_val(v) for k, v in dict(r["p"]).items()} for r in influences_r]

    with driver.session() as session:
        memory_summaries = current_summaries(session, user_id)
        concept_merges = merges(session, user_id)
        ideas = recurring_ideas(session, user_id)
        fidelity = export_all(session, user_id)

    return {
        "fidelity": fidelity,
        "memory_summaries": memory_summaries,
        "concept_merges": concept_merges,
        "recurring_ideas": ideas,
        "export_version": "1.0",
        "exported_at": datetime.utcnow().isoformat(),
        "user_id": user_id,
        "entries": entries,
        "entry_versions": versions,
        "identity_statements": identity_statements,
        "identity_history": identity_history,
        "relationships": relationships,
        "relationship_history": relationship_history,
        "words_for_later": words_for_later,
        "date_reminders": date_reminders,
        "concepts": concepts,
        "relationships": relationships,
        "influences": influences,
    }


def build_markdown_export(user_id: str) -> str:
    with driver.session() as session:
        entries_r = session.run("""
            MATCH (e:Entry)-[:BELONGS_TO]->(:User {id: $uid})
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            WITH e, collect(c.label) AS concepts
            RETURN e, concepts ORDER BY e.created_at
        """, uid=user_id)
        entries = []
        for r in entries_r:
            e = dict(r["e"])
            entries.append({
                "date":         "Date unknown" if e.get("date_source") == "unknown" else neo4j_val(e.get("created_at", "")),
                "tone":         e.get("emotional_tone", ""),
                "content":      e.get("content", ""),
                "concepts":     r["concepts"],
                "significance": e.get("significance_score", 0),
                "open_question": e.get("open_question", ""),
            })

    with driver.session() as session:
        summaries = current_summaries(session, user_id)
        concept_merges = merges(session, user_id)
        ideas = recurring_ideas(session, user_id)
        fidelity = export_all(session, user_id)

    lines = [
        "# Thought Biography",
        f"*Exported {datetime.utcnow().strftime('%B %d, %Y')}*",
        f"*{len(entries)} entries*",
        "",
        "---",
        "",
    ]

    for e in entries:
        date_str = e["date"]
        try:
            dt = datetime.fromisoformat(date_str.split(".")[0])
            date_str = dt.strftime("%B %d, %Y")
        except Exception:
            pass

        lines.append(f"## {date_str}")
        meta = []
        if e["tone"]:       meta.append(f"**Tone:** {e['tone']}")
        if e["concepts"]:   meta.append(f"**Concepts:** {', '.join(e['concepts'])}")
        if e["significance"]: meta.append(f"**Significance:** {round(e['significance'], 2)}")
        if meta:
            lines.append(" | ".join(meta))
        lines.append("")
        lines.append(e["content"] or "")
        if e.get("open_question"):
            lines.append("")
            lines.append(f"> *Open question: {e['open_question']}*")
        lines.append("")
        lines.append("---")
        lines.append("")

    if summaries:
        lines += ["# Summaries (machine-written, unreviewed)", ""]
        for m in summaries:
            lines += [f"## {m['kind'].title()}: {m['key']}", ""]
            for s in m["sentences"]:
                lines.append(f"- {s['text']}")
                lines += [f"  - “{ev['quote']}” ({ev['date'] or 'date unknown'}, entry {ev['entry_id']})"
                          for ev in s["evidence"]]
            lines.append("")

    if ideas:
        lines += ["# Recurring ideas (grouped automatically, unreviewed)", ""]
        for idea in ideas:
            lines += [f"- “{e['quote']}” ({e['date'] or 'date unknown'}, entry {e['entry_id']})"
                      for e in idea["entries"]]
            lines.append("")
    if concept_merges:
        lines += ["# Concept merges", ""]
        lines += [f"- {m['a']} / {m['b']}: {m['status']}" + (f", kept {m['kept']}" if m["kept"] else "")
                  for m in concept_merges]

    if any(fidelity.values()):
        lines += ["", "# Voice test data (drafts and ratings, never used as evidence)", "",
                  "```json", json.dumps(fidelity, indent=2, ensure_ascii=False, default=str), "```"]

    return "\n".join(lines)


def build_graph_export(user_id: str) -> dict:
    """Nodes and edges only — no entry content. Compatible with Gephi / Cytoscape."""
    with driver.session() as session:
        nodes_r = session.run("""
            MATCH (c:Concept)-[:BELONGS_TO]->(:User {id: $uid})
            RETURN c.id AS id, c.label AS label, 'Concept' AS type,
                   c.frequency AS frequency, c.stability_score AS stability,
                   c.is_core AS is_core
        """, uid=user_id)
        nodes = [dict(r) for r in nodes_r]

        edges_r = session.run("""
            MATCH (a:Concept)-[r]->(b:Concept)
            WHERE r.user_id = $uid
            RETURN a.id AS source, b.id AS target,
                   type(r) AS relationship,
                   coalesce(r.strength, r.tension_score, r.shift_magnitude, 1.0) AS weight
        """, uid=user_id)
        edges = [dict(r) for r in edges_r]

    return {
        "format": "graph-json-1.0",
        "exported_at": datetime.utcnow().isoformat(),
        "nodes": nodes,
        "edges": edges,
        "node_count": len(nodes),
        "edge_count": len(edges),
    }


# ── Routes ────────────────────────────────────────────────────────────────────
@router.get("/export")
def export(
    format: str = Query("json", regex="^(json|markdown|graph)$"),
    current_user: dict = Depends(get_current_user),
):
    uid = current_user["user_id"]

    if format == "json":
        content = build_json_export(uid)
        size_hint = f"~{len(json.dumps(content)) // 1024} KB"
        return {"format": format, "content": content, "size_hint": size_hint}

    elif format == "markdown":
        content = build_markdown_export(uid)
        size_hint = f"~{len(content) // 1024} KB"
        return {"format": format, "content": content, "size_hint": size_hint}

    elif format == "graph":
        content = build_graph_export(uid)
        size_hint = f"{content['node_count']} nodes, {content['edge_count']} edges"
        return {"format": format, "content": content, "size_hint": size_hint}


def register_export_routes(app):
    app.include_router(router)

