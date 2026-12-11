from datetime import datetime, timedelta, timezone
from pathlib import Path
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import (
    AISuggestion,
    ApprovedAssignment,
    Complaint,
    ComplaintAttachment,
    ComplaintUpdate,
    User,
)
from app.schemas.complaints import (
    AISuggestionOut,
    CategoryCountOut,
    ComplaintAttachmentOut,
    ComplaintCreate,
    ComplaintDetailOut,
    ComplaintOut,
    ComplaintUpdateOut,
    DailyVolumeOut,
    PaginatedComplaintsOut,
    PriorityMixOut,
    StaffOverviewStatsOut,
    StaffUpdateCreate,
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
        student_category=payload.student_category.strip() if payload.student_category else None,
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
            joinedload(Complaint.attachments),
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
    attachments = [
        ComplaintAttachmentOut.model_validate(a)
        for a in sorted(complaint.attachments, key=lambda x: x.created_at)
    ]
    return ComplaintDetailOut(
        **base.model_dump(),
        updates=visible_updates,
        ai_suggestions=suggestions,
        attachments=attachments,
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


@router.post(
    "/{complaint_id}/updates",
    response_model=ComplaintUpdateOut,
    status_code=status.HTTP_201_CREATED,
)
def add_staff_update(
    complaint_id: int,
    payload: StaffUpdateCreate,
    current_user: User = Depends(require_roles("staff")),
    db: Session = Depends(get_db),
) -> ComplaintUpdateOut:
    """Allow staff to post a public or internal update on a complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    update = ComplaintUpdate(
        complaint_id=complaint_id,
        author_id=current_user.id,
        event_type="staff_reply",
        visibility=payload.visibility,
        message=payload.message.strip(),
    )
    db.add(update)
    db.commit()
    db.refresh(update)
    return ComplaintUpdateOut.model_validate(update)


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


UPLOAD_DIR = (Path(__file__).resolve().parent.parent.parent.parent / "uploads").resolve()
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_ATTACHMENTS_PER_COMPLAINT = 5


def _detect_image_type(data: bytes) -> Optional[tuple[str, str]]:
    """Validate actual image magic bytes and return (content_type, extension)."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None


@router.post(
    "/{complaint_id}/attachments",
    response_model=list[ComplaintAttachmentOut],
    status_code=status.HTTP_201_CREATED,
)
async def upload_complaint_attachments(
    complaint_id: int,
    files: list[UploadFile] = File(...),
    current_user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
) -> list[ComplaintAttachmentOut]:
    """Upload up to 5 validated images (JPG/PNG/WEBP, max 5 MB each) for own complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if complaint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    if complaint.student_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only upload attachments to your own complaints",
        )

    existing_count = (
        db.query(ComplaintAttachment)
        .filter(ComplaintAttachment.complaint_id == complaint_id)
        .count()
    )
    if existing_count + len(files) > MAX_ATTACHMENTS_PER_COMPLAINT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum {MAX_ATTACHMENTS_PER_COMPLAINT} images allowed per complaint",
        )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    created: list[ComplaintAttachment] = []

    for upload in files:
        content = await upload.read()
        if len(content) == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file is not allowed")
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Image exceeds maximum allowed size of 5 MB",
            )

        detected = _detect_image_type(content)
        if detected is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported file type. Allowed formats: JPG, JPEG, PNG, WEBP",
            )

        content_type, ext = detected
        stored_name = f"{uuid.uuid4().hex}{ext}"
        dest_path = (UPLOAD_DIR / stored_name).resolve()
        if dest_path.parent != UPLOAD_DIR:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid file path")

        dest_path.write_bytes(content)
        safe_original = Path(upload.filename or f"image{ext}").name[:255]
        record = ComplaintAttachment(
            complaint_id=complaint_id,
            file_name=stored_name,
            original_file_name=safe_original,
            file_path=str(dest_path),
            content_type=content_type,
            file_size=len(content),
        )
        db.add(record)
        created.append(record)

    db.commit()
    for rec in created:
        db.refresh(rec)
    return [ComplaintAttachmentOut.model_validate(rec) for rec in created]


@router.get("/{complaint_id}/attachments/{attachment_id}")
def download_complaint_attachment(
    complaint_id: int,
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Download a complaint attachment if the user is authorized for this complaint."""
    attachment = (
        db.query(ComplaintAttachment)
        .options(joinedload(ComplaintAttachment.complaint))
        .filter(
            ComplaintAttachment.id == attachment_id,
            ComplaintAttachment.complaint_id == complaint_id,
        )
        .first()
    )
    if attachment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    role = current_user.role.name
    if role == "student":
        if attachment.complaint.student_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    elif role == "team":
        active_assignment = (
            db.query(ApprovedAssignment)
            .filter(
                ApprovedAssignment.complaint_id == complaint_id,
                ApprovedAssignment.team_id == current_user.team_id,
                ApprovedAssignment.is_active.is_(True),
            )
            .first()
        )
        if active_assignment is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    elif role != "staff":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    file_path = (UPLOAD_DIR / attachment.file_name).resolve()
    if file_path.parent != UPLOAD_DIR or not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment file missing")

    return FileResponse(path=str(file_path), media_type=attachment.content_type)
