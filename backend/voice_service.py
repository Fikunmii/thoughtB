import os
import json
import math
import tempfile
import secrets

from contextlib import asynccontextmanager
from pathlib import Path

import soundfile as sf
import torch

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    Form,
    HTTPException,
    Header
)

from voice_identity.verification.voice_verifier import VoiceVerifier


MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 Mo
MIN_DURATION = 3
MAX_DURATION = 15
VOICE_EMBEDDING_DIMENSION = 192

VOICE_SERVICE_TOKEN = os.getenv("VOICE_SERVICE_TOKEN")

verifier = None


# ============================================================
# INITIALISATION DU MICROSERVICE
# ============================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    global verifier

    print("Initialisation du microservice vocal...")

    verifier = VoiceVerifier()

    print("Microservice vocal prêt.")

    yield

    print("Arrêt du microservice vocal.")


app = FastAPI(
    title="ThoughtBiography Voice Service",
    description="Microservice de reconnaissance biométrique vocale ECAPA-TDNN",
    version="1.0.0",
    lifespan=lifespan
)


# ============================================================
# VÉRIFICATION DE L'ÉTAT DU MICROSERVICE
# ============================================================

@app.get("/health")
def health():
    return {
        "service": "voice_identity",
        "status": "online",
        "model": "ECAPA-TDNN",
        "loaded": verifier is not None
    }


# ============================================================
# EXTRACTION D'UNE EMPREINTE VOCALE
# ============================================================

@app.post("/voice/extract-embedding")
async def extract_embedding(
    audio: UploadFile = File(...),
    x_voice_service_token: str = Header(default="")
):

    # Vérification du token interne
    if (
        not VOICE_SERVICE_TOKEN
        or not secrets.compare_digest(
            x_voice_service_token,
            VOICE_SERVICE_TOKEN
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Authentification du service vocal échouée."
        )

    if verifier is None:
        raise HTTPException(
            status_code=503,
            detail="Le modèle vocal n'est pas disponible."
        )

    if not audio.filename:
        raise HTTPException(
            status_code=400,
            detail="Aucun fichier audio fourni."
        )

    if Path(audio.filename).suffix.lower() != ".wav":
        raise HTTPException(
            status_code=400,
            detail="Le fichier doit être au format WAV."
        )

    temp_path = None

    try:
        content = await audio.read(MAX_FILE_SIZE + 1)

        if not content:
            raise HTTPException(
                status_code=400,
                detail="Le fichier audio est vide."
            )

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Fichier audio trop volumineux."
            )

        with tempfile.NamedTemporaryFile(
            suffix=".wav",
            delete=False
        ) as temp_file:

            temp_file.write(content)
            temp_path = temp_file.name

        audio_info = sf.info(temp_path)

        if audio_info.format != "WAV":
            raise HTTPException(
                status_code=400,
                detail="Format WAV invalide."
            )

        if audio_info.duration < MIN_DURATION:
            raise HTTPException(
                status_code=400,
                detail="L'enregistrement doit durer au moins 3 secondes."
            )

        if audio_info.duration > MAX_DURATION:
            raise HTTPException(
                status_code=400,
                detail="L'enregistrement ne doit pas dépasser 15 secondes."
            )

        # Extraction de l'empreinte
        embedding = verifier.extract_embedding(temp_path)

        embedding_list = (
            embedding.detach()
            .cpu()
            .tolist()
        )

        return {
            "success": True,
            "model": "ECAPA-TDNN",
            "embedding_dimension": len(embedding_list),
            "embedding": embedding_list
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=422,
            detail="Impossible de traiter cet enregistrement vocal."
        )

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)

        await audio.close()


# ============================================================
# VÉRIFICATION BIOMÉTRIQUE VOCALE
# ============================================================

@app.post("/voice/verify")
async def verify_voice(
    audio: UploadFile = File(...),
    reference_embedding: str = Form(...),
    x_voice_service_token: str = Header(default="")
):

    # 1. Authentification du backend principal
    if (
        not VOICE_SERVICE_TOKEN
        or not secrets.compare_digest(
            x_voice_service_token,
            VOICE_SERVICE_TOKEN
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Authentification du service vocal échouée."
        )

    if verifier is None:
        raise HTTPException(
            status_code=503,
            detail="Le modèle vocal n'est pas disponible."
        )

    if not audio.filename:
        raise HTTPException(
            status_code=400,
            detail="Aucun fichier audio fourni."
        )

    if Path(audio.filename).suffix.lower() != ".wav":
        raise HTTPException(
            status_code=400,
            detail="Le fichier doit être au format WAV."
        )

    temp_path = None

    try:
        # 2. Validation de l'empreinte de référence
        try:
            reference_values = json.loads(reference_embedding)

            if (
                not isinstance(reference_values, list)
                or len(reference_values) != VOICE_EMBEDDING_DIMENSION
                or not all(
                    isinstance(value, (int, float))
                    and not isinstance(value, bool)
                    and math.isfinite(value)
                    for value in reference_values
                )
            ):
                raise ValueError()

            reference_tensor = torch.tensor(
                reference_values,
                dtype=torch.float32
            )

            if torch.linalg.vector_norm(reference_tensor).item() == 0:
                raise ValueError()

        except (ValueError, TypeError, json.JSONDecodeError):
            raise HTTPException(
                status_code=422,
                detail="Empreinte vocale de référence invalide."
            )

        # 3. Lecture de l'enregistrement audio
        content = await audio.read(MAX_FILE_SIZE + 1)

        if not content:
            raise HTTPException(
                status_code=400,
                detail="Le fichier audio est vide."
            )

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Fichier audio trop volumineux."
            )

        # 4. Création d'un fichier temporaire
        with tempfile.NamedTemporaryFile(
            suffix=".wav",
            delete=False
        ) as temp_file:

            temp_file.write(content)
            temp_path = temp_file.name

        # 5. Validation du format et de la durée
        audio_info = sf.info(temp_path)

        if audio_info.format != "WAV":
            raise HTTPException(
                status_code=400,
                detail="Format WAV invalide."
            )

        if not MIN_DURATION <= audio_info.duration <= MAX_DURATION:
            raise HTTPException(
                status_code=400,
                detail="La durée doit être comprise entre 3 et 15 secondes."
            )

        # 6. Extraction de la nouvelle empreinte
        test_embedding = verifier.extract_embedding(temp_path)

        test_embedding = (
            test_embedding.detach()
            .cpu()
            .float()
        )

        # 7. Comparaison des deux empreintes
        result = verifier.compare_embeddings(
            reference_tensor,
            test_embedding
        )

        # 8. Résultat de la vérification
        return {
            "success": True,
            "model": "ECAPA-TDNN",
            **result
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=422,
            detail="Impossible de vérifier cet enregistrement vocal."
        )

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)

        await audio.close()
