# Real-Ollama E2E test (manual)

The default suite (`tests-e2e/`, `npm run test:e2e`) fakes Ollama/Whisper/embeddings
entirely (`backend/testing/fakes.py`) so it runs in seconds without any local model.
This directory holds the one test that deliberately does NOT do that, so the faked
path is never the *only* coverage of the real integration.

## Prerequisites

- A local Ollama server running (`ollama serve`).
- The configured models pulled: `ollama pull qwen3` and `ollama pull nomic-embed-text`
  (or whatever `OLLAMA_MODEL` / `OLLAMA_EMBED_MODEL` are set to).

## Run

```
npm run test:e2e:real
```

Still isolated from your real data — its own temp SQLite DB, uploads folder, and
ChromaDB collection every run (`backend/testing/run_test_server.py`), same as the
default suite. Only `OLLAMA_FAKE_MODE` differs. Expect this to take a couple of
minutes, not seconds — it's waiting on real local inference.
