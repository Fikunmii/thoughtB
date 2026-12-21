"""Repair Limitless imports written with the old schema. Run once: python backfill_limitless.py [--apply]"""
import sys

from api import driver, extract_with_claude, write_extraction_to_graph

with driver.session() as s:
    rows = s.run("""
        MATCH (e:Entry {source: 'limitless_import'})
        WHERE NOT (e)-[:SURFACES]->(:Concept)
        RETURN e.id AS id, e.user_id AS uid, e.content AS content, toString(e.created_at) AS at
        ORDER BY at
    """).data()
print(f"{len(rows)} entries to repair")
if "--apply" not in sys.argv:
    sys.exit("Dry run. Re-run with --apply.")

for row in rows:
    extraction = extract_with_claude(row["content"])
    if extraction.get("failed"):
        print("extraction failed, skipped", row["id"])
        continue
    with driver.session() as s:
        s.run("""
            MATCH (e:Entry {id: $id, user_id: $uid}), (u:User {id: $uid})
            SET e.created_at = datetime($at)
            MERGE (e)-[:BELONGS_TO]->(u)
        """, id=row["id"], uid=row["uid"], at=row["at"])
    write_extraction_to_graph(row["uid"], row["id"], extraction)
    print("repaired", row["id"])
