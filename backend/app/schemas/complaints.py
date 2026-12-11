from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class ComplaintCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=150)
    student_category: Optional[str] = Field(default=None, max_length=64)
    location: Optional[str] = Field(default=None, max_length=150)
    description: str = Field(min_length=10, max_length=4000)


class ComplaintUpdateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    visibility: str
    message: str
    created_at: datetime


class StaffUpdateCreate(BaseModel):
    message: str = Field(min_length=2, max_length=2000)
    visibility: Literal["public", "internal"] = "public"


class ComplaintAttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    original_file_name: str
    content_type: str
    file_size: int
    created_at: datetime


class AISuggestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    status: str
    model_name: str
    suggested_category: Optional[str] = None
    suggested_priority: Optional[str] = None
    suggested_team_id: Optional[int] = None
    suggested_team_code: Optional[str] = None
    suggested_next_action: Optional[str] = None
    suggested_handoff: Optional[str] = None
    reasoning: Optional[str] = None
    failure_reason: Optional[str] = None
    manual_routing_required: bool = False
    created_at: datetime


class ComplaintOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reference_code: str
    student_id: int
    subject: str
    student_category: Optional[str] = None
    location: Optional[str] = None
    description: str
    status: str
    created_at: datetime
    updated_at: datetime


class ComplaintDetailOut(ComplaintOut):
    updates: list[ComplaintUpdateOut] = Field(default_factory=list)
    ai_suggestions: list[AISuggestionOut] = Field(default_factory=list)
    attachments: list[ComplaintAttachmentOut] = Field(default_factory=list)


class PaginatedComplaintsOut(BaseModel):
    items: list[ComplaintOut]
    total: int
    page: int
    page_size: int


class GeminiTriageOutput(BaseModel):
    """Structured JSON schema expected from Gemini."""

    category: Literal["network", "residence", "accounts", "student", "lab", "exams", "other"]
    priority: Literal["high", "medium", "low"]
    team_code: str = Field(min_length=2, max_length=32)
    next_action: str = Field(min_length=5, max_length=500)
    handoff: str = Field(min_length=5, max_length=1000)
    reason: str = Field(min_length=5, max_length=500)


class DailyVolumeOut(BaseModel):
    day: str
    total_received: int
    ai_triaged: int


class CategoryCountOut(BaseModel):
    category: str
    count: int


class PriorityMixOut(BaseModel):
    high: int
    medium: int
    low: int


class StaffOverviewStatsOut(BaseModel):
    total_requests: int
    weekly_volume: list[DailyVolumeOut]
    category_counts: list[CategoryCountOut]
    priority_mix: PriorityMixOut
