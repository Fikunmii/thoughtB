"""
dates.py: reminders for dates the user chooses, and which people an entry or idea mentions.

A reminder is only ever what the user typed. Email is off unless they ask for it.
"""
import logging
import uuid
from datetime import date, datetime, timezone

from fastapi import Depends, HTTPException
from pydantic import BaseModel

log = logging.getLogger("dates")

SOON_DAYS = 14
REPEATS = ("yearly", "once")


def next_date(day: str, repeat: str, today: date) -> date | None:
    """When the reminder next falls, or None if a one-off has passed."""
    first = date.fromisoformat(day)
    if repeat != "yearly" or first >= today:
        return first if first >= today else None
    for year in (today.year, today.year + 1):
        try:
            candidate = first.replace(year=year)
        except ValueError:          # 29 February in a short year
            candidate = date(year, 2, 28)
        if candidate >= today:
            return candidate


def today_utc() -> date:
    return datetime.now(timezone.utc).date()


def list_dates(session, uid: str, today: date) -> list:
    rows = session.run("""
        MATCH (d:DateReminder {user_id: $uid})
        OPTIONAL MATCH (d)-[:FOR_PERSON]->(p:Person {user_id: $uid})
        RETURN d.id AS id, d.title AS title, d.date AS date, d.repeat AS repeat,
               coalesce(d.email, false) AS email, p.id AS person_id, p.name AS person
    """, uid=uid).data()
    for row in rows:
        upcoming = next_date(row["date"], row["repeat"], today)
        row["next"] = upcoming.isoformat() if upcoming else None
        row["days"] = (upcoming - today).days if upcoming else None
    return sorted(rows, key=lambda r: (r["next"] is None, r["next"] or r["date"]))


def send_due(driver, today: date | None = None) -> int:
    """Email reminders that fall today. Each goes at most once per occurrence."""
    from mailer import send_email

    today = today or today_utc()
    with driver.session() as s:
        rows = s.run("""
            MATCH (d:DateReminder {email: true}) WHERE coalesce(d.sent_for, '') <> $today
            MATCH (u:User {id: d.user_id}) WHERE u.email IS NOT NULL
            OPTIONAL MATCH (d)-[:FOR_PERSON]->(p:Person {user_id: d.user_id})
            RETURN d.id AS id, d.title AS title, d.date AS date, d.repeat AS repeat,
                   u.email AS to, p.name AS person
        """, today=today.isoformat()).data()
    sent = 0
    for row in rows:
        if next_date(row["date"], row["repeat"], today) != today:
            continue
        about = f" ({row['person']})" if row["person"] else ""
        if send_email(row["to"], "A date you asked to be reminded of",
                      f"Today: {row['title']}{about}\n\nYou set this in ThoughtB. Change or delete it under Reminders."):
            with driver.session() as s:
                s.run("MATCH (d:DateReminder {id: $id}) SET d.sent_for = $today", id=row["id"], today=today.isoformat())
            sent += 1
    return sent


def start_date_scheduler(driver):
    from apscheduler.schedulers.background import BackgroundScheduler
    scheduler = BackgroundScheduler(timezone="UTC")
    # hourly from 07:00 UTC, so a failed send is tried again the same day
    scheduler.add_job(send_due, "cron", hour="7-20", args=[driver], max_instances=1, coalesce=True)
    scheduler.start()
    return scheduler


class ReminderIn(BaseModel):
    title: str
    date: str
    repeat: str = "yearly"
    email: bool = False
    person_id: str | None = None


def register_date_routes(app, driver):
    from auth import get_current_user

    @app.get("/dates", tags=["reminders"])
    def dates(user: dict = Depends(get_current_user)):
        with driver.session() as s:
            return {"dates": list_dates(s, user["user_id"], today_utc())}

    @app.post("/dates", tags=["reminders"])
    def add(req: ReminderIn, user: dict = Depends(get_current_user)):
        uid, title = user["user_id"], req.title.strip()[:120]
        try:
            day = date.fromisoformat(req.date).isoformat()
        except ValueError:
            day = None
        if not title or not day or req.repeat not in REPEATS:
            raise HTTPException(status_code=422, detail="Give a title and a date")
        with driver.session() as s:
            if req.person_id and not s.run("MATCH (p:Person {id: $pid, user_id: $uid}) RETURN 1",
                                           pid=req.person_id, uid=uid).single():
                raise HTTPException(status_code=404, detail="Person not found")
            s.run("""
                CREATE (d:DateReminder {id: $id, user_id: $uid, title: $title, date: $date,
                                        repeat: $repeat, email: $email, created_at: datetime()})
                WITH d
                MATCH (p:Person {id: $pid, user_id: $uid})
                CREATE (d)-[:FOR_PERSON]->(p)
            """, id=str(uuid.uuid4()), uid=uid, title=title, date=day, repeat=req.repeat,
                 email=req.email, pid=req.person_id)
        return {"status": "added"}

    @app.delete("/dates/{date_id}", tags=["reminders"])
    def remove(date_id: str, user: dict = Depends(get_current_user)):
        with driver.session() as s:
            s.run("MATCH (d:DateReminder {id: $id, user_id: $uid}) DETACH DELETE d",
                  id=date_id, uid=user["user_id"])
        return {"status": "deleted"}

    @app.get("/people-mentioned", tags=["people"])
    def mentioned(entry: str | None = None, concept: str | None = None, user: dict = Depends(get_current_user)):
        """People named in one entry, or in the user's own entries about one idea."""
        uid = user["user_id"]
        with driver.session() as s:
            if entry:
                rows = s.run("""
                    MATCH (:Entry {id: $entry, user_id: $uid})-[:MENTIONS]->(p:Person {user_id: $uid})
                    WHERE p.id IS NOT NULL
                    RETURN DISTINCT p.id AS id, p.name AS name
                """, entry=entry, uid=uid).data()
            else:
                rows = s.run("""
                    MATCH (e:Entry {user_id: $uid})-[:SURFACES]->(:Concept {label: $concept, user_id: $uid})
                    WHERE coalesce(e.authorship, 'self') = 'self'
                    MATCH (e)-[:MENTIONS]->(p:Person {user_id: $uid}) WHERE p.id IS NOT NULL
                    RETURN p.id AS id, p.name AS name, count(e) AS n ORDER BY n DESC LIMIT 8
                """, concept=concept or "", uid=uid).data()
        return {"people": [{"id": r["id"], "name": r["name"]} for r in rows if r["name"]]}
