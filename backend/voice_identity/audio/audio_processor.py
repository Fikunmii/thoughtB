import soundfile as sf
import torch

from pathlib import Path
from scipy.signal import resample_poly
from math import gcd

from voice_identity.config.settings import SAMPLE_RATE


class AudioProcessor:

    def __init__(self):
        self.sample_rate = SAMPLE_RATE

    def load_audio(self, audio_path: str) -> torch.Tensor:

        audio_path = Path(audio_path)

        if not audio_path.exists():
            raise FileNotFoundError(
                f"Fichier audio introuvable : {audio_path}"
            )

        audio, sample_rate = sf.read(audio_path)

        if sample_rate <= 0:
            raise ValueError("Fréquence audio invalide.")

        if audio.size == 0:
            raise ValueError("Le fichier audio est vide.")

        waveform = torch.tensor(
            audio,
            dtype=torch.float32
        )

        if waveform.ndim == 2:
            waveform = waveform.mean(dim=1)

        if waveform.ndim != 1:
            raise ValueError("Format audio non pris en charge.")

        if not torch.isfinite(waveform).all():
            raise ValueError(
                "Le signal audio contient des valeurs invalides."
            )

        max_amplitude = waveform.abs().max()

        if max_amplitude == 0:
            raise ValueError("Le signal audio est silencieux.")

        waveform = waveform / max_amplitude

        if sample_rate != self.sample_rate:

            divisor = gcd(sample_rate, self.sample_rate)

            up = self.sample_rate // divisor
            down = sample_rate // divisor

            resampled = resample_poly(
                waveform.numpy(),
                up,
                down
            )

            waveform = torch.tensor(
                resampled,
                dtype=torch.float32
            )

        
        return waveform.unsqueeze(0)
