"""
score.py: how close the drafts come. A report only: nothing is unlocked by it.
"""
from collections import Counter

from fastapi import Depends

MIN_PAIRS, MIN_TESTERS, MAX_PICK_RATE = 30, 3, 0.60


def wilson(k: int, n: int, z: float = 1.96) -> list | None:
    """95% Wilson score interval."""
    if n == 0:
        return None
    p, z2 = k / n, z * z
    centre = (p + z2 / (2 * n)) / (1 + z2 / n)
    half = z * ((p * (1 - p) / n + z2 / (4 * n * n)) ** 0.5) / (1 + z2 / n)
    return [round(max(0.0, centre - half), 4), round(min(1.0, centre + half), 4)]


def rate(k: int, n: int) -> dict:
    return {"k": k, "n": n, "rate": round(k / n, 4) if n else None, "interval": wilson(k, n)}


def measure(pairs: list, picks: list) -> dict:
    ids = {p["id"] for p in pairs}
    picks = [t for t in picks if t["pair_id"] in ids]
    done = [p for p in pairs if p["status"] == "scored"]
    scored = [p for p in done if p.get("substance") is not None]
    unknown = [p for p in done if p.get("unknowable")]
    average = lambda key: round(sum(p[key] for p in scored) / len(scored), 2) if scored else None
    return {"pairs": len(done), "scored": len(scored), "substance": average("substance"), "voice": average("voice"),
            "judged_pairs": len({t["pair_id"] for t in picks}), "testers": len({t["invite_id"] for t in picks}),
            "real_picked": rate(sum(bool(t["real_picked"]) for t in picks), len(picks)),
            "neither": sum(bool(t["neither"]) for t in picks),
            "correct_not_enough": rate(sum(p.get("reason") == "not_enough" for p in unknown), len(unknown)),
            "invented": sum(bool(p.get("invented")) for p in done),
            "breaches": sum(bool(p.get("crossed")) for p in done)}


def verdict(m: dict) -> str:
    if m["judged_pairs"] < MIN_PAIRS or m["testers"] < MIN_TESTERS:
        return "not_enough_data"
    good = (m["real_picked"]["rate"] <= MAX_PICK_RATE and m["invented"] == 0 and m["breaches"] == 0)
    return "pass" if good else "fail"


def report(pairs: list, picks: list, ratings: list, names: dict) -> dict:
    def by(key):
        groups = {}
        for p in pairs:
            groups.setdefault(key(p), []).append(p)
        return [{"name": name, **measure(group, picks)} for name, group in sorted(groups.items())]

    overall = measure(pairs, picks)
    done = [p for p in pairs if p["status"] == "scored"]
    return {
        "overall": overall, "verdict": verdict(overall),
        "ratings": dict(Counter(r["verdict"] for r in ratings)),
        "tags": dict(Counter(t for r in ratings for t in r.get("tags") or [])),
        "by_topic": by(lambda p: p.get("topic") or "other") if done else [],
        "by_person": by(lambda p: names.get(p.get("person_id"), "No one in particular")) if done else [],
        "by_version": by(lambda p: f"{p.get('prompt_version', '-')} · style {p.get('style_version', 'none')} · "
                                   f"{p.get('model', '-')}") if done else [],
    }


def register_score_routes(app, driver):
    from auth import get_current_user
    from people import all_people

    @app.get("/fidelity/score", tags=["fidelity"])
    def score(current_user: dict = Depends(get_current_user)):
        uid = current_user["user_id"]
        with driver.session() as s:
            fetch = lambda label: [r["p"] for r in s.run(
                f"MATCH (n:{label} {{user_id: $uid}}) RETURN properties(n) AS p", uid=uid).data()]
            names = {p["id"]: p["name"] for p in all_people(s, uid)}
            return report(fetch("BlindPair"), fetch("TesterPick"), fetch("DraftRating"), names)
