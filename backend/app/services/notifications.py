from email.message import EmailMessage
import logging
import smtplib

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import ApprovedAssignment, Complaint, Team, TeamNotification, User

logger = logging.getLogger(__name__)


def _send_team_email(
    recipients: list[str],
    complaint: Complaint,
    assignment: ApprovedAssignment,
    team: Team,
) -> None:
    """Send assignment email to team members; never raise on failure."""
    if not settings.smtp_host or not recipients:
        if not settings.smtp_host:
            logger.info("SMTP not configured; skipping assignment email for %s", complaint.reference_code)
        return

    msg = EmailMessage()
    msg["Subject"] = f"[Campus Helpdesk] New Assignment {complaint.reference_code}: {complaint.subject}"
    msg["From"] = settings.smtp_from_email or settings.smtp_user or "noreply@campus.edu"
    msg["To"] = ", ".join(recipients)
    team_url = f"{settings.frontend_base_url.rstrip('/')}/team"
    summary = complaint.description[:280] + ("..." if len(complaint.description) > 280 else "")

    msg.set_content(
        f"Hello {team.name},\n\n"
        f"A complaint has been assigned to your team:\n"
        f"- Reference: {complaint.reference_code}\n"
        f"- Subject: {complaint.subject}\n"
        f"- Priority: {assignment.final_priority.upper()}\n"
        f"- Location: {complaint.location or 'Not specified'}\n"
        f"- Summary: {summary}\n\n"
        f"Handoff Instructions:\n{assignment.final_handoff}\n\n"
        f"Open Team Dashboard: {team_url}\n"
    )

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
    except Exception as exc:
        logger.warning("Failed to send assignment email for %s: %s", complaint.reference_code, type(exc).__name__)


def notify_assigned_team(
    db: Session,
    assignment: ApprovedAssignment,
    complaint: Complaint,
    team: Team,
    *,
    is_reassignment: bool = False,
) -> None:
    """Create persistent in-app notification (idempotent per assignment) and send email."""
    existing = (
        db.query(TeamNotification)
        .filter(TeamNotification.assignment_id == assignment.id)
        .first()
    )
    if existing is None:
        action_word = "reassigned" if is_reassignment else "assigned"
        db.add(
            TeamNotification(
                team_id=team.id,
                complaint_id=complaint.id,
                assignment_id=assignment.id,
                complaint_subject=complaint.subject,
                priority=assignment.final_priority,
                location=complaint.location,
                message=f"{complaint.reference_code} {action_word} to {team.name} ({assignment.final_priority} priority).",
                is_read=False,
            )
        )
        db.commit()

    recipients = [
        u.email
        for u in db.query(User)
        .filter(User.team_id == team.id, User.is_active.is_(True))
        .all()
    ]
    _send_team_email(recipients, complaint, assignment, team)
