# Playwright E2E suite

Run with:

```
npm run test:e2e
```

This starts two servers itself (see `playwright.config.ts`), runs every spec in this
directory against them, and tears them down afterwards:

- The FastAPI backend, via `backend/testing/run_test_server.py` — a fresh temp SQLite
  database, uploads folder, and ChromaDB collection every run (never the project's own
  `data/`, `uploads/`, or `chroma_db/`), with `ENVIRONMENT=test` and
  `OLLAMA_FAKE_MODE=true`.
- This SvelteKit app, via `npm run dev`, with `PLAYWRIGHT_TEST_MODE=true` and
  `BACKEND_URL` pointed at that backend.

## Why some things are mocked

- **"Sign in with Google" cannot be driven against the real Google OAuth servers.**
  `loginViaGoogleMock()` (`helpers.ts`) hits `/login/test?email=...`
  (`web/src/routes/login/test/+server.ts`), which calls the backend's
  `/testing/login` (`backend/routes/testing.py`) — a real session for a real-or-new
  user, with no Google round trip. Both routes 404 unless their respective test-mode
  flags are set (`backend/tests/test_testing_routes.py` proves the backend one does).
  The real emailed-code sign-in is tested for real — `loginViaEmailCode()` drives the
  actual UI and reads the code back via `/testing/last-email` (below), with nothing
  mocked.
- **Login-code and invite emails** are captured, not sent — `EmailService.send()`
  (`backend/services/email_service.py`) stores them in-process while
  `ENVIRONMENT=test`, instead of opening a real SMTP connection. `lastEmailTo()`
  reads them back via `GET /testing/last-email?to=...`.
- **Ollama generation, Ollama embeddings, and Whisper transcription** are faked
  in-process (`backend/testing/fakes.py`) when `OLLAMA_FAKE_MODE=true` — deterministic,
  instant, no local Ollama server or GPU required. The canned text these produce
  (e.g. `"...[fake]"`, `"Follow up on the roadmap"`) is exactly what the specs assert
  on. The one exception is `tests-e2e-manual/real-upload.spec.ts` — see its own
  README — which runs against a real Ollama.
- **Google Calendar connect/disconnect** needs a "connected" account to test the
  disconnected→connected UI transition, which also can't go through real OAuth.
  `/testing/seed-calendar-connection` creates a fake (but correctly encrypted)
  connection row directly.

## Why one shared backend, not a fresh one per test

All specs run serially (`workers: 1`, `fullyParallel: false`) against the *same*
backend process and database for the whole run — there is no per-test reset. Every
spec avoids collisions by generating its own unique email/company domain
(`uniqueEmail`, `uniqueCompanyEmail`, `uniqueDomain` in `helpers.ts`) rather than
relying on a clean slate. This is deliberate: restarting the backend (and re-paying
ChromaDB/ffmpeg-adjacent startup cost) per spec would make the suite much slower for
no real isolation benefit, since unique identities already prevent cross-test
interference.

## Files

- `constants.ts` — the ports/URLs both `playwright.config.ts` and every spec need.
- `helpers.ts` — login (both paths), onboarding, and email-capture helpers shared by
  every spec.
- One spec file per app area (`login`, `onboarding`, `dashboard`, `documents`, `ask`,
  `settings`, `calendar`, `profile`), each covering specific rows of the Phase D
  Streamlit→web parity table.
