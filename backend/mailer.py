"""Transactional email through SendByte's HTTPS API (Railway blocks SMTP below Pro)."""
import json
import os
import urllib.request


def send_email(to: str, subject: str, text: str) -> bool:
    """Best-effort send. Returns False, and logs why, if it could not be queued."""
    key = os.getenv("SENDBYTE_API_KEY", "")
    if not key:
        print("[mail] SENDBYTE_API_KEY not set, email not sent")
        return False
    html = "<p style='white-space:pre-wrap;font-family:sans-serif'>" + (
        text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")) + "</p>"
    body = {"from": os.getenv("EMAIL_FROM", "ThoughtB <hello@thoughtbiography.site>"),
            "to": to, "subject": subject, "html": html}
    request = urllib.request.Request(
        "https://api.sendbyte.africa/v1/emails", json.dumps(body).encode(),
        {"Authorization": f"Bearer {key}", "Content-Type": "application/json",
         "User-Agent": "ThoughtB/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=10):
            return True
    except Exception as error:
        print(f"[mail] send failed: {error}")
        return False
