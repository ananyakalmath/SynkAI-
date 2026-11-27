"""
Summary Store for SynkAI.

/summarize returns its result synchronously and (until now) kept no record of it —
fine for the old Streamlit app, which papered over this with a local, Streamlit-side
JSON file, but not for the stateless web frontend, which has no equivalent client-side
session state and needs to re-fetch a document's summary after navigating away.
"""

import datetime
import json
from typing import Any, Dict, Optional, Set

from backend.db import get_db
from backend.utils.logger import get_logger

logger = get_logger(__name__)


def save_summary(workspace_id: str, document_id: str, summary: Dict[str, Any]) -> None:
    """Persists a snapshot of a summary result."""
    with get_db() as conn:
        conn.execute(
            "INSERT INTO meeting_summaries (workspace_id, document_id, summary_json, created_at) "
            "VALUES (?, ?, ?, ?)",
            (
                workspace_id,
                document_id,
                json.dumps(summary),
                datetime.datetime.now(datetime.timezone.utc).isoformat(),
            ),
        )


def get_latest_summary(workspace_id: str, document_id: str) -> Optional[Dict[str, Any]]:
    """Returns the most recent summary saved for `document_id`, scoped to `workspace_id`."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT summary_json FROM meeting_summaries "
            "WHERE workspace_id = ? AND document_id = ? ORDER BY created_at DESC LIMIT 1",
            (workspace_id, document_id),
        ).fetchone()

    if row is None:
        return None

    try:
        return json.loads(row["summary_json"])
    except (json.JSONDecodeError, TypeError) as exc:
        logger.error(f"Corrupt stored summary for document '{document_id}': {exc}")
        return None


def document_ids_with_summary(workspace_id: str) -> Set[str]:
    """Every document_id in `workspace_id` that has at least one saved summary."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT DISTINCT document_id FROM meeting_summaries WHERE workspace_id = ?",
            (workspace_id,),
        ).fetchall()
    return {row["document_id"] for row in rows}
