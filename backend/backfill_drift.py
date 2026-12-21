"""Clear placeholder stability scores, then assess drift. Run once: python backfill_drift.py [--apply]"""
import sys

from api import driver, claude
from drift import update_drift

with driver.session() as s:
    rows = s.run("""
        MATCH (c:Concept) WHERE c.drift_direction IS NULL
        RETURN c.user_id AS uid, collect(c.label) AS labels
    """).data()
print(f"{sum(len(r['labels']) for r in rows)} unassessed concepts across {len(rows)} users")
if "--apply" not in sys.argv:
    sys.exit("Dry run. Re-run with --apply.")

with driver.session() as s:
    s.run("MATCH (c:Concept) WHERE c.drift_direction IS NULL REMOVE c.stability_score")
for row in rows:
    for i in range(0, len(row["labels"]), 5):
        try:
            update_drift(driver, claude, row["uid"], row["labels"][i:i + 5])
        except Exception as e:
            print("skipped batch:", e)
