"""Tests for fail-closed backend configuration."""

import importlib
import sys

import pytest


def load_config(monkeypatch, include_jwt=True):
    monkeypatch.setenv("NEO4J_URI", "bolt://test.invalid:7687")
    monkeypatch.setenv("NEO4J_USER", "test-user")
    monkeypatch.setenv("NEO4J_PASSWORD", "test-password")
    if include_jwt:
        monkeypatch.setenv("JWT_SECRET_KEY", "a" * 64)

    sys.modules.pop("config", None)
    return importlib.import_module("config")


def test_valid_jwt_secret_is_accepted(monkeypatch):
    config = load_config(monkeypatch)

    assert config.validate_jwt_secret("a" * 64) == "a" * 64


@pytest.mark.parametrize(
    "secret",
    [
        "",
        "short",
        "change-this-in-production-use-openssl-rand-hex-32",
        "your-secret-key",
    ],
)
def test_missing_short_or_placeholder_jwt_secret_is_rejected(monkeypatch, secret):
    config = load_config(monkeypatch)

    with pytest.raises(RuntimeError):
        config.validate_jwt_secret(secret)


def test_missing_required_environment_variable_is_rejected(monkeypatch):
    config = load_config(monkeypatch)
    monkeypatch.delenv("NEO4J_PASSWORD")

    with pytest.raises(RuntimeError, match="NEO4J_PASSWORD"):
        config.required_env("NEO4J_PASSWORD")


def test_database_scripts_do_not_require_jwt_secret(monkeypatch):
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    config = load_config(monkeypatch, include_jwt=False)

    assert config.NEO4J_URI == "bolt://test.invalid:7687"
    assert config.NEO4J_USER == "test-user"


def test_authentication_requires_jwt_secret(monkeypatch):
    config = load_config(monkeypatch, include_jwt=False)

    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        config.get_jwt_secret()
