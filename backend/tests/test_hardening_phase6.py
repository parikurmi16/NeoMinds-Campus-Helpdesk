import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import AISuggestion, ApprovedAssignment, Role, Team, User

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def _seed_base_data():
    db = SessionLocal()
    try:
        seed_roles_and_teams(db)
    finally:
        db.close()


def _register_student(prefix: str) -> str:
    email = f"{prefix}.{uuid.uuid4().hex[:8]}@campus.edu"
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": f"Student {prefix}", "email": email, "password": "Password123!"},
    )
    assert res.status_code == 201
    return res.json()["access_token"]


def _create_user_token(role_name: str, team_code: str = None) -> str:
    db = SessionLocal()
    try:
        role = db.query(Role).filter(Role.name == role_name).one()
        team_id = db.query(Team).filter(Team.code == team_code).one().id if team_code else None
        email = f"{role_name}.{uuid.uuid4().hex[:8]}@campus.edu"
        db.add(
            User(
                full_name=f"User {role_name}",
                email=email,
                password_hash=hash_password("Pass1234!"),
                role_id=role.id,
                team_id=team_id,
                is_active=True,
            )
        )
        db.commit()
    finally:
        db.close()

    res = client.post("/api/v1/auth/login", json={"email": email, "password": "Pass1234!"})
    assert res.status_code == 200
    return res.json()["access_token"]


def _submit_complaint(student_token: str, subject: str = "Campus issue") -> int:
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {student_token}"},
        json={"subject": subject, "location": "Block A", "description": "Detailed description of the campus issue."},
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_staff_approval_with_matching_and_mismatched_ai_suggestion():
    s_token = _register_student("apv")
    staff_token = _create_user_token("staff")
    team_token = _create_user_token("team", "network")

    c1 = _submit_complaint(s_token, "Wi-Fi issue 1")
    c2 = _submit_complaint(s_token, "Wi-Fi issue 2")

    # Create an AI suggestion for c1
    db = SessionLocal()
    try:
        net_team = db.query(Team).filter(Team.code == "network").one()
        sugg = AISuggestion(
            complaint_id=c1,
            suggested_category="network",
            suggested_priority="high",
            suggested_team_id=net_team.id,
            suggested_next_action="Check router",
            suggested_handoff="Inspect router on 2nd floor",
            reasoning="Wi-Fi outage",
            model_name="gemini-2.5-flash",
            status="generated",
        )
        db.add(sugg)
        db.commit()
        db.refresh(sugg)
        sugg_id = sugg.id
        # No assignment before explicit approval
        assert db.query(ApprovedAssignment).filter(ApprovedAssignment.complaint_id == c1).count() == 0
    finally:
        db.close()

    # Students and team users cannot approve
    for bad_token in (s_token, team_token):
        assert (
            client.post(
                f"/api/v1/complaints/{c1}/approve-assignment",
                headers={"Authorization": f"Bearer {bad_token}"},
                json={
                    "ai_suggestion_id": sugg_id,
                    "team_code": "network",
                    "final_category": "network",
                    "final_priority": "high",
                    "final_handoff": "Check router",
                },
            ).status_code
            == 403
        )

    # Staff cannot approve c1's suggestion for c2
    mismatch = client.post(
        f"/api/v1/complaints/{c2}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "ai_suggestion_id": sugg_id,
            "team_code": "network",
            "final_category": "network",
            "final_priority": "high",
            "final_handoff": "Check router",
        },
    )
    assert mismatch.status_code == 400

    # Staff can approve c1's own suggestion
    ok = client.post(
        f"/api/v1/complaints/{c1}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "ai_suggestion_id": sugg_id,
            "team_code": "network",
            "final_category": "network",
            "final_priority": "high",
            "final_handoff": "Inspect router on 2nd floor",
            "was_corrected": False,
        },
    )
    assert ok.status_code == 201
    assert ok.json()["ai_suggestion_id"] == sugg_id


def test_manual_routing_and_invalid_team_rejected():
    s_token = _register_student("man")
    staff_token = _create_user_token("staff")
    cid = _submit_complaint(s_token, "Manual routing test")

    bad_team = client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "unknown_team",
            "final_category": "other",
            "final_priority": "low",
            "final_handoff": "Check manually.",
        },
    )
    assert bad_team.status_code == 422

    ok = client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "accounts",
            "final_category": "accounts",
            "final_priority": "medium",
            "final_handoff": "Verify fee receipt.",
            "is_manual_override": True,
        },
    )
    assert ok.status_code == 201
    assert ok.json()["ai_suggestion_id"] is None
    assert ok.json()["is_manual_override"] is True


def test_reassignment_history_and_role_restrictions():
    s_token = _register_student("reas")
    staff_token = _create_user_token("staff")
    team_token = _create_user_token("team", "accounts")
    cid = _submit_complaint(s_token, "Reassignment test")

    client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "accounts",
            "final_category": "accounts",
            "final_priority": "low",
            "final_handoff": "Check fee portal.",
        },
    )

    # Unauthorized roles cannot reassign
    for bad_token in (s_token, team_token):
        assert (
            client.post(
                f"/api/v1/complaints/{cid}/reassign",
                headers={"Authorization": f"Bearer {bad_token}"},
                json={"team_code": "student", "final_handoff": "Handle at student desk."},
            ).status_code
            == 403
        )

    res = client.post(
        f"/api/v1/complaints/{cid}/reassign",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={"team_code": "student", "final_handoff": "Handle at student desk."},
    )
    assert res.status_code == 200

    db = SessionLocal()
    try:
        all_rows = db.query(ApprovedAssignment).filter(ApprovedAssignment.complaint_id == cid).all()
        active_rows = [r for r in all_rows if r.is_active]
        assert len(all_rows) == 2
        assert len(active_rows) == 1
        assert active_rows[0].id == res.json()["id"]
    finally:
        db.close()


def test_receiving_team_isolation_and_status_transitions():
    s_token = _register_student("team")
    staff_token = _create_user_token("staff")
    exams_token = _create_user_token("team", "exams")
    labs_token = _create_user_token("team", "labs")
    cid = _submit_complaint(s_token, "Hall ticket missing")

    client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "exams",
            "final_category": "exams",
            "final_priority": "high",
            "final_handoff": "Issue duplicate hall ticket.",
        },
    )

    # Other team cannot update
    assert (
        client.post(
            f"/api/v1/team/assignments/{cid}/updates",
            headers={"Authorization": f"Bearer {labs_token}"},
            json={"message": "Not our team", "visibility": "internal"},
        ).status_code
        == 403
    )

    # Assigned team resolves it
    assert (
        client.post(
            f"/api/v1/team/assignments/{cid}/updates",
            headers={"Authorization": f"Bearer {exams_token}"},
            json={"message": "Internal check", "visibility": "internal", "new_status": "in_progress"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/team/assignments/{cid}/updates",
            headers={"Authorization": f"Bearer {exams_token}"},
            json={"message": "Hall ticket issued.", "visibility": "public", "new_status": "resolved"},
        ).status_code
        == 200
    )

    # Resolved complaint cannot transition back to in_progress
    assert (
        client.post(
            f"/api/v1/team/assignments/{cid}/updates",
            headers={"Authorization": f"Bearer {exams_token}"},
            json={"message": "Reopen", "visibility": "internal", "new_status": "in_progress"},
        ).status_code
        == 400
    )

    # Student sees only public updates
    detail = client.get(f"/api/v1/complaints/{cid}", headers={"Authorization": f"Bearer {s_token}"})
    assert detail.status_code == 200
    msgs = [u["message"] for u in detail.json()["updates"]]
    assert "Hall ticket issued." in msgs
    assert "Internal check" not in msgs
