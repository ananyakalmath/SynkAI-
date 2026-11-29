"""
Playwright E2E test support — never imported by normal application code.

Everything here is wired up by backend/testing/run_test_server.py and gated by
settings.OLLAMA_FAKE_MODE / settings.ENVIRONMENT, never enabled by accident in a real
run. See web/tests-e2e/README.md for the full harness.
"""
