import json
import threading
from pathlib import Path

from fastapi import HTTPException


_PATH = Path(__file__).resolve().parents[1] / "data" / "demo_accounts.json"
_LOCK = threading.Lock()


def _read():
    if not _PATH.exists():
        return []
    try:
        data = json.loads(_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _write(accounts):
    _PATH.parent.mkdir(parents=True, exist_ok=True)
    _PATH.write_text(json.dumps(accounts, ensure_ascii=False, indent=2), encoding="utf-8")


def normalize_identifier(identifier: str):
    value = identifier.strip().lower()
    return value


def find(identifier: str):
    normalized = normalize_identifier(identifier)
    identifier_digits = "".join(ch for ch in normalized if ch.isdigit())
    for account in _read():
        email = str(account.get("email", "")).lower()
        phone = "".join(ch for ch in str(account.get("phone", "")) if ch.isdigit())
        if ("@" in normalized and normalized == email) or (identifier_digits and identifier_digits == phone):
            return account
    return None


def register(account):
    email = str(account["email"]).strip().lower()
    phone_digits = "".join(ch for ch in str(account["phone"]) if ch.isdigit())
    with _LOCK:
        accounts = _read()
        if any(str(item.get("email", "")).lower() == email for item in accounts):
            raise HTTPException(status_code=409, detail="Email is already registered.")
        if any("".join(ch for ch in str(item.get("phone", "")) if ch.isdigit()) == phone_digits for item in accounts):
            raise HTTPException(status_code=409, detail="Phone number is already registered.")
        accounts.append({**account, "email": email})
        _write(accounts)


def update_password(identifier: str, salt: str, password_hash: str):
    with _LOCK:
        accounts = _read()
        account = find_in(accounts, identifier)
        if account is None:
            raise HTTPException(status_code=404, detail="Account not found.")
        account["salt"] = salt
        account["passwordHash"] = password_hash
        _write(accounts)


def find_in(accounts, identifier: str):
    normalized = normalize_identifier(identifier)
    digits = "".join(ch for ch in normalized if ch.isdigit())
    for account in accounts:
        email = str(account.get("email", "")).lower()
        phone = "".join(ch for ch in str(account.get("phone", "")) if ch.isdigit())
        if ("@" in normalized and normalized == email) or (digits and digits == phone):
            return account
    return None
