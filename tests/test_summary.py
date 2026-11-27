"""
Tests for summary persistence: POST /summarize saves its result when a document_id is
given (so the stateless web frontend can re-fetch it after navigating away, unlike the
old Streamlit app's local-file workaround), and GET /summarize/{document_id} serves it
back, workspace-scoped.
"""

from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app
from backend.models.summary import SummaryResponse
from tests.conftest import TEST_WORKSPACE_ID, _seed_default_test_identity

client = TestClient(app)

FAKE_SUMMARY = SummaryResponse(
    executive_summary="The team aligned on the Q3 roadmap.",
    key_discussion_points=["Budget", "Hiring plan"],
    meeting_outcome="Roadmap approved.",
    model_used="qwen3",
    filename="standup.txt",
)


def test_summarize_with_document_id_persists_and_is_refetchable():
    with patch("backend.routes.summary.summary_service.generate_summary", return_value=FAKE_SUMMARY):
        created = client.post(
            "/summarize",
            json={"transcript_text": "We discussed the roadmap.", "document_id": "doc-sum-1"},
        )
    assert created.status_code == 200

    fetched = client.get("/summarize/doc-sum-1")
    assert fetched.status_code == 200
    assert fetched.json()["executive_summary"] == "The team aligned on the Q3 roadmap."


def test_summarize_without_document_id_is_not_persisted():
    with patch("backend.routes.summary.summary_service.generate_summary", return_value=FAKE_SUMMARY):
        response = client.post("/summarize", json={"transcript_text": "Ad-hoc text, no document_id."})
    assert response.status_code == 200

    fetched = client.get("/summarize/does-not-exist")
    assert fetched.status_code == 404


def test_get_summary_404_when_none_saved():
    response = client.get("/summarize/never-summarized")
    assert response.status_code == 404


def test_get_summary_is_workspace_scoped():
    import datetime

    from backend.db import get_db
    from backend.services import summary_store

    _seed_default_test_identity()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    with get_db() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO workspaces (id, company_name, domain, created_at) VALUES (?, ?, ?, ?)",
            ("some-other-workspace", "Other Co", "other-co.example", now),
        )
    summary_store.save_summary("some-other-workspace", "shared-doc-id", FAKE_SUMMARY.model_dump())

    # TEST_WORKSPACE_ID (the default auth override) never saved anything for this
    # document_id, even though it exists for a different workspace.
    response = client.get("/summarize/shared-doc-id")
    assert response.status_code == 404

    summary_store.save_summary(TEST_WORKSPACE_ID, "shared-doc-id", FAKE_SUMMARY.model_dump())
    response = client.get("/summarize/shared-doc-id")
    assert response.status_code == 200
