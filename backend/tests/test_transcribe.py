def test_transcribe_is_registered_and_requires_auth():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from transcribe import router

    app = FastAPI()
    app.include_router(router)
    res = TestClient(app).post("/transcribe", files={"file": ("a.webm", b"x", "audio/webm")})
    assert res.status_code in (401, 403)
