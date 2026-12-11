from datetime import timedelta
import uuid

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from app.api.deps import require_roles, require_team_access
from app.core.security import create_access_token, hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import Role, Team, User


# Temporary test-only routes to verify RBAC & team isolation dependencies
@app.get("/_test/staff-only")
def _staff_only(user: User = Depends(require_roles("staff"))):
    return {"ok": True, "user_id": user.id}


@app.get("/_test/team/{team_id}")
def _team_only(team_id: int, user: User = Depends(require_roles("team"))):
    require_team_access(team_id, user)
    return {"ok": True, "team_id": team_id}


client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def _seed_base_data():
    db = SessionLocal()
    try:
        seed_roles_and_teams(db)
    finally:
        db.close()


def _unique_email(prefix: str) -> str:
    return f"{prefix}.{uuid.uuid4().hex[:8]}@campus.edu"


def test_student_register_login_and_me():
    email = _unique_email("student")
    reg = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Aman Verma", "email": email, "password": "Password123!"},
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["role"] == "student"
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]

    login = client.post("/api/v1/auth/login", json={"email": email, "password": "Password123!"})
    assert login.status_code == 200
    token = login.json()["access_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == email
    assert me.json()["role"] == "student"


def test_invalid_credentials():
    email = _unique_email("badlogin")
    client.post(
        "/api/v1/auth/register",
        json={"full_name": "Sara Khan", "email": email, "password": "Password123!"},
    )
    bad = client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPassword"})
    assert bad.status_code == 401


def test_expired_and_invalid_tokens():
    expired = create_access_token(subject="999999", role="student", expires_delta=timedelta(minutes=-5))
    r1 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert r1.status_code == 401

    r2 = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not.a.valid.jwt"})
    assert r2.status_code == 401


def test_staff_and_team_auth_rbac_and_team_isolation():
    db = SessionLocal()
    try:
        staff_role = db.query(Role).filter(Role.name == "staff").one()
        team_role = db.query(Role).filter(Role.name == "team").one()
        net_team = db.query(Team).filter(Team.code == "network").one()
        lab_team = db.query(Team).filter(Team.code == "labs").one()
        net_team_id = net_team.id
        lab_team_id = lab_team.id

        staff_email = _unique_email("staff")
        team_email = _unique_email("team")
        inactive_email = _unique_email("inactive")

        db.add_all([
            User(
                full_name="Meghna Rao",
                email=staff_email,
                password_hash=hash_password("StaffPass123!"),
                role_id=staff_role.id,
                is_active=True,
            ),
            User(
                full_name="Net Tech",
                email=team_email,
                password_hash=hash_password("TeamPass123!"),
                role_id=team_role.id,
                team_id=net_team.id,
                is_active=True,
            ),
            User(
                full_name="Inactive User",
                email=inactive_email,
                password_hash=hash_password("Inactive123!"),
                role_id=staff_role.id,
                is_active=False,
            ),
        ])
        db.commit()
    finally:
        db.close()

    # Staff login & RBAC
    staff_login = client.post("/api/v1/auth/login", json={"email": staff_email, "password": "StaffPass123!"})
    assert staff_login.status_code == 200
    staff_token = staff_login.json()["access_token"]
    assert client.get("/_test/staff-only", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 200

    # Team login & isolation
    team_login = client.post("/api/v1/auth/login", json={"email": team_email, "password": "TeamPass123!"})
    assert team_login.status_code == 200
    team_token = team_login.json()["access_token"]
    assert client.get("/_test/staff-only", headers={"Authorization": f"Bearer {team_token}"}).status_code == 403
    assert client.get(f"/_test/team/{net_team_id}", headers={"Authorization": f"Bearer {team_token}"}).status_code == 200
    assert client.get(f"/_test/team/{lab_team_id}", headers={"Authorization": f"Bearer {team_token}"}).status_code == 403

    # Inactive user blocked
    inactive_login = client.post("/api/v1/auth/login", json={"email": inactive_email, "password": "Inactive123!"})
    assert inactive_login.status_code == 403
