import soundfile as sf
import torch
import torch.nn.functional as F

from speechbrain.inference.speaker import EncoderClassifier


SIMILARITY_THRESHOLD = 0.60
MODEL_SOURCE = "speechbrain/spkrec-ecapa-voxceleb"
MODEL_PATH = "/tmp/ecapa_model"


class VoiceVerification:

    def __init__(self):
        print("Chargement du modèle ECAPA-TDNN...")

        self.model = EncoderClassifier.from_hparams(
            source=MODEL_SOURCE,
            savedir=MODEL_PATH,
            run_opts={"device": "cpu"}
        )

        print("Modèle chargé avec succès.")

    def extract_embedding(self, audio_path):
        audio, sample_rate = sf.read(audio_path)

        if sample_rate != 16000:
            raise ValueError("Le fichier audio doit être à 16000 Hz.")

        waveform = torch.tensor(
            audio,
            dtype=torch.float32
        ).unsqueeze(0)

        with torch.no_grad():
            embedding = self.model.encode_batch(waveform)

        return embedding.squeeze()

    def compare(self, reference_audio, test_audio):
        reference_embedding = self.extract_embedding(reference_audio)
        test_embedding = self.extract_embedding(test_audio)

        similarity = F.cosine_similarity(
            reference_embedding.unsqueeze(0),
            test_embedding.unsqueeze(0)
        ).item()

        is_match = similarity >= SIMILARITY_THRESHOLD

        return {
            "similarity": round(similarity, 4),
            "threshold": SIMILARITY_THRESHOLD,
            "verified": is_match,
            "status": (
                "MATCH_PROVISOIRE"
                if is_match
                else "NON_MATCH_PROVISOIRE"
            )
        }


if __name__ == "__main__":
    verifier = VoiceVerification()

    result = verifier.compare(
        "/tmp/voice1.wav",
        "/tmp/voice2.wav"
    )

    print("\n===== RÉSULTAT DE VÉRIFICATION =====")
    print("Similarité :", result["similarity"])
    print("Seuil :", result["threshold"])
    print("Identité acceptée provisoirement :", result["verified"])
    print("Statut :", result["status"])