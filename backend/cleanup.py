"""Delete entries together with the graph data only they supported."""
from memory import invalidate

# Rejections are final (LAWS/TRUST.md), so rejected edges and their concepts are always kept.
_STEPS = [
    # relationship evidence (ids and quotes are parallel lists)
    """MATCH (:Concept {user_id: $uid})-[r:CONTRADICTS|REINFORCES|MERGED_LINK]->(:Concept {user_id: $uid})
       WHERE any(x IN coalesce(r.evidence_entry_ids, []) WHERE x IN $ids)
       WITH r, [i IN range(0, size(r.evidence_entry_ids) - 1) WHERE NOT r.evidence_entry_ids[i] IN $ids] AS keep
       SET r.evidence_quotes = [i IN keep | coalesce(r.evidence_quotes[i], '')],
           r.evidence_entry_ids = [i IN keep | r.evidence_entry_ids[i]]
       WITH r WHERE size(r.evidence_entry_ids) = 0 AND coalesce(r.status, 'unreviewed') <> 'rejected'
       DELETE r""",
    # influence links: re-point to another supporting entry, otherwise remove
    """MATCH (p {user_id: $uid})-[r:INTRODUCED|CATALYZED]->(c:Concept {user_id: $uid})
       WHERE r.via_entry IN $ids
       OPTIONAL MATCH (e:Entry {user_id: $uid})-[:SURFACES]->(c)
       WHERE NOT e.id IN $ids AND toLower(e.content) CONTAINS toLower(coalesce(p.name, p.title))
       WITH r, head(collect(e.id)) AS other
       FOREACH (_ IN CASE WHEN other IS NULL THEN [1] ELSE [] END | DELETE r)
       FOREACH (_ IN CASE WHEN other IS NULL THEN [] ELSE [1] END | SET r.via_entry = other)""",
]


def detach_derived(tx, uid: str, entry_id: str) -> list:
    """Remove what one entry's text supported, keeping the entry and every user review."""
    row = tx.run("""
        MATCH (e:Entry {id: $id, user_id: $uid})
        OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
        RETURN collect(DISTINCT c.label) AS labels
    """, id=entry_id, uid=uid).single()
    tx.run(_STEPS[0].replace("<> 'rejected'", "= 'unreviewed'"), uid=uid, ids=[entry_id])
    tx.run(_STEPS[1], uid=uid, ids=[entry_id])
    tx.run("""
        MATCH (e:Entry {id: $id, user_id: $uid})-[r:SURFACES|MENTIONS|REFERENCES|OCCURRED_DURING]->()
        DELETE r
    """, id=entry_id, uid=uid)
    return row["labels"] if row else []


def drop_orphan_concepts(tx, uid: str, labels: list):
    tx.run("""
        MATCH (c:Concept {user_id: $uid}) WHERE c.label IN $labels
        OPTIONAL MATCH (e:Entry)-[:SURFACES]->(c)
        WITH c, count(e) AS n
        SET c.entry_count = n, c.frequency = n
        WITH c, n WHERE n = 0 AND NOT EXISTS {
            MATCH (c)-[r]-() WHERE r.status IN ['rejected', 'confirmed'] }
        DETACH DELETE c
    """, uid=uid, labels=labels)


def remove_entries(driver, uid: str, ids: list) -> int:
    if not ids:
        return 0

    def work(tx):
        found = tx.run("""
            MATCH (e:Entry {user_id: $uid}) WHERE e.id IN $ids
            OPTIONAL MATCH (e)-[:SURFACES]->(c:Concept)
            OPTIONAL MATCH (e)-[:MENTIONS|REFERENCES]->(p)
            RETURN collect(DISTINCT e.id) AS ids, collect(DISTINCT c.label) AS labels,
                   collect(DISTINCT elementId(p)) AS people
        """, uid=uid, ids=ids).single()
        if not found["ids"]:
            return 0
        for query in _STEPS:
            tx.run(query, uid=uid, ids=found["ids"])
        tx.run("""MATCH (e:Entry {user_id: $uid}) WHERE e.id IN $ids
                  OPTIONAL MATCH (e)-[:HAS_VERSION]->(v:EntryVersion)
                  DETACH DELETE v, e""", uid=uid, ids=found["ids"])
        invalidate(tx, uid, found["ids"])   # deleted text must not survive in a summary
        # A statement goes with the last entry behind it. Rejections and corrections stay.
        tx.run("""MATCH (s:IdentityStatement {user_id: $uid})
                  WHERE s.status <> 'rejected' AND NOT coalesce(s.corrected, false)
                    AND NOT EXISTS { MATCH (s)-[:SUPPORTED_BY]->(:Entry) }
                  OPTIONAL MATCH (s)-[:CHANGED]->(c:StatementChange)
                  DETACH DELETE c, s""", uid=uid)
        # a suggested line about someone goes with the last entry behind it
        tx.run("""MATCH (f:PersonFact {user_id: $uid})
                  WHERE f.status <> 'rejected' AND NOT coalesce(f.corrected, false)
                    AND NOT EXISTS { MATCH (f)-[:SUPPORTED_BY]->(:Entry) }
                  OPTIONAL MATCH (f)-[:CHANGED]->(c:PersonChange)
                  DETACH DELETE c, f""", uid=uid)
        # concepts: drop orphans, recount the rest and clear their now-stale drift assessment
        tx.run("""
            MATCH (c:Concept {user_id: $uid}) WHERE c.label IN $labels
            OPTIONAL MATCH (e:Entry)-[:SURFACES]->(c)
            WITH c, count(e) AS n
            SET c.entry_count = n, c.frequency = n
            REMOVE c.stability_score, c.previous_stability, c.drift_direction, c.drift_narrative, c.drift_inflections
            WITH c, n WHERE n = 0 AND NOT EXISTS { MATCH (c)-[r]-() WHERE r.status = 'rejected' }
            DETACH DELETE c
        """, uid=uid, labels=found["labels"])
        tx.run("""
            MATCH (p {user_id: $uid}) WHERE elementId(p) IN $people AND (p:Person OR p:Source)
              AND NOT EXISTS { MATCH (p)--() }
              AND p.role IS NULL AND NOT coalesce(p.added_by_user, false)
            DELETE p
        """, uid=uid, people=found["people"])
        return len(found["ids"])

    with driver.session() as s:
        return s.execute_write(work)
