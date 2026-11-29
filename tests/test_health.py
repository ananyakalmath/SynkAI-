"""
Unit tests for backend health check endpoints.
"""

from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)


def test_health_endpoint():
    """
    Test GET /health returns HTTP 200 OK and expected status payload.
    """
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_info_returns_non_sensitive_system_config():
    """
    GET /health/info backs the web app's Settings page (Phase D) — it needs the
    model/vector-store configuration the old Streamlit app read directly from its own
    process environment, since the SvelteKit app has no equivalent server process of
    its own to read these from.
    """
    response = client.get("/health/info")

    assert response.status_code == 200
    payload = response.json()
    assert set(payload.keys()) == {
        "backend_url",
        "environment",
        "ollama_model",
        "ollama_embed_model",
        "ollama_max_concurrency",
        "chroma_collection",
        "max_upload_size_mb",
        "max_media_upload_size_mb",
    }
