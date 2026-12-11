import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import Role, Team, TeamNotification, User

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


def test_assignment_notifications_email_isolation_and_reassignment(monkeypatch):
    s_token = _register_student("notif")
    staff_token = _create_user_token("staff")
    net_token = _create_user_token("team", "network")
    lab_token = _create_user_token("team", "labs")

    sent_emails = []

    def _fake_send(recipients, complaint, assignment, team):
        sent_emails.append((recipients, complaint.id, team.code))

    monkeypatch.setattr("app.services.notifications._send_team_email", _fake_send)

    c = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {s_token}"},
        json={"subject": "Router down", "location": "Block A", "description": "No Wi-Fi in Block A."},
    )
    assert c.status_code == 201
    cid = c.json()["id"]

    # Approve assignment to network
    apv = client.post(
        f"/api/v1/complaints/{cid}/approve-assignment",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={
            "team_code": "network",
            "final_category": "network",
            "final_priority": "high",
            "final_handoff": "Check Block A router.",
        },
    )
    assert apv.status_code == 201
    assert len(sent_emails) == 1
    assert sent_emails[0][2] == "network"

    # Network sees notification, student & labs cannot
    assert client.get("/api/v1/team/notifications", headers={"Authorization": f"Bearer {s_token}"}).status_code == 403
    net_notifs = client.get("/api/v1/team/notifications", headers={"Authorization": f"Bearer {net_token}"}).json()
    matched = [n for n in net_notifs if n["complaint_id"] == cid]
    assert len(matched) == 1
    notif_id = matched[0]["id"]
    assert matched[0]["is_read"] is False

    # Other team cannot mark it read
    assert (
        client.post(
            f"/api/v1/team/notifications/{notif_id}/read",
            headers={"Authorization": f"Bearer {lab_token}"},
        ).status_code
        == 403
    )

    # Network marks it read
    read_res = client.post(
        f"/api/v1/team/notifications/{notif_id}/read",
        headers={"Authorization": f"Bearer {net_token}"},
    )
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True

    # Reassign to labs -> labs gets notified
    reas = client.post(
        f"/api/v1/complaints/{cid}/reassign",
        headers={"Authorization": f"Bearer {staff_token}"},
        json={"team_code": "labs", "final_handoff": "Check lab switch.", "reason": "Lab switch issue."},
    )
    assert reas.status_code == 200
    assert len(sent_emails) == 2
    assert sent_emails[1][2] == "labs"

    lab_notifs = client.get("/api/v1/team/notifications", headers={"Authorization": f"Bearer {lab_token}"}).json()
    assert any(n["complaint_id"] == cid for n in lab_notifs)
