import jwt

from app.core.security import create_access_token, create_email_verification_token
from tests.conftest import OUTBOX, login_headers, register, register_verified, verification_token


def test_register_returns_user_without_password(client):
    res = register(client, "smriti")
    assert res.status_code == 201
    body = res.json()
    assert body["username"] == "smriti"
    assert "password" not in body and "password_hash" not in body


def test_duplicate_username_or_email_is_409(client):
    register(client, "smriti")
    assert register(client, "smriti", email="other@example.com").status_code == 409
    assert register(client, "someone", email="smriti@example.com").status_code == 409


def test_register_validation(client):
    assert register(client, "ab").status_code == 422  # username too short
    assert register(client, "valid", password="short").status_code == 422
    assert register(client, "valid", password="é" * 40).status_code == 422  # > 72 bytes for bcrypt


def test_login_returns_token_and_user(client):
    register_verified(client, "smriti")
    res = client.post("/api/auth/login", json={"username": "smriti", "password": "password123"})
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["username"] == "smriti"
    assert "password_hash" not in body["user"]


def test_login_wrong_password_and_unknown_user_look_the_same(client):
    register_verified(client, "smriti")
    wrong = client.post("/api/auth/login", json={"username": "smriti", "password": "nope-nope"})
    unknown = client.post("/api/auth/login", json={"username": "ghost", "password": "nope-nope"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_me_requires_valid_token(client):
    assert client.get("/api/users/me").status_code == 401
    bad = client.get("/api/users/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad.status_code == 401

    headers = login_headers(client, "smriti")
    me = client.get("/api/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "smriti@example.com"


# --- sign-up step 1: check the email ---------------------------------------------


def test_check_email_available(client):
    res = client.post("/api/auth/check-email", json={"email": "New.Person@Example.com"})
    assert res.status_code == 200
    assert res.json()["available"] is True
    assert res.json()["email"] == "New.Person@example.com"  # domain normalised


def test_check_email_rejects_bad_format(client):
    body = client.post("/api/auth/check-email", json={"email": "not-an-email"}).json()
    assert body["available"] is False
    assert body["reason"]


def test_check_email_rejects_registered(client):
    register(client, "smriti")
    body = client.post("/api/auth/check-email", json={"email": "smriti@example.com"}).json()
    assert body == {
        "email": "smriti@example.com",
        "available": False,
        "reason": "this email is already registered — try logging in",
    }


def test_register_rejects_undeliverable_email_too(client):
    assert register(client, "smriti", email="smriti@@example").status_code == 422


# --- sign-up step 2/3: verification email and link ---------------------------------


def test_register_sends_verification_email(client):
    res = register(client, "smriti")
    assert res.json()["email_verified"] is False
    assert len(OUTBOX) == 1
    mail = OUTBOX[0]
    assert mail["to"] == "smriti@example.com"
    assert "http://blogspot.test/verify-email?token=" in mail["text"]
    assert "Verify my email" in mail["html"]


def test_unverified_user_cannot_log_in(client):
    register(client, "smriti")
    res = client.post("/api/auth/login", json={"username": "smriti", "password": "password123"})
    assert res.status_code == 403
    assert res.json()["detail"] == "email not verified"


def test_unverified_wrong_password_is_still_401(client):
    # Don't tell strangers that an account exists but is unverified.
    register(client, "smriti")
    res = client.post("/api/auth/login", json={"username": "smriti", "password": "wrong-pass"})
    assert res.status_code == 401


def test_verify_link_verifies_and_logs_in(client):
    register(client, "smriti")
    res = client.post("/api/auth/verify-email", json={"token": verification_token("smriti@example.com")})
    assert res.status_code == 200
    body = res.json()
    assert body["user"]["email_verified"] is True
    me = client.get("/api/users/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    login = client.post("/api/auth/login", json={"username": "smriti", "password": "password123"})
    assert login.status_code == 200


def test_verify_link_works_only_once(client):
    register(client, "smriti")
    token = verification_token("smriti@example.com")
    assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 200
    again = client.post("/api/auth/verify-email", json={"token": token})
    assert again.status_code == 400
    assert "already verified" in again.json()["detail"]


def test_verify_rejects_garbage_expired_and_wrong_type_tokens(client):
    user = register(client, "smriti").json()
    assert client.post("/api/auth/verify-email", json={"token": "x" * 40}).status_code == 400

    expired = jwt.encode(
        {"sub": str(user["id"]), "email": user["email"], "typ": "email_verify", "exp": 1},
        "test-secret-test-secret-test-secret-123",
        algorithm="HS256",
    )
    assert client.post("/api/auth/verify-email", json={"token": expired}).status_code == 400

    # A login token is not a verification link...
    access = create_access_token(user["id"])
    assert client.post("/api/auth/verify-email", json={"token": access}).status_code == 400
    # ...and a verification link is not a login token.
    link = create_email_verification_token(user["id"], user["email"])
    assert client.get("/api/users/me", headers={"Authorization": f"Bearer {link}"}).status_code == 401


def test_verify_token_bound_to_email(client):
    user = register(client, "smriti").json()
    other = create_email_verification_token(user["id"], "someone-else@example.com")
    assert client.post("/api/auth/verify-email", json={"token": other}).status_code == 400


def test_resend_verification(client):
    register(client, "smriti")
    res = client.post("/api/auth/resend-verification", json={"identifier": "smriti@example.com"})
    assert res.status_code == 202
    assert len(OUTBOX) == 2
    # ...or by username, as typed on the login page.
    client.post("/api/auth/resend-verification", json={"identifier": "smriti"})
    assert len(OUTBOX) == 3


def test_resend_same_answer_for_unknown_and_verified(client):
    register_verified(client, "smriti")
    OUTBOX.clear()
    known = client.post("/api/auth/resend-verification", json={"identifier": "smriti@example.com"})
    unknown = client.post("/api/auth/resend-verification", json={"identifier": "ghost"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert OUTBOX == []


def test_resend_is_throttled(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "email_resend_cooldown_seconds", 60)
    register(client, "smriti")  # first email
    client.post("/api/auth/resend-verification", json={"identifier": "smriti@example.com"})
    assert len(OUTBOX) == 1


def test_login_with_email(client):
    register_verified(client, "smriti")
    res = client.post("/api/auth/login", json={"username": "smriti@example.com", "password": "password123"})
    assert res.status_code == 200
    assert res.json()["user"]["username"] == "smriti"


def test_login_headers_helper_still_works(client):
    assert "Authorization" in login_headers(client, "helper")
