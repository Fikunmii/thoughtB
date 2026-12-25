import io

import transcribe


def test_transcribe_is_registered_and_requires_auth():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from transcribe import router

    app = FastAPI()
    app.include_router(router)
    res = TestClient(app).post("/transcribe", files={"file": ("a.webm", b"x", "audio/webm")})
    assert res.status_code in (401, 403)


def test_voice_goes_to_groq(monkeypatch):
    seen = {}

    class Client:
        def __init__(self, **kwargs):
            seen.update(kwargs)
            self.audio = self.transcriptions = self

        def create(self, **kwargs):
            seen.update(kwargs)
            return "hello there"

    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    monkeypatch.setattr(transcribe.openai, "OpenAI", Client)
    upload = type("U", (), {"content_type": "audio/webm", "filename": "a.webm", "file": io.BytesIO(b"x")})()
    assert transcribe.transcribe_audio(upload, {})["transcript"] == "hello there"
    assert seen["base_url"] == "https://api.groq.com/openai/v1"
    assert seen["model"] == "whisper-large-v3-turbo" and seen["api_key"] == "test-key"
