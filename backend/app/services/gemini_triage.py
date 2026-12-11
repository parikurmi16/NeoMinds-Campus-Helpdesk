import json
from typing import Optional

from google import genai
from google.genai import types
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import AISuggestion, Complaint, Team
from app.schemas.complaints import GeminiTriageOutput

SYSTEM_PROMPT = (
    "You are a campus helpdesk triage assistant. Analyze the student's complaint and return "
    "structured JSON with:\n"
    "- category: one of network, residence, accounts, student, lab, exams, other\n"
    "- priority: high, medium, or low (high if safety risk, outage blocking exams/classes, or urgent deadline)\n"
    "- team_code: one of network, facilities, accounts, student, labs, exams "
    "(note: residence maps to facilities, lab maps to labs)\n"
    "- next_action: concise recommended next step for helpdesk staff\n"
    "- handoff: clear, actionable instructions telling the receiving team what to check or do\n"
    "- reason: brief explanation of why this category and priority were chosen"
)


def _record_attempt(
    db: Session,
    complaint_id: int,
    status: str,
    model_name: str,
    *,
    suggested_category: Optional[str] = None,
    suggested_priority: Optional[str] = None,
    suggested_team_id: Optional[int] = None,
    suggested_next_action: Optional[str] = None,
    suggested_handoff: Optional[str] = None,
    reasoning: Optional[str] = None,
    failure_reason: Optional[str] = None,
) -> AISuggestion:
    attempt = AISuggestion(
        complaint_id=complaint_id,
        suggested_category=suggested_category,
        suggested_priority=suggested_priority,
        suggested_team_id=suggested_team_id,
        suggested_next_action=suggested_next_action,
        suggested_handoff=suggested_handoff,
        reasoning=reasoning,
        model_name=model_name,
        status=status,
        failure_reason=failure_reason,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt


def run_gemini_triage(db: Session, complaint: Complaint) -> AISuggestion:
    """Call Gemini for structured triage and persist every attempt in ai_suggestions."""
    model_name = settings.gemini_model

    if not settings.gemini_api_key or settings.gemini_api_key == "your_gemini_api_key_here":
        return _record_attempt(
            db,
            complaint.id,
            status="unavailable",
            model_name=model_name,
            failure_reason="Gemini API key is not configured.",
        )

    prompt = (
        f"Subject: {complaint.subject}\n"
        f"Location: {complaint.location or 'Not specified'}\n"
        f"Description: {complaint.description}"
    )

    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=GeminiTriageOutput,
                temperature=0.2,
            ),
        )
        raw_text = (response.text or "").strip()
        if not raw_text:
            return _record_attempt(
                db,
                complaint.id,
                status="invalid",
                model_name=model_name,
                failure_reason="Gemini returned an empty response.",
            )
    except Exception as exc:
        return _record_attempt(
            db,
            complaint.id,
            status="failed",
            model_name=model_name,
            failure_reason=f"Gemini request failed: {type(exc).__name__}",
        )

    try:
        parsed = GeminiTriageOutput.model_validate(json.loads(raw_text))
    except (json.JSONDecodeError, ValidationError) as exc:
        return _record_attempt(
            db,
            complaint.id,
            status="invalid",
            model_name=model_name,
            failure_reason=f"Invalid AI response format: {type(exc).__name__}",
        )

    team = db.query(Team).filter(Team.code == parsed.team_code.strip().lower()).first()
    if team is None:
        return _record_attempt(
            db,
            complaint.id,
            status="invalid",
            model_name=model_name,
            suggested_category=parsed.category,
            suggested_priority=parsed.priority,
            suggested_next_action=parsed.next_action,
            suggested_handoff=parsed.handoff,
            reasoning=parsed.reason,
            failure_reason=f"Returned team_code '{parsed.team_code}' does not match any active team.",
        )

    return _record_attempt(
        db,
        complaint.id,
        status="generated",
        model_name=model_name,
        suggested_category=parsed.category,
        suggested_priority=parsed.priority,
        suggested_team_id=team.id,
        suggested_next_action=parsed.next_action,
        suggested_handoff=parsed.handoff,
        reasoning=parsed.reason,
    )
