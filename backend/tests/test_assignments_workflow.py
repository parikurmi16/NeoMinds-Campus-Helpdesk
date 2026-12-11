import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import ApprovedAssignment, Role, Team, User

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
        team_id = None
        if team_code:
            team_id = db.query(Team).filter(Team.code == team_code).one().id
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


def test_manual_assignment_reassignment_team_workflow_and_visibility():
    student_token = _register_student("flow")
    staff_token = _create_user_token("staff")
    net_token = _create_user_token("team", "network")
    lab_token = _create_user_token("team", "labs")

    # 1. Student submits complaint
    c = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {student_token}"},
        json={
            "subject": "Lab 2 PCs have no internet",
            "location": "Lab 2",
            "description": "All 20 workstations in Lab 2 lost internet before practical exam.",
        },
    )
    assert c.status_code == 201
    cid = c.json()["id"]

    # 2. Manual assignment without AI (student cannot approve -> 403)
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/approve-assignment",
            headers={"Authorization": f"Bearer {student_token}"},
            json={
                "team_code": "labs",
                "final_category": "lab",
                "final_priority": "high",
                "final_handoff": "Check switch in Lab 2.",
            },
        ).status_code
        == 403
    )

    approve = client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "labs",
            "final_category": "lab",
            "final_priority": "high",
            "final_handoff": "Check Lab 2 switch and Ethernet uplinks.",
            "was_corrected": False,
            "is_manual_override": True,
        },
    )
    assert approve.status_code == 201
    first_id = approve.json()["id"]
    assert approve.json()["is_manual_override"] is True
    assert approve.json()["is_active"] is True

    # 3. Reassign from labs -> network
    reassign = client.post(
        f"/api/v1/complaints/{cid}/reassign",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "network",
            "final_handoff": "Core router port for Lab 2 is down; restore uplink.",
            "reason": "Upstream network issue, not lab PC hardware.",
        },
    )
    assert reassign.status_code == 200
    second_id = reassign.json()["id"]
    assert second_id != first_id
    assert reassign.json()["team_code"] == "network"

    # Verify history & exactly 1 active assignment
    db = SessionLocal()
    try:
        rows = (
            db.query(ApprovedAssignment)
            .filter(ApprovedAssignment.complaint_id == cid)
            .order_by(ApprovedAssignment.id.asc())
            .all()
        )
        assert len(rows) == 2
        assert rows[0].is_active is False
        assert rows[0].ended_at is not None
        assert rows[0].superseded_by_id == second_id
        assert rows[1].is_active is True
    finally:
        db.close()

    # 4. Receiving team isolation: labs cannot access, network can
    lab_list = client.get("/api/v1/team/assignments", headers={"Authorization": f"Bearer {lab_token}"})
    assert all(item["complaint_id"] != cid for item in lab_list.json())

    assert (
        client.post(
            f"/api/v1/team/assignments/{cid}/updates",
            headers={"Authorization": f"Bearer {lab_token}"},
            json={"message": "Unauthorized", "visibility": "internal"},
        ).status_code
        == 403
    )

    net_list = client.get("/api/v1/team/assignments", headers={"Authorization": f"Bearer {net_token}"})
    assert any(item["complaint_id"] == cid for item in net_list.json())

    # 5. Team posts internal note + public resolution
    u1 = client.post(
        f"/api/v1/team/assignments/{cid}/updates",
        headers={"Authorization": f"Bearer {net_token}"},
        json={"message": "Internal: replaced SFP module", "visibility": "internal", "new_status": "in_progress"},
    )
    assert u1.status_code == 200

    u2 = client.post(
        f"/api/v1/team/assignments/{cid}/updates",
        headers={"Authorization": f"Bearer {net_token}"},
        json={"message": "Internet restored in Lab 2.", "visibility": "public", "new_status": "resolved"},
    )
    assert u2.status_code == 200

    # Invalid transition from resolved -> in_progress
    u_bad = client.post(
        f"/api/v1/team/assignments/{cid}/updates",
        headers={"Authorization": f"Bearer {net_token}"},
        json={"message": "Reopen", "visibility": "internal", "new_status": "in_progress"},
    )
    assert u_bad.status_code == 400

    # 6. Student sees only public updates, never internal notes
    detail = client.get(f"/api/v1/complaints/{cid}", headers={"Authorization": f"Bearer {student_token}"})
    assert detail.status_code == 200
    assert detail.json()["status"] == "resolved"
    messages = [u["message"] for u in detail.json()["updates"]]
    assert "Internet restored in Lab 2." in messages
    assert any("reviewed and assigned to the Lab Support team" in m for m in messages)
    assert all("Internal:" not in m for m in messages)

    # 7. Staff manual public & internal updates
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/updates",
            headers={"Authorization": f"Bearer {staff_token}"},
            json={"message": "Staff public follow-up.", "visibility": "public"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/complaints/{cid}/updates",
            headers={"Authorization": f"Bearer {staff_token}"},
            json={"message": "Internal: staff audit note.", "visibility": "internal"},
        ).status_code
        == 201
    )
    detail2 = client.get(f"/api/v1/complaints/{cid}", headers={"Authorization": f"Bearer {student_token}"})
    msgs2 = [u["message"] for u in detail2.json()["updates"]]
    assert "Staff public follow-up." in msgs2
    assert all("Internal:" not in m for m in msgs2)
