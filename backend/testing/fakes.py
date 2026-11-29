"""
Deterministic, instant stand-ins for Ollama generation, Ollama embeddings and Whisper
transcription — installed only when settings.OLLAMA_FAKE_MODE is true (see
run_test_server.py), so the default Playwright suite runs in seconds against real HTTP/
DB/ChromaDB code paths without needing a real local Ollama server or GPU.

One real end-to-end upload test (web/tests-e2e-manual/) runs the server WITHOUT this —
OLLAMA_FAKE_MODE left False — against a real Ollama, so the mocked paths below are
never the only coverage of the actual LLM/embedding/transcription integration.

Each fake is keyed off the same `label`/call shape the real services already use
(backend/agents/*, backend/services/summary_service.py, backend/services/
retrieval_service.py, backend/services/vector_service.py) — nothing here reaches into
HTTP, so there is no Ollama server, model pull, or network access involved at all.
"""

import hashlib
import json
from typing import List, Optional

FAKE_ACTION_ITEM = {"task": "Follow up on the roadmap", "owner": "Test User", "status": "Pending"}
FAKE_DEADLINE = {"deadline": "Launch review", "date": "2026-12-01", "milestone": "GA readiness"}
FAKE_DECISION = "Proceed with the plan discussed."
FAKE_RISK = {"risk": "Dependency on a third-party API", "blocker": None}

_FAKE_JSON_BY_LABEL = {
    "summary_service": json.dumps({
        "executive_summary": "The team reviewed progress and agreed on next steps. [fake]",
        "key_discussion_points": ["Progress review", "Next steps", "Open questions"],
        "meeting_outcome": "Team aligned on next steps. [fake]",
    }),
    "summary_agent": json.dumps({
        "executive_summary": "The team reviewed progress and agreed on next steps. [fake]",
        "meeting_overview": "Discussion covered status, blockers and next steps. [fake]",
    }),
    "action_item_agent": json.dumps({"action_items": [FAKE_ACTION_ITEM]}),
    "deadline_agent": json.dumps({"deadlines": [FAKE_DEADLINE]}),
    "decision_agent": json.dumps({"decisions": [FAKE_DECISION]}),
    "risk_agent": json.dumps({"risks": [FAKE_RISK]}),
}


def _fake_generate(
    self,
    prompt: str,
    system_prompt: Optional[str] = None,
    json_format: bool = False,
    label: Optional[str] = None,
) -> str:
    if label == "rag_chat":
        return "This is a fake answer generated in OLLAMA_FAKE_MODE for E2E testing. [fake]"
    return _FAKE_JSON_BY_LABEL.get(label, json.dumps({}))


def _fake_check_health(self) -> bool:
    return True


def _fake_generate_embedding(self, text: str) -> List[float]:
    """
    A deterministic, content-derived vector — not a real embedding, but stable enough
    that ChromaDB similarity search behaves sanely (near-identical text gets a
    near-identical vector) without ever calling Ollama.
    """
    digest = hashlib.sha256((text or "").encode("utf-8")).digest()
    return [b / 255.0 for b in digest[:32]]


def _fake_transcribe(cls, media_path: str) -> str:
    return "This is a fake transcript generated in OLLAMA_FAKE_MODE for E2E testing. [fake]"


def install_fakes() -> None:
    """Monkeypatches the real Ollama/Whisper/embedding call sites in-process."""
    from backend.services.ollama_service import OllamaService
    from backend.services.transcription_service import TranscriptionService
    from backend.services.vector_service import VectorService

    OllamaService.generate = _fake_generate
    OllamaService.check_health = _fake_check_health
    VectorService.generate_embedding = _fake_generate_embedding
    TranscriptionService.transcribe = classmethod(_fake_transcribe)
