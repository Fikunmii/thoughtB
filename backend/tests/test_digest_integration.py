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



def test_postmark_digest_delivery_success(monkeypatch):
    from types import SimpleNamespace

    monkeypatch.setenv("POSTMARK_SERVER_TOKEN", "test-token")
    monkeypatch.setenv("POSTMARK_FROM_ADDRESS", "digest@thoughtbio.site")

    captured = {}

    def fake_post(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {"ErrorCode": 0, "MessageID": "test-message"},
        )

    monkeypatch.setattr(digest.requests, "post", fake_post)

    assert digest.send_digest_email(
        "reader@example.com", "Reader", "<p>Hello</p>", "Hello"
    ) is True

    assert captured["url"] == digest.POSTMARK_URL
    assert captured["kwargs"]["headers"]["X-Postmark-Server-Token"] == "test-token"
    assert captured["kwargs"]["json"]["From"] == "digest@thoughtbio.site"


def test_postmark_digest_delivery_rejection_returns_false(monkeypatch):
    from types import SimpleNamespace

    monkeypatch.setenv("POSTMARK_SERVER_TOKEN", "test-token")
    monkeypatch.setenv("POSTMARK_FROM_ADDRESS", "digest@thoughtbio.site")

    monkeypatch.setattr(
        digest.requests,
        "post",
        lambda *args, **kwargs: SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {"ErrorCode": 300, "Message": "Sender signature not found"},
        ),
    )

    assert digest.send_digest_email(
        "reader@example.com", "Reader", "<p>Hello</p>", "Hello"
    ) is False


def test_postmark_digest_delivery_missing_configuration_returns_false(monkeypatch):
    monkeypatch.delenv("POSTMARK_SERVER_TOKEN", raising=False)
    monkeypatch.delenv("POSTMARK_FROM_ADDRESS", raising=False)

    def unexpected_post(*args, **kwargs):
        raise AssertionError("Postmark must not be called without configuration")

    monkeypatch.setattr(digest.requests, "post", unexpected_post)

    assert digest.send_digest_email(
        "reader@example.com", "Reader", "<p>Hello</p>", "Hello"
    ) is False


def test_failed_digest_does_not_update_last_sent(monkeypatch):
    class UnexpectedSession:
        def __enter__(self):
            raise AssertionError("Failed delivery must not write last_sent")

        def __exit__(self, *args):
            return False

    class UnexpectedDriver:
        def session(self):
            return UnexpectedSession()

    data = {
        "email": "reader@example.com",
        "display_name": "Reader",
        "new_contradictions": [],
        "shifted_tensions": [],
        "reappeared_concepts": [],
        "milestones": [],
    }

    monkeypatch.setattr(digest, "get_digest_data", lambda user_id: data)
    monkeypatch.setattr(digest, "generate_digest_narrative", lambda data: "A summary")
    monkeypatch.setattr(digest, "build_digest_html", lambda data, narrative: "<p>Summary</p>")
    monkeypatch.setattr(digest, "build_digest_text", lambda data, narrative: "Summary")
    monkeypatch.setattr(digest, "send_digest_email", lambda *args: False)
    monkeypatch.setattr(digest, "driver", UnexpectedDriver())

    result = digest.process_user_digest("user-123", force=True)

    assert result["status"] == "failed"


def test_scheduler_uses_each_users_local_timezone(monkeypatch):
    from datetime import datetime, timezone

    class FakeResult:
        def data(self):
            return [
                {
                    "user_id": "lagos-user",
                    "day": "sunday",
                    "hour": 8,
                    "timezone": "Africa/Lagos",
                    "last_sent": None,
                },
                {
                    "user_id": "london-user",
                    "day": "sunday",
                    "hour": 8,
                    "timezone": "Europe/London",
                    "last_sent": None,
                },
            ]

    class FakeSession:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def run(self, *args, **kwargs):
            return FakeResult()

    class FakeDriver:
        def session(self):
            return FakeSession()

    processed = []
    monkeypatch.setattr(digest, "driver", FakeDriver())
    monkeypatch.setattr(
        digest, "process_user_digest",
        lambda user_id: processed.append(user_id) or {"status": "sent"}
    )

    # Sunday at 07:00 UTC is 08:00 in Lagos.
    digest._hourly_digest_check(
        datetime(2026, 12, 20, 7, 0, tzinfo=timezone.utc)
    )

    assert processed == ["lagos-user"]


def test_invalid_digest_timezone_is_rejected():
    from fastapi import HTTPException

    settings = digest.DigestSettings(timezone="Not/A_Real_Timezone")

    try:
        digest.update_digest_settings(
            settings,
            current_user={"user_id": "user-123"},
        )
    except HTTPException as exc:
        assert exc.status_code == 400
        assert "IANA timezone" in exc.detail
    else:
        raise AssertionError("Invalid timezone should be rejected")
