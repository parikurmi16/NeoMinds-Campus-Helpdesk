from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.complaints import ComplaintAttachmentOut


class ApproveAssignmentRequest(BaseModel):
    ai_suggestion_id: Optional[int] = None
    team_code: str = Field(min_length=2, max_length=32)
    final_category: str = Field(min_length=2, max_length=64)
    final_priority: Literal["high", "medium", "low"]
    final_handoff: str = Field(min_length=5, max_length=2000)
    was_corrected: bool = False
    is_manual_override: bool = False


class ReassignRequest(BaseModel):
    team_code: str = Field(min_length=2, max_length=32)
    final_category: Optional[str] = Field(default=None, min_length=2, max_length=64)
    final_priority: Optional[Literal["high", "medium", "low"]] = None
    final_handoff: str = Field(min_length=5, max_length=2000)
    reason: Optional[str] = Field(default=None, max_length=500)


class WorkUpdateRequest(BaseModel):
    message: str = Field(min_length=2, max_length=2000)
    visibility: Literal["public", "internal"] = "public"
    new_status: Optional[Literal["in_progress", "waiting", "resolved"]] = None


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    ai_suggestion_id: Optional[int] = None
    team_id: int
    team_code: str
    team_name: str
    approved_by: int
    final_category: str
    final_priority: str
    final_handoff: str
    was_corrected: bool
    is_manual_override: bool
    is_active: bool
    approved_at: datetime
    ended_at: Optional[datetime] = None
    superseded_by_id: Optional[int] = None


class TeamAssignmentDetailOut(BaseModel):
    assignment: AssignmentOut
    complaint_id: int
    reference_code: str
    subject: str
    location: Optional[str] = None
    description: str
    status: str
    attachments: list[ComplaintAttachmentOut] = Field(default_factory=list)


class TeamNotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    team_id: int
    complaint_id: int
    complaint_subject: str
    priority: str
    location: Optional[str] = None
    message: str
    is_read: bool
    created_at: datetime
