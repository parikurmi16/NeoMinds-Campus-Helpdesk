from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class Role(Base):
    __tablename__ = "roles"
    __table_args__ = (
        CheckConstraint("name IN ('student', 'staff', 'team')", name="ck_roles_name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    users: Mapped[list["User"]] = relationship(back_populates="role")


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    members: Mapped[list["User"]] = relationship(back_populates="team")
    assignments: Mapped[list["ApprovedAssignment"]] = relationship(back_populates="team")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False)
    team_id: Mapped[Optional[int]] = mapped_column(ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    role: Mapped["Role"] = relationship(back_populates="users")
    team: Mapped[Optional["Team"]] = relationship(back_populates="members")
    complaints: Mapped[list["Complaint"]] = relationship(back_populates="student")
    approved_assignments: Mapped[list["ApprovedAssignment"]] = relationship(
        back_populates="approver",
        foreign_keys="ApprovedAssignment.approved_by",
    )
    updates: Mapped[list["ComplaintUpdate"]] = relationship(back_populates="author")


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (
        CheckConstraint(
            "status IN ('new', 'triaged', 'assigned', 'in_progress', 'waiting', 'resolved')",
            name="ck_complaints_status",
        ),
        Index("ix_complaints_student_id", "student_id"),
        Index("ix_complaints_status", "status"),
        Index("ix_complaints_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reference_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    subject: Mapped[str] = mapped_column(String(150), nullable=False)
    student_category: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, server_default=text("'new'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    student: Mapped["User"] = relationship(back_populates="complaints")
    ai_suggestions: Mapped[list["AISuggestion"]] = relationship(
        back_populates="complaint", cascade="all, delete-orphan"
    )
    assignments: Mapped[list["ApprovedAssignment"]] = relationship(
        back_populates="complaint", cascade="all, delete-orphan"
    )
    updates: Mapped[list["ComplaintUpdate"]] = relationship(
        back_populates="complaint", cascade="all, delete-orphan"
    )
    attachments: Mapped[list["ComplaintAttachment"]] = relationship(
        back_populates="complaint", cascade="all, delete-orphan"
    )


class AISuggestion(Base):
    __tablename__ = "ai_suggestions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('generated', 'unavailable', 'invalid', 'failed')",
            name="ck_ai_suggestions_status",
        ),
        CheckConstraint(
            "suggested_priority IS NULL OR suggested_priority IN ('high', 'medium', 'low')",
            name="ck_ai_suggestions_priority",
        ),
        Index("ix_ai_suggestions_complaint_created", "complaint_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    complaint_id: Mapped[int] = mapped_column(ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False)
    suggested_category: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    suggested_priority: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    suggested_team_id: Mapped[Optional[int]] = mapped_column(ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    suggested_next_action: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    suggested_handoff: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reasoning: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    failure_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    complaint: Mapped["Complaint"] = relationship(back_populates="ai_suggestions")
    suggested_team: Mapped[Optional["Team"]] = relationship()


class ApprovedAssignment(Base):
    __tablename__ = "approved_assignments"
    __table_args__ = (
        CheckConstraint(
            "final_priority IN ('high', 'medium', 'low')",
            name="ck_approved_assignments_priority",
        ),
        Index("ix_approved_assignments_team_active", "team_id", "is_active"),
        Index(
            "uq_active_assignment_per_complaint",
            "complaint_id",
            unique=True,
            postgresql_where=text("is_active = true"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    complaint_id: Mapped[int] = mapped_column(ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False)
    ai_suggestion_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("ai_suggestions.id", ondelete="SET NULL"), nullable=True
    )
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="RESTRICT"), nullable=False)
    approved_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    final_category: Mapped[str] = mapped_column(String(64), nullable=False)
    final_priority: Mapped[str] = mapped_column(String(16), nullable=False)
    final_handoff: Mapped[str] = mapped_column(Text, nullable=False)
    was_corrected: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    is_manual_override: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    approved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    superseded_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("approved_assignments.id", ondelete="SET NULL"), nullable=True
    )

    complaint: Mapped["Complaint"] = relationship(back_populates="assignments")
    ai_suggestion: Mapped[Optional["AISuggestion"]] = relationship()
    team: Mapped["Team"] = relationship(back_populates="assignments")
    approver: Mapped["User"] = relationship(back_populates="approved_assignments", foreign_keys=[approved_by])
    superseded_by: Mapped[Optional["ApprovedAssignment"]] = relationship(remote_side=[id])


class ComplaintUpdate(Base):
    __tablename__ = "complaint_updates"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('status_change', 'staff_reply', 'team_note', 'assignment', 'reassignment')",
            name="ck_complaint_updates_event_type",
        ),
        CheckConstraint(
            "visibility IN ('public', 'internal')",
            name="ck_complaint_updates_visibility",
        ),
        Index("ix_complaint_updates_complaint_created", "complaint_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    complaint_id: Mapped[int] = mapped_column(ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    visibility: Mapped[str] = mapped_column(String(16), nullable=False, server_default=text("'public'"))
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    complaint: Mapped["Complaint"] = relationship(back_populates="updates")
    author: Mapped["User"] = relationship(back_populates="updates")


class ComplaintAttachment(Base):
    __tablename__ = "complaint_attachments"

    id: Mapped[int] = mapped_column(primary_key=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    original_file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    complaint: Mapped["Complaint"] = relationship(back_populates="attachments")


class TeamNotification(Base):
    __tablename__ = "team_notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(
        ForeignKey("teams.id", ondelete="CASCADE"), nullable=False, index=True
    )
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), nullable=False
    )
    assignment_id: Mapped[int] = mapped_column(
        ForeignKey("approved_assignments.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    complaint_subject: Mapped[str] = mapped_column(String(150), nullable=False)
    priority: Mapped[str] = mapped_column(String(16), nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
