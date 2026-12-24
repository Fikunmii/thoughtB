"""
One-off: add evidence fields to existing entries. Safe to re-run.
    python backfill_evidence.py          # dry run
    python backfill_evidence.py --apply
File imports were stamped with the upload time, so their date becomes 'unknown'.
"""
import sys

from neo4j import GraphDatabase

from config import NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD
from evidence import content_hash


def defaults(source: str) -> dict:
    source = source or "journal"
    if source.startswith("file_import"):
        return {"date_source": "unknown", "authorship": "mixed"}
    if source in ("email_forward", "limitless_import"):
        return {"date_source": "recorded", "authorship": "mixed"}
    return {"date_source": "recorded", "authorship": "self"}


def main(apply: bool):
    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    with driver.session() as s:
        rows = s.run("""
            MATCH (e:Entry) WHERE e.content_hash IS NULL
            RETURN e.id AS id, e.source AS source, e.content AS content,
                   coalesce(e.is_indexed, false) AS indexed,
                   coalesce(e.extraction_failed, false) AS failed
        """).data()
        print(f"{len(rows)} entries to update")
        if apply:
            for r in rows:
                status = "failed" if r["failed"] else "done" if r["indexed"] else "pending"
                s.run("""
                    MATCH (e:Entry {id: $id})
                    SET e.content_hash = $hash, e.extraction_status = $status,
                        e.date_source = coalesce(e.date_source, $date_source),
                        e.authorship = coalesce(e.authorship, $authorship),
                        e.imported_at = coalesce(e.imported_at, e.created_at)
                """, id=r["id"], hash=content_hash(r["content"]), status=status,
                     **defaults(r["source"]))
            print("done")
    driver.close()


if __name__ == "__main__":
    main("--apply" in sys.argv)
