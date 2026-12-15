import sys
import auth

EMAIL = "voice.test.95613bd1@example.com"


def main():
    print("\n===== TEST D'INTÉGRITÉ AES-256-GCM =====\n")

  
    with auth.driver.session() as session:
        result = session.run(
            """
            MATCH (u:User {email: $email})
            RETURN
                u.id AS user_id,
                u.voice_embedding_encrypted AS ciphertext,
                u.voice_embedding_nonce AS nonce
            """,
            email=EMAIL
        )
        user = result.single()

    if user is None:
        print("ERREUR : utilisateur introuvable.")
        sys.exit(1)

    user_id = user["user_id"]
    ciphertext = user["ciphertext"]
    nonce = user["nonce"]

    if not ciphertext or not nonce:
        print("ERREUR : données chiffrées manquantes.")
        sys.exit(1)

    print("Données récupérées depuis Neo4j : OK")

    print("\n--- TEST 1 : modification du ciphertext ---")

    modified = ("A" if ciphertext[0] != "A" else "B") + ciphertext[1:]

    try:
        auth.decrypt_voice_embedding(
            modified,
            nonce,
            user_id
        )
        print("ÉCHEC : le ciphertext modifié a été accepté.")
        sys.exit(1)

    except ValueError:
        print("RÉUSSI : le déchiffrement a rejeté le ciphertext modifié.")

    
    print("\n--- TEST 2 : mauvais identifiant utilisateur ---")

    wrong_user_id = "another-user-id"

    try:
        auth.decrypt_voice_embedding(
            ciphertext,
            nonce,
            wrong_user_id
        )
        print("ÉCHEC : le mauvais identifiant a été accepté.")
        sys.exit(1)

    except ValueError:
        print("RÉUSSI : le déchiffrement a rejeté le mauvais identifiant.")

    print("\n===== BILAN =====")
    print("Altération du ciphertext : PROTÉGÉE")
    print("Isolation par user_id : PROTÉGÉE")
    print("\nSTATUT GLOBAL : TESTS RÉUSSIS")


if __name__ == "__main__":
    main()
