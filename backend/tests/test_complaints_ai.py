import json
from types import SimpleNamespace
import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import AISuggestion, ApprovedAssignment, Role, User

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def _seed_base_data():
    db = SessionLocal()
    try:
        seed_roles_and_teams(db)
    finally:
        db.close()


def _register_student(prefix: str) -> tuple[str, int]:
    email = f"{prefix}.{uuid.uuid4().hex[:8]}@campus.edu"
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": f"Student {prefix}", "email": email, "password": "Password123!"},
    )
    assert res.status_code == 201
    data = res.json()
    return data["access_token"], data["user"]["id"]


def _create_staff_token() -> str:
    db = SessionLocal()
    try:
        staff_role = db.query(Role).filter(Role.name == "staff").one()
        email = f"staff.{uuid.uuid4().hex[:8]}@campus.edu"
        db.add(
            User(
                full_name="Staff Reviewer",
                email=email,
                password_hash=hash_password("StaffPass123!"),
                role_id=staff_role.id,
                is_active=True,
            )
        )
        db.commit()
    finally:
        db.close()

    res = client.post("/api/v1/auth/login", json={"email": email, "password": "StaffPass123!"})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_complaint_submission_listing_and_ownership():
    s1_token, _ = _register_student("s1")
    s2_token, _ = _register_student("s2")
    staff_token = _create_staff_token()

    # Staff cannot submit student complaints
    staff_create = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={"subject": "Test", "description": "Staff should not submit"},
    )
    assert staff_create.status_code == 403

    # Student 1 submits a complaint
    c1 = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {s1_token}"},
        json={
            "subject": "Hostel water leak",
            "location": "Hostel A, 3rd floor",
            "description": "Pipe leaking near washroom since morning.",
        },
    )
    assert c1.status_code == 201
    complaint_id = c1.json()["id"]
    assert c1.json()["reference_code"].startswith("REQ-")
    assert c1.json()["status"] == "new"

    # Student 1 can view own complaint
    assert (
        client.get(f"/api/v1/complaints/{complaint_id}", headers={"Authorization": f"Bearer {s1_token}"}).status_code
        == 200
    )

    # Student 2 cannot view Student 1's complaint
    assert (
        client.get(f"/api/v1/complaints/{complaint_id}", headers={"Authorization": f"Bearer {s2_token}"}).status_code
        == 403
    )

    # Pagination & search
    listed = client.get(
        "/api/v1/complaints?page=1&page_size=5&search=water",
        headers={"Authorization": f"Bearer {s1_token}"},
    )
    assert listed.status_code == 200
    assert listed.json()["total"] >= 1


def test_gemini_ai_triage_success_and_fallbacks(monkeypatch):
    s_token, _ = _register_student("ai")
    staff_token = _create_staff_token()

    created = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {s_token}"},
        json={
            "subject": "Hostel mess power outage",
            "location": "Hostel C",
            "description": "No power in Hostel C mess since 7 AM, students cannot get breakfast.",
        },
    )
    assert created.status_code == 201
    cid = created.json()["id"]

    # 1. Missing API key -> unavailable + manual_routing_required
    monkeypatch.setattr(settings, "gemini_api_key", "")
    r_unavail = client.post(
        f"/api/v1/complaints/{cid}/ai-triage",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert r_unavail.status_code == 200
    assert r_unavail.json()["status"] == "unavailable"
    assert r_unavail.json()["manual_routing_required"] is True

    # 2. Invalid team_code from Gemini -> invalid + manual_routing_required
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")

    class _FakeInvalidTeamClient:
        def __init__(self, api_key: str):
            self.models = self

        def generate_content(self, **kwargs):
            return SimpleNamespace(
                text=json.dumps({
                    "category": "residence",
                    "priority": "high",
                    "team_code": "nonexistent_team",
                    "next_action": "Call maintenance",
                    "handoff": "Check Hostel C mess power panel immediately.",
                    "reason": "Affects student meals.",
                })
            )

    monkeypatch.setattr("app.services.gemini_triage.genai.Client", _FakeInvalidTeamClient)
    r_invalid = client.post(
        f"/api/v1/complaints/{cid}/ai-triage",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert r_invalid.status_code == 200
    assert r_invalid.json()["status"] == "invalid"
    assert r_invalid.json()["manual_routing_required"] is True

    # 3. Valid Gemini response (residence -> facilities) -> generated
    class _FakeValidClient:
        def __init__(self, api_key: str):
            self.models = self

        def generate_content(self, **kwargs):
            return SimpleNamespace(
                text=json.dumps({
                    "category": "residence",
                    "priority": "high",
                    "team_code": "facilities",
                    "next_action": "Dispatch electrician to Hostel C mess.",
                    "handoff": "Inspect main breaker in Hostel C mess kitchen immediately.",
                    "reason": "Power outage blocks breakfast service.",
                })
            )

    monkeypatch.setattr("app.services.gemini_triage.genai.Client", _FakeValidClient)
    r_ok = client.post(
        f"/api/v1/complaints/{cid}/ai-triage",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert body["status"] == "generated"
    assert body["suggested_category"] == "residence"
    assert body["suggested_team_code"] == "facilities"
    assert body["manual_routing_required"] is False

    # Verify all 3 attempts stored and 0 approved_assignments created
    db = SessionLocal()
    try:
        attempts = db.query(AISuggestion).filter(AISuggestion.complaint_id == cid).all()
        assert len(attempts) == 3
        approved = db.query(ApprovedAssignment).filter(ApprovedAssignment.complaint_id == cid).all()
        assert len(approved) == 0
    finally:
        db.close()
