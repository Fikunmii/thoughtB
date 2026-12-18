"""Health and readiness endpoints for the ThoughtB API."""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException


def create_health_router(driver):
    router = APIRouter(tags=["system"])

    def database_is_available():
        try:
            with driver.session() as session:
                session.run("RETURN 1")
            return True
        except Exception:
            return False

    @router.get("/health")
    def health():
        """Liveness check used by the frontend connection indicator."""
        db = "connected" if database_is_available() else "unreachable"

        return {
            "status": "ok",
            "database": db,
            "version": "1.0.0",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    @router.get("/ready")
    def readiness():
        """Readiness check: HTTP 503 when the database is unavailable."""
        if not database_is_available():
            raise HTTPException(
                status_code=503,
                detail="Database unavailable",
            )

        return {
            "status": "ready",
            "database": "connected",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    return router
