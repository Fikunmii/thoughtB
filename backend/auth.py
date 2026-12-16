import os
import time
import uuid
import base64
import hashlib
import re
import math
import json

from pathlib import Path
from datetime import datetime, timedelta, timezone

import httpx

from dotenv import load_dotenv
from neo4j import GraphDatabase

from fastapi import (
    APIRouter,
    HTTPException,
    Depends,
    status,
    UploadFile,
    File,
    Form,
)

from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials,
)

from pydantic import BaseModel, EmailStr
from passlib.context import CryptContext
from jose import JWTError, jwt

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from google.oauth2 import id_token
from google.auth.transport.requests import Request


# ============================================================
# ENVIRONMENT CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env")
load_dotenv(BACKEND_DIR / ".voice-service.env")
load_dotenv(BACKEND_DIR / ".voice-encryption.env")


NEO4J_URI = os.getenv("NEO4J_URI")
NEO4J_USER = os.getenv("NEO4J_USER")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")


SECRET_KEY = os.getenv(
    "JWT_SECRET_KEY",
    "change-this-in-production-use-openssl-rand-hex-32"
)

ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24
REFRESH_TOKEN_EXPIRE_DAYS = 30


# ============================================================
# VOICE CONFIGURATION
# ============================================================

VOICE_SERVICE_URL = os.getenv(
    "VOICE_SERVICE_URL",
    "http://127.0.0.1:8001"
).rstrip("/")

VOICE_SERVICE_TOKEN = os.getenv("VOICE_SERVICE_TOKEN")

VOICE_ENCRYPTION_KEY = os.getenv("VOICE_ENCRYPTION_KEY")

VOICE_EMBEDDING_DIMENSION = 192

VOICE_MAX_FILE_SIZE = 10 * 1024 * 1024

VOICE_MODEL_NAME = "ECAPA-TDNN"

VOICE_SERVICE_TIMEOUT = 60.0


# ============================================================
# AUTHENTICATION CONFIGURATION
# ============================================================

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

bearer = HTTPBearer()

driver = GraphDatabase.driver(
    NEO4J_URI,
    auth=(NEO4J_USER, NEO4J_PASSWORD)
)

router = APIRouter(
    prefix="/auth",
    tags=["auth"]
)


# ============================================================
# PYDANTIC MODELS
# ============================================================

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    display_name: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    credential: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: dict


class RefreshRequest(BaseModel):
    refresh_token: str


# ============================================================
# VOICE ENCRYPTION
# ============================================================

def get_voice_encryption_key() -> bytes:
    """
    Charge et valide la clé AES-GCM de 256 bits.
    La clé n'est jamais stockée dans Neo4j.
    """

    if not VOICE_ENCRYPTION_KEY:
        raise HTTPException(
            status_code=503,
            detail="Voice encryption is not configured."
        )

    try:
        key = base64.b64decode(
            VOICE_ENCRYPTION_KEY,
            validate=True
        )

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Voice encryption configuration is invalid."
        )

    if len(key) != 32:
        raise HTTPException(
            status_code=503,
            detail="Invalid AES-GCM encryption key size."
        )

    return key


def encrypt_voice_embedding(
    embedding: list,
    user_id: str
) -> dict:
    """
    Chiffre une empreinte vocale avec AES-256-GCM.

    L'identifiant utilisateur est utilisé comme AAD
    pour empêcher l'utilisation du ciphertext dans
    le contexte d'un autre utilisateur.
    """

    if not isinstance(embedding, list):
        raise ValueError("Invalid embedding format.")

    if len(embedding) != VOICE_EMBEDDING_DIMENSION:
        raise ValueError("Invalid embedding dimension.")

    if not all(
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        for value in embedding
    ):
        raise ValueError("Invalid embedding values.")

    key = get_voice_encryption_key()

    aesgcm = AESGCM(key)

    nonce = os.urandom(12)

    plaintext = base64.b64encode(
        json.dumps(
            embedding,
            separators=(",", ":")
        ).encode("utf-8")
    )

    ciphertext = aesgcm.encrypt(
        nonce,
        plaintext,
        user_id.encode("utf-8")
    )

    return {
        "ciphertext": base64.b64encode(
            ciphertext
        ).decode("ascii"),

        "nonce": base64.b64encode(
            nonce
        ).decode("ascii"),

        "algorithm": "AES-256-GCM",
        "model": VOICE_MODEL_NAME,
    }


def decrypt_voice_embedding(
    ciphertext: str,
    nonce: str,
    user_id: str
) -> list:
    """
    Déchiffre une empreinte vocale.

    Fonction réservée aux opérations internes
    de vérification biométrique.
    """

    key = get_voice_encryption_key()

    aesgcm = AESGCM(key)

    try:
        decrypted = aesgcm.decrypt(
            base64.b64decode(nonce),
            base64.b64decode(ciphertext),
            user_id.encode("utf-8")
        )

        embedding = json.loads(
            base64.b64decode(decrypted).decode("utf-8")
        )

        if (
            not isinstance(embedding, list)
            or len(embedding) != VOICE_EMBEDDING_DIMENSION
            or not all(
                isinstance(value, (int, float))
                and not isinstance(value, bool)
                and math.isfinite(value)
                for value in embedding
            )
        ):
            raise ValueError("Invalid decrypted embedding.")

        return embedding

    except Exception:
        raise ValueError(
            "Unable to decrypt voice embedding."
        )


# ============================================================
# VOICE SERVICE - EXTRACT EMBEDDING
# ============================================================

async def extract_voice_embedding(
    audio_bytes: bytes,
    filename: str
) -> list:
    """
    Transmet temporairement l'audio au microservice ECAPA-TDNN.

    Le microservice retourne une empreinte de 192 dimensions.
    L'audio n'est pas conservé par cette fonction.
    """

    if not VOICE_SERVICE_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="Voice service authentication is not configured."
        )

    try:
        async with httpx.AsyncClient(
            timeout=VOICE_SERVICE_TIMEOUT
        ) as client:

            response = await client.post(
                f"{VOICE_SERVICE_URL}/voice/extract-embedding",

                headers={
                    "X-Voice-Service-Token": VOICE_SERVICE_TOKEN
                },

                files={
                    "audio": (
                        filename or "voice.wav",
                        audio_bytes,
                        "audio/wav"
                    )
                }
            )

            response.raise_for_status()

            result = response.json()

    except httpx.HTTPStatusError as exc:

        if exc.response.status_code == 422:
            raise HTTPException(
                status_code=422,
                detail="The voice recording could not be processed."
            )

        raise HTTPException(
            status_code=503,
            detail="Voice recognition service is unavailable."
        )

    except (httpx.RequestError, ValueError):

        raise HTTPException(
            status_code=503,
            detail="Unable to communicate with voice recognition service."
        )

    if not isinstance(result, dict):
        raise HTTPException(
            status_code=502,
            detail="Invalid voice service response."
        )

    embedding = result.get("embedding")

    if not result.get("success"):
        raise HTTPException(
            status_code=422,
            detail="Voice embedding extraction failed."
        )

    if result.get("model") != VOICE_MODEL_NAME:
        raise HTTPException(
            status_code=502,
            detail="Unexpected voice recognition model."
        )

    if result.get("embedding_dimension") != VOICE_EMBEDDING_DIMENSION:
        raise HTTPException(
            status_code=502,
            detail="Unexpected voice embedding dimension."
        )

    if (
        not isinstance(embedding, list)
        or len(embedding) != VOICE_EMBEDDING_DIMENSION
    ):
        raise HTTPException(
            status_code=502,
            detail="Invalid voice embedding returned by service."
        )

    if not all(
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        for value in embedding
    ):
        raise HTTPException(
            status_code=502,
            detail="Invalid voice embedding values."
        )

    return embedding


# ============================================================
# VOICE SERVICE - VERIFY EMBEDDING
# ============================================================

async def verify_voice_embedding(
    audio_bytes: bytes,
    filename: str,
    reference_embedding: list
) -> dict:
    """
    Transmet l'audio et l'empreinte de référence
    au microservice ECAPA-TDNN pour vérification.
    """

    if not VOICE_SERVICE_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="Voice service authentication is not configured."
        )

    if (
        not isinstance(reference_embedding, list)
        or len(reference_embedding) != VOICE_EMBEDDING_DIMENSION
        or not all(
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(value)
            for value in reference_embedding
        )
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid reference voice embedding."
        )

    try:
        async with httpx.AsyncClient(
            timeout=VOICE_SERVICE_TIMEOUT
        ) as client:

            response = await client.post(
                f"{VOICE_SERVICE_URL}/voice/verify",

                headers={
                    "X-Voice-Service-Token": VOICE_SERVICE_TOKEN
                },

                data={
                    "reference_embedding": json.dumps(
                        reference_embedding
                    )
                },

                files={
                    "audio": (
                        filename or "voice.wav",
                        audio_bytes,
                        "audio/wav"
                    )
                }
            )

            response.raise_for_status()

            result = response.json()

    except httpx.HTTPStatusError as exc:

        if exc.response.status_code == 422:
            raise HTTPException(
                status_code=422,
                detail="The voice recording could not be processed."
            )

        raise HTTPException(
            status_code=503,
            detail="Voice recognition service is unavailable."
        )

    except (httpx.RequestError, ValueError):

        raise HTTPException(
            status_code=503,
            detail="Unable to communicate with voice recognition service."
        )

    if not isinstance(result, dict) or not result.get("success"):
        raise HTTPException(
            status_code=502,
            detail="Voice verification failed."
        )

    if result.get("model") != VOICE_MODEL_NAME:
        raise HTTPException(
            status_code=502,
            detail="Unexpected voice recognition model."
        )

    similarity = result.get("similarity")
    threshold = result.get("threshold")
    verified = result.get("verified")

    if (
        not isinstance(similarity, (int, float))
        or isinstance(similarity, bool)
        or not math.isfinite(similarity)
        or not isinstance(threshold, (int, float))
        or isinstance(threshold, bool)
        or not math.isfinite(threshold)
        or not isinstance(verified, bool)
    ):
        raise HTTPException(
            status_code=502,
            detail="Invalid voice verification response."
        )

    return {
        "similarity": similarity,
        "threshold": threshold,
        "verified": verified,
        "status": result.get("status")
    }


# ============================================================
# PASSWORD MANAGEMENT
# ============================================================

def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(
    plain: str,
    hashed: str
) -> bool:
    return pwd_context.verify(plain, hashed)


# ============================================================
# JWT MANAGEMENT
# ============================================================

def create_access_token(
    user_id: str,
    email: str
) -> str:

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    return jwt.encode(
        {
            "sub": user_id,
            "email": email,
            "exp": expire,
            "type": "access"
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def create_refresh_token(user_id: str) -> str:

    expire = datetime.now(timezone.utc) + timedelta(
        days=REFRESH_TOKEN_EXPIRE_DAYS
    )

    return jwt.encode(
        {
            "sub": user_id,
            "exp": expire,
            "type": "refresh"
        },
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def decode_token(token: str) -> dict:

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        return payload

    except JWTError:

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"}
        )


# ============================================================
# CURRENT USER DEPENDENCY
# ============================================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer)
) -> dict:

    payload = decode_token(
        credentials.credentials
    )

    if payload.get("type") != "access":

        raise HTTPException(
            status_code=401,
            detail="Invalid token type"
        )

    return {
        "user_id": payload["sub"],
        "email": payload["email"]
    }


# ============================================================
# SUBSCRIPTION MANAGEMENT
# ============================================================

_PAID_PLANS = (
    "personal",
    "professional",
    "team"
)

_ACTIVE_STATUSES = (
    "trialing",
    "active"
)

_ACCESS_TTL = 15

_access_cache: dict = {}


def get_access(user_id: str) -> dict:

    now = time.time()

    hit = _access_cache.get(user_id)

    if hit and hit[0] > now:
        return hit[1]

    with driver.session() as session:

        r = session.run(
            """
            MATCH (u:User {id: $uid})
            RETURN
                coalesce(u.plan, 'free') AS plan,
                coalesce(u.subscription_status, 'active') AS status
            """,
            uid=user_id
        ).single()

    plan = r["plan"] if r else "free"

    sub_status = r["status"] if r else "active"

    access = {
        "plan": plan,
        "status": sub_status,
        "has_access": (
            plan in _PAID_PLANS
            and sub_status in _ACTIVE_STATUSES
        )
    }

    _access_cache[user_id] = (
        now + _ACCESS_TTL,
        access
    )

    return access


def invalidate_access(user_id: str) -> None:

    _access_cache.pop(user_id, None)


def require_subscription(
    current_user: dict = Depends(get_current_user)
) -> dict:

    access = get_access(
        current_user["user_id"]
    )

    if access["has_access"]:
        return current_user

    if (
        access["plan"] in _PAID_PLANS
        and access["status"] in ("past_due", "unpaid")
    ):

        raise HTTPException(
            status_code=402,
            detail={
                "reason": "payment_failed",
                "message": (
                    "Your last payment didn't go through. "
                    "Update your card to keep using Thought Biography."
                )
            }
        )

    raise HTTPException(
        status_code=402,
        detail={
            "reason": "subscription_required",
            "message": (
                "Start your 14-day free trial "
                "to begin journaling."
            )
        }
    )


def require_professional(
    current_user: dict = Depends(require_subscription)
) -> dict:

    if get_access(
        current_user["user_id"]
    )["plan"] == "professional":

        return current_user

    raise HTTPException(
        status_code=402,
        detail={
            "reason": "upgrade_required",
            "message": (
                "Sharing your graph with a therapist "
                "or coach is part of the Professional plan."
            )
        }
    )


def require_team(
    current_user: dict = Depends(require_subscription)
) -> dict:

    plan = get_access(
        current_user["user_id"]
    )["plan"]

    if plan == "team":
        return current_user

    raise HTTPException(
        status_code=402,
        detail={
            "reason": "team_required",
            "message": (
                "This feature is part of the Team plan "
                "($29/seat/month). Upgrade to unlock "
                "shared workspaces, Auto-ADR, and Ask the Org."
            )
        }
    )


# ============================================================
# NEO4J USER MANAGEMENT
# ============================================================

def create_user_node(
    user_id: str,
    email: str,
    display_name: str,
    hashed_pw: str = None,
    voice_embedding_encrypted: str = None,
    voice_embedding_nonce: str = None,
    voice_model: str = None,
    voice_consent_at: str = None,
    google_sub: str = None
):
    """
    Creates a User node in Neo4j.

    Voice properties are optional.
    Google authentication is optional.
    Existing email/password registration remains compatible.
    """

    email_domain = os.getenv(
        "EMAIL_FROM_DOMAIN",
        "in.thoughtbiography.site"
    )

    slug_base = re.sub(
        r"[^a-z0-9]",
        "",
        display_name.lower()
    )[:10] or "user"

    suffix = hashlib.md5(
        user_id.encode()
    ).hexdigest()[:4]

    inbound_email = (
        f"{slug_base}-{suffix}@{email_domain}"
    )

    with driver.session() as session:

        session.run(
            """
            CREATE (u:User {
                id: $id,
                email: $email,
                display_name: $display_name,
                password_hash: $pw,
                created_at: datetime(),
                encryption_key_hint: $key_hint,
                inbound_email: $inbound_email,

                voice_embedding_encrypted: $voice_embedding_encrypted,
                voice_embedding_nonce: $voice_embedding_nonce,
                voice_model: $voice_model,
                voice_consent_at: $voice_consent_at,
                google_sub: $google_sub
            })
            """,

            id=user_id,
            email=str(email).lower().strip(),
            display_name=display_name,
            pw=hashed_pw,
            key_hint="",
            inbound_email=inbound_email,

            voice_embedding_encrypted=voice_embedding_encrypted,
            voice_embedding_nonce=voice_embedding_nonce,
            voice_model=voice_model,
            voice_consent_at=voice_consent_at,
            google_sub=google_sub
        )


def get_user_by_email(email: str) -> dict | None:

    with driver.session() as session:

        result = session.run(
            """
            MATCH (u:User)
            WHERE toLower(u.email) = toLower($email)
            RETURN u
            """,
            email=str(email).strip()
        )

        record = result.single()

        return dict(record["u"]) if record else None


def get_user_by_google_sub(google_sub: str) -> dict | None:
    """
    Recherche un utilisateur à partir de son identifiant Google.
    """

    with driver.session() as session:

        result = session.run(
            """
            MATCH (u:User {google_sub: $google_sub})
            RETURN u
            """,
            google_sub=google_sub
        )

        record = result.single()

        return dict(record["u"]) if record else None


def get_user_by_id(user_id: str) -> dict | None:

    with driver.session() as session:

        result = session.run(
            """
            MATCH (u:User {id: $id})
            RETURN u
            """,
            id=user_id
        )

        record = result.single()

        return dict(record["u"]) if record else None


# ============================================================
# NEO4J INDEXES AND CONSTRAINTS
# ============================================================

def setup_user_indexes():

    """Run once at startup."""

    try:

        with driver.session() as session:

            session.run(
                """
                CREATE CONSTRAINT user_email_unique
                IF NOT EXISTS
                FOR (u:User)
                REQUIRE u.email IS UNIQUE
                """
            )

            session.run(
                """
                CREATE CONSTRAINT user_google_sub_unique
                IF NOT EXISTS
                FOR (u:User)
                REQUIRE u.google_sub IS UNIQUE
                """
            )

            session.run(
                """
                CREATE INDEX user_id
                IF NOT EXISTS
                FOR (u:User)
                ON (u.id)
                """
            )

    except Exception as e:

        print(
            f"⚠ Neo4j index setup failed "
            f"(DB may be unavailable): {e}"
        )


# ============================================================
# CLASSIC REGISTRATION
# ============================================================

@router.post(
    "/register",
    response_model=TokenResponse
)
def register(req: RegisterRequest):

    existing = get_user_by_email(
        req.email
    )

    if existing:

        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    if len(req.password) < 8:

        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters"
        )

    user_id = str(uuid.uuid4())

    hashed_pw = hash_password(
        req.password
    )

    create_user_node(
        user_id,
        req.email,
        req.display_name,
        hashed_pw
    )

    user_public = {
        "id": user_id,
        "email": str(req.email).lower(),
        "display_name": req.display_name
    }

    return TokenResponse(
        access_token=create_access_token(
            user_id,
            str(req.email).lower()
        ),

        refresh_token=create_refresh_token(
            user_id
        ),

        user=user_public
    )


# ============================================================
# REGISTRATION WITH VOICE BIOMETRICS
# ============================================================

@router.post(
    "/register-with-voice",
    response_model=TokenResponse
)
async def register_with_voice(
    email: EmailStr = Form(...),
    password: str = Form(...),
    display_name: str = Form(...),
    voice_consent: bool = Form(...),
    audio: UploadFile = File(...)
):
    """
    Registers a user with email/password and voice biometrics.

    The user must explicitly consent to biometric processing.

    Raw audio is never stored in Neo4j.
    Only the AES-GCM encrypted embedding is stored.
    """

    if voice_consent is not True:

        raise HTTPException(
            status_code=400,
            detail="Explicit voice biometric consent is required."
        )

    if len(password) < 8:

        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters."
        )

    if not display_name.strip():

        raise HTTPException(
            status_code=400,
            detail="Display name is required."
        )

    existing = get_user_by_email(
        email
    )

    if existing:

        raise HTTPException(
            status_code=409,
            detail="Email already registered."
        )

    get_voice_encryption_key()

    if not VOICE_SERVICE_TOKEN:

        raise HTTPException(
            status_code=503,
            detail="Voice recognition service is not configured."
        )

    try:

        audio_bytes = await audio.read(
            VOICE_MAX_FILE_SIZE + 1
        )

        if not audio_bytes:

            raise HTTPException(
                status_code=400,
                detail="Audio recording is empty."
            )

        if len(audio_bytes) > VOICE_MAX_FILE_SIZE:

            raise HTTPException(
                status_code=413,
                detail="Audio file exceeds the 10 MB limit."
            )

        if (
            not audio.filename
            or not audio.filename.lower().endswith(".wav")
        ):
            raise HTTPException(
                status_code=400,
                detail="A WAV audio file is required."
            )

        embedding = await extract_voice_embedding(
            audio_bytes,
            audio.filename
        )

    finally:

        await audio.close()

    user_id = str(uuid.uuid4())

    encrypted_voice = encrypt_voice_embedding(
        embedding,
        user_id
    )

    hashed_pw = hash_password(
        password
    )

    consent_timestamp = datetime.now(
        timezone.utc
    ).isoformat()

    create_user_node(
        user_id=user_id,
        email=str(email).lower(),
        display_name=display_name,
        hashed_pw=hashed_pw,

        voice_embedding_encrypted=encrypted_voice["ciphertext"],
        voice_embedding_nonce=encrypted_voice["nonce"],
        voice_model=encrypted_voice["model"],
        voice_consent_at=consent_timestamp,
    )

    user_public = {
        "id": user_id,
        "email": str(email).lower(),
        "display_name": display_name
    }

    return TokenResponse(
        access_token=create_access_token(
            user_id,
            str(email).lower()
        ),

        refresh_token=create_refresh_token(
            user_id
        ),

        user=user_public
    )


# ============================================================
# VOICE AUTHENTICATION
# ============================================================

@router.post("/verify-voice")
async def verify_voice(
    email: EmailStr = Form(...),
    audio: UploadFile = File(...)
):
    """
    Vérifie l'identité vocale d'un utilisateur existant.

    Les JWT sont générés uniquement si la vérification
    vocale réussit.
    """

    # 1. Vérifier la configuration du service vocal

    if not VOICE_SERVICE_TOKEN:

        raise HTTPException(
            status_code=503,
            detail="Voice recognition service is not configured."
        )

    # 2. Récupérer l'utilisateur dans Neo4j

    user = get_user_by_email(
        str(email)
    )

    if not user:

        raise HTTPException(
            status_code=401,
            detail="Voice verification failed."
        )

    # 3. Vérifier la présence du profil biométrique

    ciphertext = user.get("voice_embedding_encrypted")
    nonce = user.get("voice_embedding_nonce")
    user_id = user.get("id")
    voice_model = user.get("voice_model")

    if not all([ciphertext, nonce, user_id]):

        raise HTTPException(
            status_code=401,
            detail="Voice verification failed."
        )

    if voice_model != VOICE_MODEL_NAME:

        raise HTTPException(
            status_code=409,
            detail="Voice biometric model is incompatible."
        )

    # 4. Lire et contrôler l'enregistrement

    try:

        audio_bytes = await audio.read(
            VOICE_MAX_FILE_SIZE + 1
        )

        if not audio_bytes:

            raise HTTPException(
                status_code=400,
                detail="Audio recording is empty."
            )

        if len(audio_bytes) > VOICE_MAX_FILE_SIZE:

            raise HTTPException(
                status_code=413,
                detail="Audio file exceeds the 10 MB limit."
            )

        if (
            not audio.filename
            or not audio.filename.lower().endswith(".wav")
        ):

            raise HTTPException(
                status_code=400,
                detail="A WAV audio file is required."
            )

    finally:

        await audio.close()

    # 5. Déchiffrer temporairement l'empreinte de référence

    try:

        reference_embedding = decrypt_voice_embedding(
            ciphertext,
            nonce,
            str(user_id)
        )

    except ValueError:

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve biometric reference."
        )

    # 6. Comparer avec le nouvel enregistrement

    result = await verify_voice_embedding(
        audio_bytes,
        audio.filename,
        reference_embedding
    )

    # 7. Vérifier le résultat biométrique

    if not result["verified"]:

        return {
            "success": True,
            "verified": False,
            "similarity": result["similarity"],
            "threshold": result["threshold"],
            "status": result["status"],
            "model": VOICE_MODEL_NAME
        }

    # 8. Préparer les informations publiques

    user_public = {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"]
    }

    # 9. Générer les JWT uniquement après validation

    return {
        "success": True,
        "verified": True,
        "similarity": result["similarity"],
        "threshold": result["threshold"],
        "status": result["status"],
        "model": VOICE_MODEL_NAME,

        "access_token": create_access_token(
            user["id"],
            user["email"]
        ),

        "refresh_token": create_refresh_token(
            user["id"]
        ),

        "token_type": "bearer",
        "user": user_public
    }


# ============================================================
# GOOGLE AUTHENTICATION
# ============================================================

@router.post(
    "/google",
    response_model=TokenResponse
)
def google_auth(req: GoogleAuthRequest):
    """
    Authentifie un utilisateur avec Google.

    Vérifie le credential transmis par Google Identity Services.
    Crée un compte si l'utilisateur n'existe pas.
    """

    if not GOOGLE_CLIENT_ID:

        raise HTTPException(
            status_code=503,
            detail="Google authentication is not configured."
        )

    # 1. Vérifier le credential Google

    try:

        idinfo = id_token.verify_oauth2_token(
            req.credential,
            Request(),
            GOOGLE_CLIENT_ID
        )

    except ValueError:

        raise HTTPException(
            status_code=401,
            detail="Invalid Google credential."
        )

    # 2. Récupérer les informations Google

    google_sub = idinfo.get("sub")
    email = idinfo.get("email")
    email_verified = idinfo.get("email_verified")

    display_name = (
        idinfo.get("name")
        or (email.split("@")[0] if email else "Google User")
    ).strip()

    if (
        not google_sub
        or not email
        or email_verified is not True
    ):

        raise HTTPException(
            status_code=401,
            detail="Google account email is not verified."
        )

    email = email.lower().strip()

    # 3. Rechercher un compte Google existant

    user = get_user_by_google_sub(
        google_sub
    )

    # 4. Créer un compte si nécessaire

    if not user:

        existing = get_user_by_email(
            email
        )

        # Ne pas associer automatiquement un compte existant.
        # Cela évite une association non autorisée des identités.

        if existing:

            raise HTTPException(
                status_code=409,
                detail=(
                    "An account with this email already exists. "
                    "Sign in using your existing method."
                )
            )

        user_id = str(uuid.uuid4())

        create_user_node(
            user_id=user_id,
            email=email,
            display_name=display_name,
            hashed_pw=None,
            google_sub=google_sub
        )

        user = {
            "id": user_id,
            "email": email,
            "display_name": display_name
        }

    # 5. Générer les JWT

    user_public = {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"]
    }

    return TokenResponse(
        access_token=create_access_token(
            user["id"],
            user["email"]
        ),

        refresh_token=create_refresh_token(
            user["id"]
        ),

        user=user_public
    )


# ============================================================
# CLASSIC LOGIN
# ============================================================

@router.post(
    "/login",
    response_model=TokenResponse
)
def login(req: LoginRequest):

    user = get_user_by_email(
        req.email
    )

    # Les comptes Google seuls ne possèdent pas de mot de passe.

    if (
        not user
        or not user.get("password_hash")
        or not verify_password(
            req.password,
            user["password_hash"]
        )
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    user_public = {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"]
    }

    return TokenResponse(
        access_token=create_access_token(
            user["id"],
            user["email"]
        ),

        refresh_token=create_refresh_token(
            user["id"]
        ),

        user=user_public
    )


# ============================================================
# REFRESH TOKEN
# ============================================================

@router.post(
    "/refresh",
    response_model=TokenResponse
)
def refresh(req: RefreshRequest):

    payload = decode_token(
        req.refresh_token
    )

    if payload.get("type") != "refresh":

        raise HTTPException(
            status_code=401,
            detail="Invalid refresh token"
        )

    user = get_user_by_id(
        payload["sub"]
    )

    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    user_public = {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"]
    }

    return TokenResponse(
        access_token=create_access_token(
            user["id"],
            user["email"]
        ),

        refresh_token=create_refresh_token(
            user["id"]
        ),

        user=user_public
    )


# ============================================================
# CURRENT USER PROFILE
# ============================================================

@router.get("/me")
def me(
    current_user: dict = Depends(get_current_user)
):

    user = get_user_by_id(
        current_user["user_id"]
    )

    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"],
        "created_at": str(
            user.get("created_at", "")
        )
    }


# ============================================================
# LOGOUT
# ============================================================

@router.post("/logout")
def logout(
    current_user: dict = Depends(get_current_user)
):

    return {
        "message": "Logged out successfully"
    }


# ============================================================
# REGISTER AUTH ROUTES
# ============================================================

def register_auth_routes(app):

    setup_user_indexes()

    app.include_router(router)