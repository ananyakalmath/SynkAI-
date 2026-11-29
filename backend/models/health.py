"""
Pydantic response models for health endpoints.
"""

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """
    Pydantic model representing the response for GET /health.
    """
    status: str = Field(default="ok", description="Operational status of the API")


class SystemInfoResponse(BaseModel):
    """
    Non-sensitive configuration shown on the web app's Settings page — the backend
    equivalent of what the old Streamlit app read directly from its own environment,
    since the SvelteKit app has no server process of its own to read these from.
    """
    backend_url: str
    environment: str
    ollama_model: str
    ollama_embed_model: str
    ollama_max_concurrency: int
    chroma_collection: str
    max_upload_size_mb: int
    max_media_upload_size_mb: int
