import os

SAMPLE_RATE = 16000

AUDIO_CHANNELS = 1

AUDIO_FORMAT = "wav"


MODEL_SOURCE = "speechbrain/spkrec-ecapa-voxceleb"

MODEL_PATH = "/tmp/ecapa_model"

DEVICE = "cpu"


SIMILARITY_THRESHOLD = float(
    os.getenv("VOICE_SIMILARITY_THRESHOLD", "0.60")
)


if not 0 <= SIMILARITY_THRESHOLD <= 1:
    raise ValueError(
        "SIMILARITY_THRESHOLD doit être compris entre 0 et 1."
    )