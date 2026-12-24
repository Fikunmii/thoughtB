import sys
import types

import pytest
from fastapi import APIRouter, HTTPException

import password_reset


class Driver:
    def __init__(self):
        self.writes = 0

    def session(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def run(self, query, **kw):
        if "SET u.password_hash" in query:
            self.writes += 1
        row = {"pw": "hash:current-pass", "id": "u1"}
        return types.SimpleNamespace(single=lambda: row)


def test_reset_rejects_current_password(monkeypatch):
    auth = types.SimpleNamespace(verify_password=lambda plain, hashed: hashed == f"hash:{plain}")
    monkeypatch.setitem(sys.modules, "auth", auth)
    router, driver = APIRouter(), Driver()
    password_reset.register(router, driver, lambda p: f"hash:{p}")
    reset = next(r.endpoint for r in router.routes if r.path == "/reset-password")

    with pytest.raises(HTTPException) as error:
        reset(password_reset.ResetRequest(token="t", password="current-pass"))
    assert error.value.status_code == 400 and driver.writes == 0

    assert reset(password_reset.ResetRequest(token="t", password="a-new-password")) == {"status": "ok"}
    assert driver.writes == 1
