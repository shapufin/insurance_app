"""AES-GCM for the SMTP password (HANDOVER 14.3). Decryption failure raises; it never returns an empty string."""

import base64
import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

NONCE_BYTES = 12


class SecretDecryptError(Exception):
    """The stored ciphertext cannot be read with the current FIELD_ENCRYPTION_KEY."""


def _aesgcm() -> AESGCM:
    raw_key = getattr(settings, "FIELD_ENCRYPTION_KEY", "")
    if not raw_key:
        raise ImproperlyConfigured("FIELD_ENCRYPTION_KEY must be set")
    try:
        key = base64.urlsafe_b64decode(raw_key)
    except ValueError as exc:
        raise ImproperlyConfigured("FIELD_ENCRYPTION_KEY is not urlsafe base64") from exc
    if len(key) != 32:
        raise ImproperlyConfigured("FIELD_ENCRYPTION_KEY must decode to 32 bytes")
    return AESGCM(key)


def encrypt(plaintext: str) -> str:
    nonce = secrets.token_bytes(NONCE_BYTES)
    sealed = _aesgcm().encrypt(nonce, plaintext.encode("utf-8"), None)
    return base64.urlsafe_b64encode(nonce + sealed).decode("ascii")


def decrypt(token: str) -> str:
    try:
        raw = base64.urlsafe_b64decode(token.encode("ascii"))
        nonce, sealed = raw[:NONCE_BYTES], raw[NONCE_BYTES:]
        return _aesgcm().decrypt(nonce, sealed, None).decode("utf-8")
    except (InvalidTag, ValueError, UnicodeError) as exc:
        raise SecretDecryptError("Fjalëkalimi SMTP nuk mund të lexohet.") from exc
