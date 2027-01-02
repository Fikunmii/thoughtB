import os
import uuid

import pytest

if os.getenv("NEO4J_INTEGRATION") != "1":
    collect_ignore_glob = ["test_*.py"]
else:
    from fastapi.testclient import TestClient

    from . import fake_app

    @pytest.fixture
    def client():
        return TestClient(fake_app.app)

    @pytest.fixture
    def users(client):
        return [fake_app.make_user(client, f"{uuid.uuid4().hex}@example.com") for _ in range(2)]

    @pytest.fixture
    def calls():
        fake_app.CALLS.clear()
        return fake_app.CALLS
