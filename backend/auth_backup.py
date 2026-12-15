"""
auth.py — JWT authentication backend for Thought Biography

Handles:
- Registration and login
- JWT token refresh
- User isolation in Neo4j
- Voice biometric registration with ECAPA-TDNN
- AES-GCM encryption of voice embeddings
"""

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




BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent


load_dotenv(BASE_DIR / ".env")


load_dotenv(BACKEND_DIR / ".voice-service.env")
load_dotenv(BACKEND_DIR / ".voice-encryption.env")



NEO4J_URI = os.getenv("NEO4J_URI")
NEO4J_USER = os.getenv("NEO4J_USER")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD")



SECRET_KEY = os.getenv(
    "JWT_SECRET_KEY",
    "change-this-in-production-use-openssl-rand-hex-32"
)

ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24
REFRESH_TOKEN_EXPIRE_DAYS = 30



VOICE_SERVICE_URL = os.getenv(
    "VOICE_SERVICE_URL",
    "http://127.0.0.1:8001"
).rstrip("/")

VOICE_SERVICE_TOKEN = os.getenv("VOICE_SERVICE_TOKEN")

VOICE_ENCRYPTION_KEY = os.getenv("VOICE_ENCRYPTION_KEY")

VOICE_EMBEDDING_DIMENSION = 192

VOICE_MAX_FILE_SIZE = 10 * 1024 * 1024

VOICE_MODEL_NAME = "ECAPA-TDNN"