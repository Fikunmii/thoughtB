"""Tests for API liveness and database readiness endpoints."""

from contextlib import contextmanager

from fastapi import FastAPI
from fastapi.testclient import TestClient

from health_routes import create_health_router


class FakeDriver:
    def __init__(self, should_fail=False):
        self.should_fail = should_fail

    @contextmanager
    def session(self):
        yield self

    def run(self, query):
        if self.should_fail:
            raise RuntimeError("Database unavailable")


def make_client(should_fail=False):
    app = FastAPI()
    app.include_router(create_health_router(FakeDriver(should_fail)))
    return TestClient(app)


def test_health_preserves_success_response_when_database_is_available():
    response = make_client().get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["database"] == "connected"
    assert response.json()["version"] == "1.0.0"
    assert "timestamp" in response.json()


def test_health_remains_http_200_when_database_is_unavailable():
    response = make_client(should_fail=True).get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["database"] == "unreachable"


def test_readiness_returns_200_when_database_is_available():
    response = make_client().get("/ready")

    assert response.status_code == 200
    assert response.json()["status"] == "ready"
    assert response.json()["database"] == "connected"


def test_readiness_returns_503_when_database_is_unavailable():
    response = make_client(should_fail=True).get("/ready")

    assert response.status_code == 503
    assert response.json()["detail"] == "Database unavailable"
