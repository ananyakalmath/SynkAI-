"""
Tests for the read-only meeting listing endpoint that backs the SynkAI dashboard.
"""

from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app
from backend.models.analysis import MeetingAnalysisResponse
from backend.models.summary import SummaryResponse
from tests.conftest import TEST_WORKSPACE_ID, _seed_default_test_identity

client = TestClient(app)


def test_meetings_endpoint_groups_chunks_by_document():
    """
    Each indexed document should appear once, newest first, with its chunk count.
    """
    stored = {
        "metadatas": [
            {"document_id": "doc-a", "filename": "sprint.docx", "upload_timestamp": "2026-09-10T09:00:00+00:00"},
            {"document_id": "doc-a", "filename": "sprint.docx", "upload_timestamp": "2026-09-10T09:00:01+00:00"},
            {"document_id": "doc-b", "filename": "review.txt", "upload_timestamp": "2026-09-11T14:00:00+00:00"},
        ]
    }

    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.return_value = stored
        response = client.get("/meetings")

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 2

    # Newest first.
    assert [m["document_id"] for m in payload["meetings"]] == ["doc-b", "doc-a"]

    doc_a = payload["meetings"][1]
    assert doc_a["filename"] == "sprint.docx"
    assert doc_a["number_of_chunks"] == 2
    assert doc_a["indexed_at"] == "2026-09-10T09:00:00+00:00"


def test_meetings_endpoint_handles_empty_store():
    """
    An empty vector store is a valid state, not an error.
    """
    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.return_value = {"metadatas": []}
        response = client.get("/meetings")

    assert response.status_code == 200
    assert response.json() == {"meetings": [], "total": 0}


def test_meetings_endpoint_reports_store_failure():
    """
    A failing vector store must surface as an explicit error, not an empty list.
    """
    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.side_effect = RuntimeError("chroma unavailable")
        response = client.get("/meetings")

    assert response.status_code == 500
    assert "chroma unavailable" in response.json()["detail"]


def test_meetings_endpoint_flags_which_documents_have_a_summary_or_analysis():
    """
    The /documents list needs to show status badges without an extra request per
    document — has_summary/has_analysis come from the same persistence Phase C added
    for GET /summarize/{id} and GET /meeting/analyze/{id}.
    """
    from backend.services import analysis_store, summary_store

    _seed_default_test_identity()
    summary_store.save_summary(
        TEST_WORKSPACE_ID,
        "doc-a",
        SummaryResponse(
            executive_summary="x", key_discussion_points=[], meeting_outcome="x", model_used="qwen3"
        ).model_dump(),
    )
    analysis_store.save_analysis(
        TEST_WORKSPACE_ID, "doc-b", MeetingAnalysisResponse(executive_summary="x").model_dump()
    )

    stored = {
        "metadatas": [
            {"document_id": "doc-a", "filename": "sprint.docx", "upload_timestamp": "2026-09-10T09:00:00+00:00"},
            {"document_id": "doc-b", "filename": "review.txt", "upload_timestamp": "2026-09-11T14:00:00+00:00"},
            {"document_id": "doc-c", "filename": "standup.txt", "upload_timestamp": "2026-09-12T09:00:00+00:00"},
        ]
    }
    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.return_value = stored
        response = client.get("/meetings")

    assert response.status_code == 200
    by_id = {m["document_id"]: m for m in response.json()["meetings"]}
    assert by_id["doc-a"]["has_summary"] is True
    assert by_id["doc-a"]["has_analysis"] is False
    assert by_id["doc-b"]["has_summary"] is False
    assert by_id["doc-b"]["has_analysis"] is True
    assert by_id["doc-c"]["has_summary"] is False
    assert by_id["doc-c"]["has_analysis"] is False


def test_meeting_stats_sums_action_items_decisions_and_deadlines():
    """
    The dashboard's Quick Stats cards need totals across every stored analysis in the
    workspace — the same aggregation the old Streamlit dashboard did over local
    session state (frontend/components/store.py:stats).
    """
    from backend.services import analysis_store

    _seed_default_test_identity()
    analysis_store.save_analysis(
        TEST_WORKSPACE_ID,
        "doc-a",
        MeetingAnalysisResponse(
            executive_summary="x",
            action_items=[{"task": "Ship it", "owner": "Ananya"}],
            decisions=["Ship in Q3", "Use qwen3"],
            deadlines=[{"deadline": "Launch", "date": "2026-10-01", "milestone": "GA release"}],
        ).model_dump(),
    )
    analysis_store.save_analysis(
        TEST_WORKSPACE_ID,
        "doc-b",
        MeetingAnalysisResponse(
            executive_summary="x",
            action_items=[{"task": "Review PR", "owner": "Ananya"}],
            decisions=[],
            deadlines=[],
        ).model_dump(),
    )

    stored = {
        "metadatas": [
            {"document_id": "doc-a", "filename": "sprint.docx", "upload_timestamp": "2026-09-10T09:00:00+00:00"},
            {"document_id": "doc-b", "filename": "review.txt", "upload_timestamp": "2026-09-11T14:00:00+00:00"},
            {"document_id": "doc-c", "filename": "standup.txt", "upload_timestamp": "2026-09-12T09:00:00+00:00"},
        ]
    }
    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.return_value = stored
        response = client.get("/meetings/stats")

    assert response.status_code == 200
    assert response.json() == {
        "meetings": 3,
        "action_items": 2,
        "decisions": 2,
        "deadlines": 1,
    }


def test_meeting_stats_with_no_analyses_is_all_zero():
    with patch("backend.routes.meetings.vector_service.collection") as collection:
        collection.get.return_value = {"metadatas": []}
        response = client.get("/meetings/stats")

    assert response.status_code == 200
    assert response.json() == {"meetings": 0, "action_items": 0, "decisions": 0, "deadlines": 0}
