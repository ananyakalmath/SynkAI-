"""
Pydantic schemas for the Playwright-only /testing/* routes (backend/routes/testing.py).
"""

from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class TestLoginRequest(BaseModel):
    email: EmailStr = Field(..., description="Email to sign in as — created if it doesn't exist yet")


class CapturedEmailResponse(BaseModel):
    to: str
    subject: str
    text_body: str
    html_body: Optional[str] = None
