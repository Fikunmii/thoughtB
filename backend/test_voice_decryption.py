import sys
import auth

EMAIL = "voice.test.95613bd1@example.com"


def main():
    print("\n===== TEST DE DÉCHIFFREMENT NEO4J =====\n")

    
    with auth.driver.session() as session:
        result = session.run(
            """
            MATCH (u:User {email: $email})
            RETURN
                u.id AS user_id,
                u.email AS email,
                u.voice_embedding_encrypted AS ciphertext,
                u.voice_embedding_nonce AS nonce,
                u.voice_model AS model
            """,
            email=EMAIL
        )

        user = result.single()

    if user is None:
        print("ERREUR : utilisateur introuvable dans Neo4j.")
        return

    user_id = user["user_id"]
    ciphertext = user["ciphertext"]
    nonce = user["nonce"]

    print("Utilisateur trouvé :", user["email"])
    print("Modèle vocal :", user["model"])
    print("Ciphertext présent :", bool(ciphertext))
    print("Nonce présent :", bool(nonce))

    if not ciphertext or not nonce:
        print("ERREUR : données chiffrées incomplètes.")
        return

    
    try:
        embedding = auth.decrypt_voice_embedding(
            ciphertext,
            nonce,
            user_id
        )

        print("\nDéchiffrement réussi !")
        print("Dimension du vecteur :", len(embedding))
        print("Valeurs numériques :", all(
            isinstance(value, (int, float))
            for value in embedding
        ))

        if len(embedding) != 192:
            print("ERREUR : dimension incorrecte.")
            return

        print("\nSTATUT : TEST RÉUSSI")

    except Exception as error:
        print("\nÉCHEC DU DÉCHIFFREMENT")
        print("Type d'erreur :", type(error).__name__)
        print("Détail :", str(error))
        sys.exit(1)


if __name__ == "__main__":
    main()
