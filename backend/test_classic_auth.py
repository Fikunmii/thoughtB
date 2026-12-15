import secrets
import httpx

BASE_URL = "http://127.0.0.1:8000"

# Identifiants temporaires générés automatiquement
email = f"classic.test.{secrets.token_hex(4)}@example.com"
password = secrets.token_urlsafe(18)
wrong_password = secrets.token_urlsafe(18)

def main():
    print("\n===== TEST AUTHENTIFICATION CLASSIQUE =====")
    print("Compte de test :", email)

    with httpx.Client(base_url=BASE_URL, timeout=30) as client:

        # TEST 1 : Inscription classique
        print("\n--- TEST 1 : POST /auth/register ---")

        register_response = client.post(
            "/auth/register",
            json={
                "email": email,
                "password": password,
                "display_name": "Classic Test"
            }
        )

        print("Code HTTP :", register_response.status_code)

        if register_response.status_code != 200:
            print("ÉCHEC :", register_response.text)
            return

        print("RÉUSSI : inscription classique.")

        # TEST 2 : Connexion avec les bons identifiants
        print("\n--- TEST 2 : POST /auth/login ---")

        login_response = client.post(
            "/auth/login",
            json={
                "email": email,
                "password": password
            }
        )

        print("Code HTTP :", login_response.status_code)

        if login_response.status_code != 200:
            print("ÉCHEC :", login_response.text)
            return

        login_data = login_response.json()
        access_token = login_data.get("access_token")

        if not access_token:
            print("ÉCHEC : access_token absent.")
            return

        print("RÉUSSI : connexion classique.")
        print("Access token reçu : True")

        # TEST 3 : Accès au profil avec le JWT
        print("\n--- TEST 3 : GET /auth/me ---")

        me_response = client.get(
            "/auth/me",
            headers={
                "Authorization": f"Bearer {access_token}"
            }
        )

        print("Code HTTP :", me_response.status_code)

        if me_response.status_code != 200:
            print("ÉCHEC :", me_response.text)
            return

        profile = me_response.json()
        print("RÉUSSI : accès au profil.")
        print("E-mail du profil :", profile.get("email"))

        # TEST 4 : Mauvais mot de passe
        print("\n--- TEST 4 : Connexion avec mauvais mot de passe ---")

        wrong_response = client.post(
            "/auth/login",
            json={
                "email": email,
                "password": wrong_password
            }
        )

        print("Code HTTP :", wrong_response.status_code)

        if wrong_response.status_code == 401:
            print("RÉUSSI : connexion refusée (HTTP 401).")
        elif wrong_response.status_code >= 400:
            print("Connexion refusée, mais statut différent de 401.")
            print("À examiner :", wrong_response.text)
        else:
            print("ÉCHEC : le mauvais mot de passe a été accepté.")
            return

    print("\n===== BILAN DES TESTS =====")
    print("Inscription classique : OK")
    print("Connexion classique : OK")
    print("Accès au profil JWT : OK")
    print("Refus du mauvais mot de passe : OK")
    print("\nSTATUT GLOBAL : TESTS RÉUSSIS")


if __name__ == "__main__":
    main()
