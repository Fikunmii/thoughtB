import hashlib
import os
import secrets
import time

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from mailer import send_email

VALID_SECONDS = 30 * 60
RESEND_AFTER_SECONDS = 120


class ForgotRequest(BaseModel):
    email: str


class ResetRequest(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=72)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def register(router, driver, hash_password):
    def _issue(email: str):
        token, now = secrets.token_urlsafe(32), int(time.time())
        with driver.session() as session:
            found = session.run(
                """
                MATCH (u:User) WHERE toLower(u.email) = $email
                  AND coalesce(u.reset_sent_at, 0) < $cutoff
                SET u.reset_hash = $hash, u.reset_expires = $expires, u.reset_sent_at = $now
                RETURN u.email AS email
                """,
                email=email, hash=_digest(token), now=now,
                expires=now + VALID_SECONDS, cutoff=now - RESEND_AFTER_SECONDS,
            ).single()
        if found:
            site = os.getenv("FRONTEND_URL", "https://thoughtbiography.site").strip().rstrip("/")
            send_email(found["email"], "Reset your ThoughtB password",
                       f"Open this link within 30 minutes to choose a new password:\n\n"
                       f"{site}/#reset={token}\n\nIf you didn't ask for this, ignore this email.")

    @router.post("/forgot-password")
    def forgot_password(body: ForgotRequest, tasks: BackgroundTasks):
        # Same answer and timing whether or not the account exists.
        tasks.add_task(_issue, body.email.strip().lower())
        return {"status": "ok"}

    @router.post("/reset-password")
    def reset_password(body: ResetRequest):
        from auth import verify_password  # imported here: auth imports this module

        with driver.session() as session:
            current = session.run(
                "MATCH (u:User {reset_hash: $hash}) WHERE u.reset_expires > $now "
                "RETURN u.password_hash AS pw",
                hash=_digest(body.token), now=int(time.time()),
            ).single()
            if current and current["pw"] and verify_password(body.password, current["pw"]):
                raise HTTPException(400, "That is already your password. Choose a different one.")
            found = session.run(
                """
                MATCH (u:User {reset_hash: $hash}) WHERE u.reset_expires > $now
                SET u.password_hash = $pw
                REMOVE u.reset_hash, u.reset_expires, u.google_sub, u.microsoft_sub
                RETURN u.id AS id
                """,
                hash=_digest(body.token), now=int(time.time()), pw=hash_password(body.password),
            ).single()
        if not found:
            raise HTTPException(400, "This link has expired or was already used. Request a new one.")
        return {"status": "ok"}
