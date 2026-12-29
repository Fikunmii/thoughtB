"""
biography_about.py: the parts of a biography built from what the user confirmed:
who they are, and the people they chose to include.
"""
import logging

from boundaries import RULE, all_boundaries, breaks
from identity import list_statements
from people import all_people, list_facts

log = logging.getLogger("biography")

# Lines that may appear in a biography. Mixed feelings, things unsaid, friction, limits,
# trust and what matters to the other person stay out of a document that can be shared.
SHOWN = ("bond", "owe", "expect", "around", "tone", "support", "story", "repair", "hope", "dates", "shaped")

RULES = ("\n\nFor this section use only the confirmed lines given. Add no events, motives or feelings, and say nothing "
         "about another person beyond what a line says. A dated line describes that time. If a relationship has "
         "ended or the person has passed away, do not write as though it continues.")


def gather(session, uid: str, person_ids: list) -> dict:
    statements = [x["text"] for x in list_statements(session, uid) if x["status"] == "confirmed"]
    people = []
    for person in all_people(session, uid):
        if person["id"] not in person_ids:
            continue
        lines = [f"{f['field']}{', ' + f['happened_on'] if f['happened_on'] else ''}: {f['text']}"
                 for f in list_facts(session, uid, person["id"])
                 if f["status"] == "confirmed" and f["field"] in SHOWN]
        if lines:
            people.append({"name": person["name"], "role": person["role"], "status": person["status"], "lines": lines})
    return {"statements": statements, "people": people, "limits": all_boundaries(session, uid)}


def prompts(about: dict) -> list:
    """(section name, heading, request) for each part there is material for."""
    out = []
    if about["statements"]:
        out.append(("about", "Who they say they are",
                    "Write about 180 words on what this writer holds true about themselves. They confirmed each line:\n"
                    + "\n".join(f"- {s}" for s in about["statements"])))
    if about["people"]:
        blocks = "\n\n".join(f"{p['name']} ({p['role'] or 'role not given'}, {p['status']}):\n"
                             + "\n".join(f"- {line}" for line in p["lines"]) for p in about["people"])
        out.append(("relationships", "Their people",
                    "Write about 250 words on the writer and these people, from the writer's side only:\n" + blocks))
    return out


def write(claude, model: str, system: str, request: str, limits: list) -> str:
    """One section, checked against the user's limits before anything is shown."""
    response = claude.messages.create(model=model, max_tokens=600, system=system + RULES + RULE,
                                      messages=[{"role": "user", "content": request}])
    text = response.content[0].text.strip()
    if breaks(claude, model, limits, request, text):
        return "This part was left out because it would cross a limit you set."
    return text
