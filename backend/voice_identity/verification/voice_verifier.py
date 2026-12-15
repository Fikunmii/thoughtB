import torch
import torch.nn.functional as F

from voice_identity.config.settings import SIMILARITY_THRESHOLD
from voice_identity.audio.audio_processor import AudioProcessor
from voice_identity.embeddings.embedding_extractor import EmbeddingExtractor


class VoiceVerifier:

    def __init__(self):

        print("Initialisation du système de vérification vocale...")

        
        self.audio_processor = AudioProcessor()

       
        self.embedding_extractor = EmbeddingExtractor()

        
        self.threshold = SIMILARITY_THRESHOLD

        print("Système de vérification vocale initialisé.")

    def extract_embedding(self, audio_path: str) -> torch.Tensor:

        
        waveform = self.audio_processor.load_audio(audio_path)

        
        embedding = self.embedding_extractor.extract(waveform)

        return embedding

    def compare_embeddings(
        self,
        reference_embedding: torch.Tensor,
        test_embedding: torch.Tensor
    ) -> dict:

        
        if reference_embedding.ndim != 1 or test_embedding.ndim != 1:
            raise ValueError("Les empreintes doivent être des vecteurs 1D.")

        if reference_embedding.shape != test_embedding.shape:
            raise ValueError("Les empreintes doivent avoir la même dimension.")

        
        if not torch.isfinite(reference_embedding).all():
            raise ValueError("L'empreinte de référence contient des valeurs invalides.")

        if not torch.isfinite(test_embedding).all():
            raise ValueError("L'empreinte de test contient des valeurs invalides.")

        
        if torch.linalg.vector_norm(reference_embedding).item() == 0:
            raise ValueError("L'empreinte de référence est nulle.")

        if torch.linalg.vector_norm(test_embedding).item() == 0:
            raise ValueError("L'empreinte de test est nulle.")

        
        similarity = F.cosine_similarity(
            reference_embedding.unsqueeze(0),
            test_embedding.unsqueeze(0),
            dim=1
        ).item()

       
        is_match = similarity >= self.threshold

        return {
            "similarity": round(similarity, 4),
            "threshold": self.threshold,
            "verified": is_match,
            "status": (
                "MATCH_PROVISOIRE"
                if is_match
                else "NON_MATCH_PROVISOIRE"
            )
        }

    def compare(
        self,
        reference_audio: str,
        test_audio: str
    ) -> dict:

       
        reference_embedding = self.extract_embedding(reference_audio)

        
        test_embedding = self.extract_embedding(test_audio)

        
        return self.compare_embeddings(
            reference_embedding,
            test_embedding
        )