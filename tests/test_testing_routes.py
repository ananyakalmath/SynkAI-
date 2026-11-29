"""
Tests for backend/routes/testing.py — the Playwright-only /testing/* routes.

The critical property: these routes must be completely unreachable unless
ENVIRONMENT=="test". The whole rest of this test suite runs with ENVIRONMENT at its
default ("development" — see backend/config.py), so every test in this file that
doesn't explicitly flip it to "test" is itself proof of the 404 gate.
"""

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from backend.config import settings
from backend.main import app
from tests.conftest import _default_test_context

client = TestClient(app)
TEST_FERNET_KEY = Fernet.generate_key().decode()


def test_login_404s_outside_test_environment():
    assert settings.ENVIRONMENT != "test"
    response = client.post("/testing/login", json={"email": "someone@example.com"})
    assert response.status_code == 404


def test_last_email_404s_outside_test_environment():
    assert settings.ENVIRONMENT != "test"
    response = client.get("/testing/last-email", params={"to": "someone@example.com"})
    assert response.status_code == 404


def test_seed_calendar_connection_404s_outside_test_environment():
    """
    An authenticated caller (the environment gate, not the auth gate, is what this
    test isolates — an unauthenticated one 401s before ever reaching that gate, which
    is covered separately below).
    """
    assert settings.ENVIRONMENT != "test"

    from backend.dependencies import get_session_user

    app.dependency_overrides[get_session_user] = _default_test_context
    try:
        response = client.post("/testing/seed-calendar-connection")
    finally:
        app.dependency_overrides.pop(get_session_user, None)

    assert response.status_code == 404


def test_login_works_when_environment_is_test(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")

    response = client.post("/testing/login", json={"email": "playwright@example.com"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["user"]["email"] == "playwright@example.com"
    assert payload["user"]["onboarded"] is False
    assert payload["user"]["google_connected"] is True
    assert payload["session_token"]

    # The same email signing in again reuses the same user, not a duplicate.
    second = client.post("/testing/login", json={"email": "playwright@example.com"})
    assert second.json()["user"]["id"] == payload["user"]["id"]


def test_last_email_returns_the_most_recently_captured_message(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")

    from backend.services.email_service import EmailService

    EmailService().send(to="capture-me@example.com", subject="First", text_body="one")
    EmailService().send(to="capture-me@example.com", subject="Second", text_body="two")

    response = client.get("/testing/last-email", params={"to": "capture-me@example.com"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["subject"] == "Second"
    assert payload["text_body"] == "two"


def test_last_email_404s_when_nothing_was_captured(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    response = client.get("/testing/last-email", params={"to": "nobody-sent-to-me@example.com"})
    assert response.status_code == 404


def test_seed_calendar_connection_requires_a_session(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")

    # get_session_user is never overridden by the autouse fixture (only get_current_user
    # is), so a request with no Authorization header exercises the real dependency.
    response = client.post("/testing/seed-calendar-connection")

    assert response.status_code == 401


def test_seed_calendar_connection_creates_a_working_connection(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(settings, "TOKEN_ENCRYPTION_KEY", TEST_FERNET_KEY)

    from backend.dependencies import get_session_user
    from backend.services import google_calendar_service

    app.dependency_overrides[get_session_user] = _default_test_context
    try:
        response = client.post("/testing/seed-calendar-connection")
    finally:
        app.dependency_overrides.pop(get_session_user, None)

    assert response.status_code == 200
    assert response.json() == {"connected": True}
    assert google_calendar_service.is_connected(_default_test_context().user_id)
