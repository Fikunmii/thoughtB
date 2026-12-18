"""Tests for Digest API integration and scheduler lifecycle."""

import os

from fastapi import FastAPI

# Supply test-only values while importing modules that require configuration.
_test_env_names = ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "JWT_SECRET_KEY")
_original_env = {name: os.environ.get(name) for name in _test_env_names}

try:
    os.environ.update({
        "NEO4J_URI": "bolt://test.invalid:7687",
        "NEO4J_USER": "test-user",
        "NEO4J_PASSWORD": "test-password",
        "JWT_SECRET_KEY": "test-only-secret-" + "x" * 48,
    })
    import digest
finally:
    for name, value in _original_env.items():
        if value is None:
            os.environ.pop(name, None)
        else:
            os.environ[name] = value


def test_digest_clients_are_injected_from_main_application():
    database_driver = object()
    claude_client = object()

    digest.configure_digest_clients(database_driver, claude_client)

    assert digest.driver is database_driver
    assert digest.claude is claude_client


def test_digest_routes_are_registered():
    app = FastAPI()
    database_driver = object()
    claude_client = object()

    digest.register_digest_routes(app, database_driver, claude_client)

    paths = set(app.openapi()["paths"])

    assert "/digest/settings" in paths
    assert "/digest/preview" in paths
    assert "/digest/test" in paths
    assert "/digest/unsubscribe" in paths
    assert "/digest/send-now" in paths
    assert digest.driver is database_driver
    assert digest.claude is claude_client


class FakeScheduler:
    instances = []

    def __init__(self, timezone):
        self.timezone = timezone
        self.running = False
        self.jobs = []
        self.instances.append(self)

    def add_job(self, func, trigger, **kwargs):
        self.jobs.append((func, trigger, kwargs))

    def start(self):
        self.running = True

    def shutdown(self, wait=True):
        self.running = False


def test_scheduler_starts_once_and_stops_cleanly(monkeypatch):
    FakeScheduler.instances = []
    monkeypatch.setattr(digest, "BackgroundScheduler", FakeScheduler)
    monkeypatch.setattr(digest, "_scheduler", None)

    digest.start_digest_scheduler()

    scheduler = digest._scheduler
    assert scheduler is not None
    assert scheduler.running
    assert scheduler.timezone == "UTC"
    assert len(scheduler.jobs) == 1
    assert scheduler.jobs[0][0] is digest._hourly_digest_check

    digest.start_digest_scheduler()
    assert digest._scheduler is scheduler
    assert len(FakeScheduler.instances) == 1

    digest.stop_digest_scheduler()

    assert not scheduler.running
    assert digest._scheduler is None


def test_scheduler_can_restart_after_shutdown(monkeypatch):
    FakeScheduler.instances = []
    monkeypatch.setattr(digest, "BackgroundScheduler", FakeScheduler)
    monkeypatch.setattr(digest, "_scheduler", None)

    digest.start_digest_scheduler()
    first_scheduler = digest._scheduler

    digest.stop_digest_scheduler()
    digest.start_digest_scheduler()

    second_scheduler = digest._scheduler

    assert second_scheduler is not first_scheduler
    assert second_scheduler.running
    assert len(FakeScheduler.instances) == 2

    digest.stop_digest_scheduler()
