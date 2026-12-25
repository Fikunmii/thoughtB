"""
POST /transcribe: Whisper voice transcription (on Groq) for the journal recorder.
Audio is written to a temp file for the API call and deleted afterwards.
"""

import os
import tempfile
from pathlib import Path
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
import openai

from auth import require_subscription

# Supported audio formats by Whisper
SUPPORTED_FORMATS = {
    "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg",
    "audio/wav", "audio/x-wav", "audio/flac", "audio/m4a",
    "video/webm",  # Chrome records as video/webm even for audio-only
}

SUPPORTED_EXTENSIONS = {
    ".webm", ".ogg", ".mp3", ".mp4", ".wav", ".flac", ".m4a"
}

GROQ_BASE_URL = "https://api.groq.com/openai/v1"
MODEL = "whisper-large-v3-turbo"

router = APIRouter()


@router.post("/transcribe")
def transcribe_audio(
    file: UploadFile = File(...),
    current_user: dict = Depends(require_subscription),
):
    """
    Accept an audio file upload and return its transcript.
    
    Request: multipart/form-data with 'file' field
    Response: { "transcript": "...", "duration_hint": "..." }
    """
    
    # Read per request: a missing key must not stop the whole API from starting
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Voice transcription is not configured")
    
    # Validate content type
    content_type = file.content_type or ""
    if content_type not in SUPPORTED_FORMATS:
        # Be lenient — check extension as fallback
        ext = Path(file.filename or "").suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported audio format: {content_type}. "
                       f"Supported: webm, ogg, mp3, mp4, wav, flac, m4a"
            )
    
    # Read file into memory
    audio_bytes = file.file.read()
    
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Empty audio file received")
    
    # Whisper has a 25MB limit
    if len(audio_bytes) > 25 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="Audio file exceeds 25MB limit. Please record a shorter memo."
        )
    
    # Write to a temp file (Whisper API requires a file object)
    # Use the correct extension so Whisper knows the format
    ext = Path(file.filename or "audio.webm").suffix or ".webm"
    
    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name
        
        # Call Whisper
        with open(tmp_path, "rb") as audio_file:
            response = openai.OpenAI(api_key=api_key, base_url=GROQ_BASE_URL, timeout=60).audio.transcriptions.create(
                model=MODEL,
                file=audio_file,
                response_format="text",
                # Prompt helps Whisper understand it's personal reflection
                prompt=(
                    "This is a personal journal entry or voice memo. "
                    "The speaker may discuss philosophical ideas, personal reflections, "
                    "emotions, or abstract concepts. Transcribe accurately including "
                    "natural pauses and hesitations."
                )
            )
        
        transcript = response if isinstance(response, str) else response.text
        transcript = transcript.strip()
        
        if not transcript:
            raise HTTPException(
                status_code=422,
                detail="No speech detected in audio. Please try again."
            )
        
        word_count = len(transcript.split())
        
        return {"transcript": transcript, "word_count": word_count, "status": "success"}
    
    except openai.APIError as e:
        print(f"[transcribe] Whisper error: {type(e).__name__}")
        raise HTTPException(status_code=502, detail="Transcription service error")
    
    finally:
        # Always clean up temp file
        try:
            os.unlink(tmp_path)
        except Exception:
            pass

