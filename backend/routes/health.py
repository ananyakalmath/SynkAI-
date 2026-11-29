"""
Health check route handler.
"""

from fastapi import APIRouter, Depends, HTTPException
from backend.config import settings
from backend.dependencies import get_current_user
from backend.models.health import HealthResponse, SystemInfoResponse
from backend.services.auth_service import AuthContext
from backend.utils.logger import get_logger

logger = get_logger(__name__)
router = APIRouter()


@router.get("/health", response_model=HealthResponse, status_code=200)
async def health_check() -> HealthResponse:
    """
    HTTP GET /health endpoint.

    Returns:
        HealthResponse: JSON response {"status": "ok"}.

    Raises:
        HTTPException: If an unexpected error occurs during health evaluation.
    """
    try:
        logger.info("Health check endpoint pinged.")
        return HealthResponse(status="ok")
    except Exception as exc:
        logger.error(f"Error during health check: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail="Health check failed")


@router.get("/health/info", response_model=SystemInfoResponse, status_code=200)
async def system_info(current: AuthContext = Depends(get_current_user)) -> SystemInfoResponse:
    """Non-sensitive configuration for the web app's Settings page."""
    return SystemInfoResponse(
        backend_url=settings.BACKEND_URL,
        environment=settings.ENVIRONMENT,
        ollama_model=settings.OLLAMA_MODEL,
        ollama_embed_model=settings.OLLAMA_EMBED_MODEL,
        ollama_max_concurrency=settings.OLLAMA_MAX_CONCURRENCY,
        chroma_collection=settings.CHROMA_COLLECTION_NAME,
        max_upload_size_mb=settings.MAX_UPLOAD_SIZE_MB,
        max_media_upload_size_mb=settings.MAX_MEDIA_UPLOAD_SIZE_MB,
    )
