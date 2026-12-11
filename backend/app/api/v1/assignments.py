from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles, require_team_access
from app.db.session import get_db
from app.models import (
    AISuggestion,
    ApprovedAssignment,
    Complaint,
    ComplaintUpdate,
    Team,
    TeamNotification,
    User,
)
from app.schemas.assignments import (
    ApproveAssignmentRequest,
    AssignmentOut,
    ReassignRequest,
    TeamAssignmentDetailOut,
    TeamNotificationOut,
    WorkUpdateRequest,
)
from app.schemas.complaints import ComplaintAttachmentOut, ComplaintUpdateOut
from app.services.notifications import notify_assigned_team

router = APIRouter(tags=["assignments"])

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "assigned": {"in_progress", "waiting", "resolved"},
    "in_progress": {"waiting", "resolved"},
    "waiting": {"in_progress", "resolved"},
    "resolved": set(),
}


def _to_assignment_out(a: ApprovedAssignment) -> AssignmentOut:
    return AssignmentOut(
        id=a.id,
        complaint_id=a.complaint_id,
        ai_suggestion_id=a.ai_suggestion_id,
        team_id=a.team_id,
        team_code=a.team.code,
        team_name=a.team.name,
        approved_by=a.approved_by,
        final_category=a.final_category,
        final_priority=a.final_priority,
        final_handoff=a.final_handoff,
        was_corrected=a.was_corrected,
        is_manual_override=a.is_manual_override,
        is_active=a.is_active,
        approved_at=a.approved_at,
        ended_at=a.ended_at,
        superseded_by_id=a.superseded_by_id,
    )


@router.post(
    "/complaints/{complaint_id}/approve-assignment",
    response_model=AssignmentOut,
    status_code=status.HTTP_201_CREATED,
)
def approve_assignment(
    complaint_id: int,
    payload: ApproveAssignmentRequest,
    current_user: User = Depends(require_roles("staff")),
    db: Session = Depends(get_db),
) -> AssignmentOut:
    """Explicitly approve and save an assignment (with or without an AI suggestion)."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    existing_active = (
        db.query(ApprovedAssignment)
        .filter(ApprovedAssignment.complaint_id == complaint_id, ApprovedAssignment.is_active.is_(True))
        .first()
    )
    if existing_active is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Complaint already has an active assignment; use reassign instead",
        )

    team = db.query(Team).filter(Team.code == payload.team_code.strip().lower()).first()
    if team is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid receiving team code")

    if payload.ai_suggestion_id is not None:
        suggestion = db.query(AISuggestion).filter(AISuggestion.id == payload.ai_suggestion_id).first()
        if suggestion is None or suggestion.complaint_id != complaint_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="AI suggestion does not belong to this complaint",
            )

    assignment = ApprovedAssignment(
        complaint_id=complaint_id,
        ai_suggestion_id=payload.ai_suggestion_id,
        team_id=team.id,
        approved_by=current_user.id,
        final_category=payload.final_category.strip().lower(),
        final_priority=payload.final_priority,
        final_handoff=payload.final_handoff.strip(),
        was_corrected=payload.was_corrected,
        is_manual_override=payload.is_manual_override or (payload.ai_suggestion_id is None),
        is_active=True,
    )
    db.add(assignment)
    complaint.status = "assigned"
    db.add(
        ComplaintUpdate(
            complaint_id=complaint_id,
            author_id=current_user.id,
            event_type="assignment",
            visibility="internal",
            message=f"Assigned to {team.name} ({payload.final_priority} priority).",
        )
    )
    db.add(
        ComplaintUpdate(
            complaint_id=complaint_id,
            author_id=current_user.id,
            event_type="staff_reply",
            visibility="public",
            message=(
                f"Your complaint has been reviewed and assigned to the {team.name} team. "
                "The team will investigate the issue and provide further updates."
            ),
        )
    )
    db.commit()

    loaded = (
        db.query(ApprovedAssignment)
        .options(joinedload(ApprovedAssignment.team))
        .filter(ApprovedAssignment.id == assignment.id)
        .one()
    )
    notify_assigned_team(db, loaded, complaint, team, is_reassignment=False)
    return _to_assignment_out(loaded)


@router.post("/complaints/{complaint_id}/reassign", response_model=AssignmentOut)
def reassign_complaint(
    complaint_id: int,
    payload: ReassignRequest,
    current_user: User = Depends(require_roles("staff")),
    db: Session = Depends(get_db),
) -> AssignmentOut:
    """Transactionally supersede the active assignment and create a new active assignment."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    current_active = (
        db.query(ApprovedAssignment)
        .filter(ApprovedAssignment.complaint_id == complaint_id, ApprovedAssignment.is_active.is_(True))
        .first()
    )
    if current_active is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Complaint has no active assignment to reassign",
        )

    new_team = db.query(Team).filter(Team.code == payload.team_code.strip().lower()).first()
    if new_team is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid receiving team code")

    now = datetime.now(timezone.utc)
    # Deactivate old assignment first so partial unique index allows inserting the new active one
    current_active.is_active = False
    current_active.ended_at = now
    db.flush()

    new_assignment = ApprovedAssignment(
        complaint_id=complaint_id,
        ai_suggestion_id=current_active.ai_suggestion_id,
        team_id=new_team.id,
        approved_by=current_user.id,
        final_category=(payload.final_category or current_active.final_category).strip().lower(),
        final_priority=payload.final_priority or current_active.final_priority,
        final_handoff=payload.final_handoff.strip(),
        was_corrected=True,
        is_manual_override=current_active.is_manual_override,
        is_active=True,
    )
    db.add(new_assignment)
    db.flush()

    current_active.superseded_by_id = new_assignment.id
    complaint.status = "assigned"
    db.add(
        ComplaintUpdate(
            complaint_id=complaint_id,
            author_id=current_user.id,
            event_type="reassignment",
            visibility="internal",
            message=f"Reassigned to {new_team.name}." + (f" Reason: {payload.reason}" if payload.reason else ""),
        )
    )
    db.commit()

    loaded = (
        db.query(ApprovedAssignment)
        .options(joinedload(ApprovedAssignment.team))
        .filter(ApprovedAssignment.id == new_assignment.id)
        .one()
    )
    notify_assigned_team(db, loaded, complaint, new_team, is_reassignment=True)
    return _to_assignment_out(loaded)


@router.get("/team/assignments", response_model=list[TeamAssignmentDetailOut])
def list_team_assignments(
    current_user: User = Depends(require_roles("team")),
    db: Session = Depends(get_db),
) -> list[TeamAssignmentDetailOut]:
    """List active assignments belonging strictly to the authenticated team user's team."""
    if current_user.team_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is not linked to a team")

    rows = (
        db.query(ApprovedAssignment)
        .options(
            joinedload(ApprovedAssignment.team),
            joinedload(ApprovedAssignment.complaint).joinedload(Complaint.attachments),
        )
        .filter(
            ApprovedAssignment.team_id == current_user.team_id,
            ApprovedAssignment.is_active.is_(True),
        )
        .order_by(ApprovedAssignment.approved_at.desc())
        .all()
    )
    return [
        TeamAssignmentDetailOut(
            assignment=_to_assignment_out(row),
            complaint_id=row.complaint.id,
            reference_code=row.complaint.reference_code,
            subject=row.complaint.subject,
            location=row.complaint.location,
            description=row.complaint.description,
            status=row.complaint.status,
            attachments=[
                ComplaintAttachmentOut.model_validate(a)
                for a in sorted(row.complaint.attachments, key=lambda x: x.created_at)
            ],
        )
        for row in rows
    ]


@router.post("/team/assignments/{complaint_id}/updates", response_model=ComplaintUpdateOut)
def add_team_work_update(
    complaint_id: int,
    payload: WorkUpdateRequest,
    current_user: User = Depends(require_roles("team")),
    db: Session = Depends(get_db),
) -> ComplaintUpdateOut:
    """Allow the assigned receiving team to record work updates and valid status transitions."""
    active = (
        db.query(ApprovedAssignment)
        .options(joinedload(ApprovedAssignment.complaint))
        .filter(ApprovedAssignment.complaint_id == complaint_id, ApprovedAssignment.is_active.is_(True))
        .first()
    )
    if active is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active assignment for this complaint")

    require_team_access(active.team_id, current_user)

    complaint = active.complaint
    if payload.new_status is not None and payload.new_status != complaint.status:
        allowed = ALLOWED_STATUS_TRANSITIONS.get(complaint.status, set())
        if payload.new_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status transition from '{complaint.status}' to '{payload.new_status}'",
            )
        complaint.status = payload.new_status

    update = ComplaintUpdate(
        complaint_id=complaint_id,
        author_id=current_user.id,
        event_type="status_change" if payload.new_status else "team_note",
        visibility=payload.visibility,
        message=payload.message.strip(),
    )
    db.add(update)
    db.commit()
    db.refresh(update)
    return ComplaintUpdateOut.model_validate(update)


@router.get("/team/notifications", response_model=list[TeamNotificationOut])
def list_team_notifications(
    current_user: User = Depends(require_roles("team")),
    db: Session = Depends(get_db),
) -> list[TeamNotificationOut]:
    """List persistent in-app notifications belonging to the authenticated team."""
    if current_user.team_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is not linked to a team")

    rows = (
        db.query(TeamNotification)
        .filter(TeamNotification.team_id == current_user.team_id)
        .order_by(TeamNotification.created_at.desc())
        .limit(50)
        .all()
    )
    return [TeamNotificationOut.model_validate(r) for r in rows]


@router.post("/team/notifications/{notification_id}/read", response_model=TeamNotificationOut)
def mark_team_notification_read(
    notification_id: int,
    current_user: User = Depends(require_roles("team")),
    db: Session = Depends(get_db),
) -> TeamNotificationOut:
    """Mark a team notification as read (enforces team ownership)."""
    notif = db.query(TeamNotification).filter(TeamNotification.id == notification_id).first()
    if notif is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    require_team_access(notif.team_id, current_user)

    if not notif.is_read:
        notif.is_read = True
        db.commit()
        db.refresh(notif)
    return TeamNotificationOut.model_validate(notif)
