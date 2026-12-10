"""Verify Google and Apple OpenID Connect ID tokens for AIR sign-in."""
from __future__ import annotations

import secrets
import threading
import time
from typing import Any

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientError, PyJWTError

from . import config

_PROVIDERS = {
    "google": {
        "client_id": lambda: config.GOOGLE_CLIENT_ID,
        "issuer": ("https://accounts.google.com", "accounts.google.com"),
        "jwks": "https://www.googleapis.com/oauth2/v3/certs",
    },
    "apple": {
        "client_id": lambda: config.APPLE_CLIENT_ID,
        "issuer": "https://appleid.apple.com",
        "jwks": "https://appleid.apple.com/auth/keys",
    },
}
_JWKS_CLIENTS = {
    name: PyJWKClient(provider["jwks"], cache_keys=True, lifespan=3600)
    for name, provider in _PROVIDERS.items()
}
_NONCE_TTL_S = 300
_PENDING_NONCES: dict[str, float] = {}
_NONCE_LOCK = threading.Lock()


class ProviderNotConfigured(Exception):
    pass


class InvalidProviderCredential(Exception):
    pass


def issue_nonce() -> str:
    now = time.monotonic()
    nonce = secrets.token_urlsafe(32)
    with _NONCE_LOCK:
        for value, expires in list(_PENDING_NONCES.items()):
            if expires <= now:
                _PENDING_NONCES.pop(value, None)
        _PENDING_NONCES[nonce] = now + _NONCE_TTL_S
    return nonce


def _consume_nonce(nonce: str) -> bool:
    now = time.monotonic()
    with _NONCE_LOCK:
        expires = _PENDING_NONCES.pop(nonce, None)
    return expires is not None and expires > now


def verify_provider_identity(provider: str, credential: str, nonce: str, supplied_name: str | None = None) -> dict[str, Any]:
    """Verify signature and OIDC claims before returning a minimal user profile."""
    details = _PROVIDERS[provider]
    client_id = details["client_id"]()
    if not client_id:
        raise ProviderNotConfigured
    try:
        signing_key = _JWKS_CLIENTS[provider].get_signing_key_from_jwt(credential)
        claims = jwt.decode(
            credential,
            signing_key.key,
            algorithms=["RS256"],
            audience=client_id,
            issuer=details["issuer"],
            options={"require": ["exp", "iat", "sub", "aud", "iss", "nonce"]},
            leeway=60,
        )
    except (PyJWTError, PyJWKClientError, TypeError, ValueError) as exc:
        raise InvalidProviderCredential from exc

    if not nonce or claims.get("nonce") != nonce or not _consume_nonce(nonce):
        raise InvalidProviderCredential
    email = claims.get("email")
    verified = claims.get("email_verified")
    if not isinstance(email, str) or not email or verified not in (True, "true"):
        raise InvalidProviderCredential

    claim_name = claims.get("name")
    name = claim_name if isinstance(claim_name, str) and claim_name.strip() else supplied_name
    if not isinstance(name, str) or not name.strip():
        name = email.split("@", 1)[0]
    return {
        "subject": claims["sub"],
        "email": email,
        "name": name.strip()[:120],
        "picture": claims.get("picture") if provider == "google" else None,
        "provider": provider,
    }
