"""Concept drift: how the user's framing of a concept changed across entries. Output is inference."""
from ai_model import CLAUDE_MODEL
import json
import re

MIN_ENTRIES = 3
MAX_ENTRIES = 12

PROMPT = """For each concept you get dated passages from one person's journal, oldest first.
Judge only how the FRAMING of the concept changed between passages. Never describe the person's mental or emotional health, and make no predictions.
Return ONLY JSON: [{"label": str, "stability": 0.0-1.0 (1 = same framing throughout),
"narrative": "1-2 sentences supported by the passages",
"inflections": [{"date": "YYYY-MM-DD", "quote": "verbatim from that passage", "description": str}]}]"""


def direction_for(score: float) -> str:
    return "stable" if score >= 0.75 else "shifting" if score >= 0.45 else "transforming"


def _norm(text) -> str:
    return " ".join(str(text or "").lower().split())


def validate(results, passages: dict) -> list:
    """Keep only requested concepts with a sane score; drop quotes that are not verbatim."""
    clean = []
    for r in results if isinstance(results, list) else []:
        if not isinstance(r, dict) or r.get("label") not in passages:
            continue
        try:
            score = float(r.get("stability"))
        except (TypeError, ValueError):
            continue
        if not 0.0 <= score <= 1.0:
            continue
        inflections = []
        for i in r.get("inflections") or []:
            quote = _norm(i.get("quote")) if isinstance(i, dict) else ""
            date = str(i.get("date", "")) if quote else ""
            if quote and any(p["date"] == date and quote in _norm(p["text"]) for p in passages[r["label"]]):
                inflections.append({"date": date, "quote": i["quote"], "description": str(i.get("description", ""))})
        clean.append({"label": r["label"], "stability": score, "direction": direction_for(score),
                      "narrative": str(r.get("narrative", "")), "inflections": inflections})
    return clean


def update_drift(driver, claude, uid: str, labels: list) -> None:
    passages = {}
    with driver.session() as s:
        for label in set(labels):
            rows = s.run("""
                MATCH (e:Entry {user_id: $uid})-[r:SURFACES]->(:Concept {label: $label, user_id: $uid})
                WHERE coalesce(e.authorship, 'self') = 'self'
                RETURN substring(toString(e.created_at), 0, 10) AS date,
                       CASE WHEN coalesce(r.context_snippet, '') <> '' AND e.content CONTAINS r.context_snippet
                            THEN r.context_snippet ELSE substring(e.content, 0, 400) END AS text
                ORDER BY e.created_at DESC LIMIT $limit
            """, uid=uid, label=label, limit=MAX_ENTRIES).data()
            if len(rows) >= MIN_ENTRIES:
                passages[label] = rows[::-1]
    if not passages:
        return

    resp = claude.messages.create(
        model=CLAUDE_MODEL, max_tokens=2000, system=PROMPT,
        messages=[{"role": "user", "content": json.dumps(passages)}],
    )
    raw = re.sub(r"^```(json)?|```$", "", resp.content[0].text.strip(), flags=re.MULTILINE).strip()

    with driver.session() as s:
        for r in validate(json.loads(raw), passages):
            s.run("""
                MATCH (c:Concept {label: $label, user_id: $uid})
                SET c.previous_stability = c.stability_score,
                    c.stability_score = $stability,
                    c.stability_updated = datetime(),
                    c.drift_direction = $direction,
                    c.drift_narrative = $narrative,
                    c.drift_inflections = $inflections
            """, uid=uid, label=r["label"], stability=r["stability"], direction=r["direction"],
                  narrative=r["narrative"], inflections=json.dumps(r["inflections"]))
