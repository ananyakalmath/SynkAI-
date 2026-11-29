"""
Playwright-only test support routes.

Every handler here checks `settings.ENVIRONMENT == "test"` first and 404s otherwise —
see tests/test_testing_routes.py for the test proving that. ENVIRONMENT defaults to
"development" and is never "test" outside the E2E harness (backend/testing/
run_test_server.py), so these routes are not reachable in a normal dev or production
run even though the router is always mounted (mounting it unconditionally, rather than
only when ENVIRONMENT=="test", is what makes the 404 actually testable with a plain
monkeypatch of settings.ENVIRONMENT instead of needing to restart the process).

/testing/login exists because real "Sign in with Google" cannot be automated against
Google's actual OAuth servers in a test — it substitutes only for that one step, the
same way verify_email_code already does for the emailed-code flow. Everything after
sign-in (onboarding, workspace membership, etc.) goes through the same real code every
other login path does.
"""

from fastapi import APIRouter, Depends, HTTPException, status

from backend.config import settings
from backend.db import get_db
from backend.dependencies import get_session_user
from backend.models.auth import AuthResult, UserProfileResponse, WorkspaceInfo
from backend.models.testing import CapturedEmailResponse, TestLoginRequest
from backend.services import auth_service, email_service, google_calendar_service
from backend.services.auth_service import AuthContext
from backend.utils.logger import get_logger

logger = get_logger(__name__)
router = APIRouter(prefix="/testing", tags=["Testing (E2E only)"])


def _require_test_environment() -> None:
    if settings.ENVIRONMENT != "test":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _profile_for(context: AuthContext) -> UserProfileResponse:
    workspace = None
    if context.workspace_id:
        ws = auth_service.get_workspace(context.workspace_id)
        if ws:
            workspace = WorkspaceInfo(id=ws["id"], company_name=ws["company_name"], domain=ws["domain"])

    return UserProfileResponse(
        id=context.user_id,
        email=context.email,
        full_name=context.full_name,
        onboarded=context.onboarded,
        google_connected=context.google_connected,
        role_title=context.title,
        workspace=workspace,
        membership_role=context.role,
        membership_status=context.membership_status,
    )


@router.post("/login", response_model=AuthResult)
async def test_login(request: TestLoginRequest) -> AuthResult:
    """
    Stands in for "Sign in with Google" in E2E tests: finds-or-creates a user by email
    and issues a real session, with no Google round trip. 404s unless ENVIRONMENT=test.

    Also marks the account as Google-connected (a fake google_sub, same effect
    get_or_create_user_by_google has) — a real Google sign-in would do exactly that,
    and the Profile page's "Connected via Google Sign-In" state needs it to be true
    for an account that arrived through this route to be representative.
    """
    _require_test_environment()

    user_id = auth_service.get_or_create_user_by_email(request.email)
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET google_sub = COALESCE(google_sub, ?) WHERE id = ?",
            (f"e2e-fake-google-sub-{user_id}", user_id),
        )

    session_token = auth_service.create_session(user_id)
    context = auth_service.resolve_session(session_token)

    return AuthResult(session_token=session_token, user=_profile_for(context))


@router.get("/last-email", response_model=CapturedEmailResponse)
async def last_email(to: str) -> CapturedEmailResponse:
    """
    Returns the most recent email captured for `to` (login codes, invites, meeting
    invites/reminders — anything sent via EmailService.send, which never touches real
    SMTP while ENVIRONMENT=test). 404s unless ENVIRONMENT=test, or if nothing was
    captured for that address.
    """
    _require_test_environment()

    captured = email_service.get_last_captured_email(to)
    if captured is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"No email captured for '{to}'.")
    return CapturedEmailResponse(**captured)


@router.post("/seed-calendar-connection")
async def seed_calendar_connection(context: AuthContext = Depends(get_session_user)) -> dict:
    """
    Creates a fake "connected" Google Calendar connection for the current session,
    without an OAuth round trip — so the Profile/Calendar "connected" UI state and the
    Disconnect button can be tested without touching Google's real APIs. 404s unless
    ENVIRONMENT=test.
    """
    _require_test_environment()

    google_calendar_service.save_connection(
        user_id=context.user_id,
        refresh_token="e2e-fake-refresh-token",
        access_token="e2e-fake-access-token",
        expires_in=3600,
        scope="https://www.googleapis.com/auth/calendar.events",
    )
    return {"connected": True}
