"""
Launches the FastAPI backend for the Playwright E2E suite (web/tests-e2e/), isolated
from a developer's real data: a fresh temp SQLite database, uploads folder, and
ChromaDB collection every run — never the project's own data/, uploads/ or chroma_db/.

Two modes, chosen by the SYNKAI_E2E_REAL_OLLAMA env var (set by
web/playwright.real.config.ts; unset/"0" for the default, mocked, fast suite):

  - Default: OLLAMA_FAKE_MODE=true — Ollama generation, Ollama embeddings and Whisper
    transcription are all faked in-process (backend/testing/fakes.py). No local Ollama
    server or model pull is required; the suite runs in seconds.
  - SYNKAI_E2E_REAL_OLLAMA=1: OLLAMA_FAKE_MODE stays false — requires a real local
    Ollama server with OLLAMA_MODEL/OLLAMA_EMBED_MODEL already pulled. Used by exactly
    one manually-run test (web/tests-e2e-manual/).

ENVIRONMENT=test either way, which is what:
  - gates the /testing/* routes open (backend/routes/testing.py) — test-login,
    captured-email lookup, fake Google Calendar connection seeding;
  - makes EmailService capture login-code/invite emails in-process instead of
    touching real SMTP (backend/services/email_service.py).

Every setting below is a `setdefault` so a developer can still override any of them
(e.g. a different PORT) via the environment before running this script directly.
"""

import os
import secrets
import tempfile


def _configure_environment() -> None:
    e2e_dir = tempfile.mkdtemp(prefix="synkai-e2e-")

    os.environ.setdefault("ENVIRONMENT", "test")
    os.environ.setdefault("DEBUG", "false")
    os.environ.setdefault("PORT", "8010")
    os.environ.setdefault("BACKEND_URL", f"http://127.0.0.1:{os.environ['PORT']}")

    # Isolation — never the project's own data/, uploads/ or chroma_db/.
    os.environ.setdefault("DATABASE_PATH", os.path.join(e2e_dir, "e2e.db"))
    os.environ.setdefault("UPLOADS_DIR", os.path.join(e2e_dir, "uploads"))
    os.environ.setdefault("CHROMA_DB_DIR", os.path.join(e2e_dir, "chroma_db"))
    os.environ.setdefault("CHROMA_COLLECTION_NAME", "e2e_test_documents")

    # Needed to boot at all (session signing, Google Calendar token encryption) — no
    # real secret ever has to match these; nothing here persists past this process.
    os.environ.setdefault("SESSION_SECRET", secrets.token_urlsafe(32))
    os.environ.setdefault("TOKEN_ENCRYPTION_KEY", _fernet_key())

    # SMTP_HOST only needs to be non-empty — ENVIRONMENT=test makes EmailService.send
    # capture in-process and never actually open a socket (see email_service.py).
    os.environ.setdefault("SMTP_HOST", "smtp.e2e-test.invalid")
    os.environ.setdefault("MAIL_FROM", "SynkAI E2E <noreply@e2e-test.invalid>")

    os.environ.setdefault("FRONTEND_URL", os.environ.get("SYNKAI_E2E_WEB_URL", "http://127.0.0.1:4300"))
    os.environ.setdefault(
        "CORS_ORIGINS",
        f'["{os.environ["FRONTEND_URL"]}"]',
    )

    real_ollama = os.environ.get("SYNKAI_E2E_REAL_OLLAMA") == "1"
    os.environ.setdefault("OLLAMA_FAKE_MODE", "false" if real_ollama else "true")


def _fernet_key() -> str:
    from cryptography.fernet import Fernet

    return Fernet.generate_key().decode()


_configure_environment()

# Only after every setting above is in place — backend.config.settings is a
# module-level singleton instantiated from the environment at first import.
import uvicorn  # noqa: E402

if __name__ == "__main__":
    print(f"[run_test_server] ENVIRONMENT={os.environ['ENVIRONMENT']} "
          f"OLLAMA_FAKE_MODE={os.environ['OLLAMA_FAKE_MODE']} "
          f"DATABASE_PATH={os.environ['DATABASE_PATH']}")
    uvicorn.run(
        "backend.main:app",
        host="127.0.0.1",
        port=int(os.environ["PORT"]),
        reload=False,
        log_level="warning",
    )
