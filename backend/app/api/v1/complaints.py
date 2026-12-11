from datetime import datetime, timedelta, timezone
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import AISuggestion, ApprovedAssignment, Complaint, ComplaintUpdate, User
from app.schemas.complaints import (
    AISuggestionOut,
    CategoryCountOut,
    ComplaintCreate,
    ComplaintDetailOut,
    ComplaintOut,
    ComplaintUpdateOut,
    DailyVolumeOut,
    PaginatedComplaintsOut,
    PriorityMixOut,
    StaffOverviewStatsOut,
)
from app.services.gemini_triage import run_gemini_triage

router = APIRouter(prefix="/complaints", tags=["complaints"])


def _to_suggestion_out(item: AISuggestion) -> AISuggestionOut:
    return AISuggestionOut(
        id=item.id,
        complaint_id=item.complaint_id,
        status=item.status,
        model_name=item.model_name,
        suggested_category=item.suggested_category,
        suggested_priority=item.suggested_priority,
        suggested_team_id=item.suggested_team_id,
        suggested_team_code=item.suggested_team.code if item.suggested_team else None,
        suggested_next_action=item.suggested_next_action,
        suggested_handoff=item.suggested_handoff,
        reasoning=item.reasoning,
        failure_reason=item.failure_reason,
        manual_routing_required=(item.status != "generated"),
        created_at=item.created_at,
    )


@router.post("", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
def create_complaint(
    payload: ComplaintCreate,
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    """Submit a new campus complaint as an authenticated student."""
    reference_code = f"REQ-{uuid.uuid4().hex[:8].upper()}"
    complaint = Complaint(
        reference_code=reference_code,
        student_id=current_user.id,
        subject=payload.subject.strip(),
        location=payload.location.strip() if payload.location else None,
        description=payload.description.strip(),
        status="new",
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return ComplaintOut.model_validate(complaint)


@router.get("", response_model=PaginatedComplaintsOut)
def list_complaints(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None, max_length=100),
    current_user: User = Depends(require_roles("student", "staff")),
    db: Session = Depends(get_db),
) -> PaginatedComplaintsOut:
    """List complaints with pagination and filtering. Students see only their own."""
    query = db.query(Complaint)
    if current_user.role.name == "student":
        query = query.filter(Complaint.student_id == current_user.id)

    if status_filter:
        query = query.filter(Complaint.status == status_filter.strip())

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Complaint.reference_code.ilike(term),
                Complaint.subject.ilike(term),
                Complaint.description.ilike(term),
            )
        )

    total = query.count()
    items = (
        query.order_by(Complaint.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return PaginatedComplaintsOut(
        items=[ComplaintOut.model_validate(c) for c in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{complaint_id}", response_model=ComplaintDetailOut)
def get_complaint_detail(
    complaint_id: int,
    current_user: User = Depends(require_roles("student", "staff")),
    db: Session = Depends(get_db),
) -> ComplaintDetailOut:
    """Return complaint details, updates, and (for staff) AI suggestion history."""
    complaint = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.updates),
            joinedload(Complaint.ai_suggestions).joinedload(AISuggestion.suggested_team),
        )
        .filter(Complaint.id == complaint_id)
        .first()
    )
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    if current_user.role.name == "student" and complaint.student_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view your own complaints",
        )

    is_staff = current_user.role.name == "staff"
    visible_updates = [
        ComplaintUpdateOut.model_validate(u)
        for u in sorted(complaint.updates, key=lambda x: x.created_at)
        if is_staff or u.visibility == "public"
    ]
    suggestions = (
        [
            _to_suggestion_out(s)
            for s in sorted(complaint.ai_suggestions, key=lambda x: x.created_at, reverse=True)
        ]
        if is_staff
        else []
    )

    base = ComplaintOut.model_validate(complaint)
    return ComplaintDetailOut(
        **base.model_dump(),
        updates=visible_updates,
        ai_suggestions=suggestions,
    )


@router.post("/{complaint_id}/ai-triage", response_model=AISuggestionOut)
def trigger_ai_triage(
    complaint_id: int,
    current_user: User = Depends(require_roles("staff")),
    db: Session = Depends(get_db),
) -> AISuggestionOut:
    """Generate a Gemini AI triage suggestion for staff review (never auto-approves)."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    attempt = run_gemini_triage(db, complaint)
    loaded = (
        db.query(AISuggestion)
        .options(joinedload(AISuggestion.suggested_team))
        .filter(AISuggestion.id == attempt.id)
        .one()
    )
    return _to_suggestion_out(loaded)


@router.get("/staff/overview-stats", response_model=StaffOverviewStatsOut)
def get_staff_overview_stats(
    current_user: User = Depends(require_roles("staff")),
    db: Session = Depends(get_db),
) -> StaffOverviewStatsOut:
    """Return real aggregate counts from PostgreSQL for Staff Overview charts."""
    total_requests = db.query(Complaint).count()

    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=6)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)

    recent_complaints = db.query(Complaint).filter(Complaint.created_at >= start_dt).all()
    triaged_ids = {
        row[0]
        for row in db.query(AISuggestion.complaint_id)
        .filter(AISuggestion.status == "generated")
        .distinct()
        .all()
    }

    day_buckets: dict[str, dict[str, int]] = {}
    for offset in range(7):
        d = start_date + timedelta(days=offset)
        day_buckets[d.isoformat()] = {"day": d.strftime("%a"), "total_received": 0, "ai_triaged": 0}

    for c in recent_complaints:
        key = c.created_at.astimezone(timezone.utc).date().isoformat()
        if key in day_buckets:
            day_buckets[key]["total_received"] += 1
            if c.id in triaged_ids:
                day_buckets[key]["ai_triaged"] += 1

    weekly_volume = [DailyVolumeOut(**v) for v in day_buckets.values()]

    cat_rows = (
        db.query(ApprovedAssignment.final_category, func.count(ApprovedAssignment.id))
        .filter(ApprovedAssignment.is_active.is_(True))
        .group_by(ApprovedAssignment.final_category)
        .all()
    )
    category_counts = [CategoryCountOut(category=cat, count=cnt) for cat, cnt in cat_rows]

    prio_rows = (
        db.query(ApprovedAssignment.final_priority, func.count(ApprovedAssignment.id))
        .filter(ApprovedAssignment.is_active.is_(True))
        .group_by(ApprovedAssignment.final_priority)
        .all()
    )
    prio_map = {p: cnt for p, cnt in prio_rows}
    priority_mix = PriorityMixOut(
        high=prio_map.get("high", 0),
        medium=prio_map.get("medium", 0),
        low=prio_map.get("low", 0),
    )

    return StaffOverviewStatsOut(
        total_requests=total_requests,
        weekly_volume=weekly_volume,
        category_counts=category_counts,
        priority_mix=priority_mix,
    )
