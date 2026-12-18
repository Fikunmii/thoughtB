"""Centralised, fail-closed configuration for the ThoughtB backend."""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent

# Load local development files without overriding variables injected by Railway.
load_dotenv(BASE_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


def required_env(name: str) -> str:
    """Return a required environment variable or fail with a safe error."""
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(
            f"Required environment variable {name} is not configured."
        )
    return value


def validate_jwt_secret(secret: str) -> str:
    """Reject missing, short, and known-placeholder JWT signing secrets."""
    if not secret or len(secret.encode("utf-8")) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must contain at least 32 bytes. Generate it with secrets.token_hex(32)."
        )

    placeholders = {
        "change-this-in-production-use-openssl-rand-hex-32",
        "secret",
        "changeme",
        "your-secret-key",
    }
    if secret.strip().lower() in placeholders:
        raise RuntimeError(
            "JWT_SECRET_KEY is a known placeholder and cannot be used."
        )
    return secret


NEO4J_URI = required_env("NEO4J_URI")
NEO4J_USER = required_env("NEO4J_USER")
NEO4J_PASSWORD = required_env("NEO4J_PASSWORD")


def get_jwt_secret() -> str:
    """Return a validated JWT signing secret for authentication services."""
    return validate_jwt_secret(required_env("JWT_SECRET_KEY"))
