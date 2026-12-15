import torch

from speechbrain.inference.speaker import EncoderClassifier

from voice_identity.config.settings import (
    MODEL_PATH,
    DEVICE
)


class EmbeddingExtractor:

    def __init__(self):

        print("Initialisation de l'extracteur vocal...")

        self.model = EncoderClassifier.from_hparams(
            source=MODEL_PATH,
            savedir=f"{MODEL_PATH}_runtime",
            run_opts={
                "device": DEVICE
            }
        )

        print("Modèle ECAPA-TDNN chargé avec succès.")

    def extract(self, waveform: torch.Tensor) -> torch.Tensor:

        
        if not isinstance(waveform, torch.Tensor):
            raise TypeError(
                "Le signal audio doit être un tenseur PyTorch."
            )

        
        if waveform.ndim != 2:
            raise ValueError(
                "Le signal doit avoir la forme (batch, samples)."
            )

        
        if waveform.shape[0] != 1:
            raise ValueError(
                "Une seule séquence audio est acceptée par extraction."
            )

        
        if waveform.numel() == 0:
            raise ValueError("Le signal audio est vide.")

       
        if not torch.isfinite(waveform).all():
            raise ValueError(
                "Le signal contient des valeurs invalides."
            )

        
        if waveform.abs().max().item() == 0:
            raise ValueError(
                "Impossible d'extraire une empreinte d'un signal silencieux."
            )

        
        waveform = waveform.to(DEVICE)

        with torch.inference_mode():

            embedding = self.model.encode_batch(waveform)

       
        embedding = embedding.squeeze()

        
        if embedding.ndim != 1:
            raise ValueError(
                "Format d'empreinte vocale inattendu."
            )

        if not torch.isfinite(embedding).all():
            raise ValueError(
                "L'empreinte vocale contient des valeurs invalides."
            )

        if torch.linalg.vector_norm(embedding).item() == 0:
            raise ValueError(
                "L'empreinte vocale est nulle."
            )

        return embedding.float()