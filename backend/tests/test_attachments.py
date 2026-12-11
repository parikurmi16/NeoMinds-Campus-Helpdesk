import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.db.seed import seed_roles_and_teams
from app.db.session import SessionLocal
from app.main import app
from app.models import Role, Team, User

client = TestClient(app)

VALID_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
VALID_JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 32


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


def _submit_complaint(token: str) -> int:
    res = client.post(
        "/api/v1/complaints",
        headers={"Authorization": f"Bearer {token}"},
        json={"subject": "Attachment test", "location": "Block A", "description": "Testing image attachments."},
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_attachment_upload_download_and_authorization():
    s1 = _register_student("att1")
    s2 = _register_student("att2")
    staff = _create_user_token("staff")
    net_team = _create_user_token("team", "network")
    lab_team = _create_user_token("team", "labs")

    c1 = _submit_complaint(s1)
    c2 = _submit_complaint(s2)

    # Valid upload by owner
    up = client.post(
        f"/api/v1/complaints/{c1}/attachments",
        headers={"Authorization": f"Bearer {s1}"},
        files=[("files", ("photo.png", VALID_PNG, "image/png"))],
    )
    assert up.status_code == 201
    att_id = up.json()[0]["id"]
    assert "file_path" not in up.json()[0]

    # Unauthorized upload by other student & staff
    assert (
        client.post(
            f"/api/v1/complaints/{c1}/attachments",
            headers={"Authorization": f"Bearer {s2}"},
            files=[("files", ("photo.png", VALID_PNG, "image/png"))],
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/complaints/{c1}/attachments",
            headers={"Authorization": f"Bearer {staff}"},
            files=[("files", ("photo.png", VALID_PNG, "image/png"))],
        ).status_code
        == 403
    )

    # Download by owner & staff -> 200; other student -> 403; wrong complaint -> 404
    assert client.get(f"/api/v1/complaints/{c1}/attachments/{att_id}", headers={"Authorization": f"Bearer {s1}"}).status_code == 200
    assert client.get(f"/api/v1/complaints/{c1}/attachments/{att_id}", headers={"Authorization": f"Bearer {staff}"}).status_code == 200
    assert client.get(f"/api/v1/complaints/{c1}/attachments/{att_id}", headers={"Authorization": f"Bearer {s2}"}).status_code == 403
    assert client.get(f"/api/v1/complaints/{c2}/attachments/{att_id}", headers={"Authorization": f"Bearer {s2}"}).status_code == 404

    # Assign c1 to network -> network can download, labs cannot
    client.post(
        f"/api/v1/complaints/{c1}/approve-assignment",
        headers={"Authorization": f"Bearer {staff}"},
        json={"team_code": "network", "final_category": "network", "final_priority": "medium", "final_handoff": "Check photo."},
    )
    assert client.get(f"/api/v1/complaints/{c1}/attachments/{att_id}", headers={"Authorization": f"Bearer {net_team}"}).status_code == 200
    assert client.get(f"/api/v1/complaints/{c1}/attachments/{att_id}", headers={"Authorization": f"Bearer {lab_team}"}).status_code == 403

    # Team assignments API includes attachment metadata without file_path
    team_res = client.get("/api/v1/team/assignments", headers={"Authorization": f"Bearer {net_team}"})
    assert team_res.status_code == 200
    matched = [item for item in team_res.json() if item["complaint_id"] == c1]
    assert len(matched) == 1
    assert len(matched[0]["attachments"]) == 1
    assert matched[0]["attachments"][0]["id"] == att_id
    assert "file_path" not in matched[0]["attachments"][0]


def test_attachment_validation_limits():
    s = _register_student("lim")
    cid = _submit_complaint(s)

    # Unsupported file type (text pretending to be .jpg)
    bad_type = client.post(
        f"/api/v1/complaints/{cid}/attachments",
        headers={"Authorization": f"Bearer {s}"},
        files=[("files", ("fake.jpg", b"not an image", "image/jpeg"))],
    )
    assert bad_type.status_code == 400

    # > 5 MB
    too_big = client.post(
        f"/api/v1/complaints/{cid}/attachments",
        headers={"Authorization": f"Bearer {s}"},
        files=[("files", ("big.jpg", VALID_JPG + b"\x00" * (5 * 1024 * 1024 + 10), "image/jpeg"))],
    )
    assert too_big.status_code == 413

    # Max 5 images per complaint
    ok_five = client.post(
        f"/api/v1/complaints/{cid}/attachments",
        headers={"Authorization": f"Bearer {s}"},
        files=[("files", (f"p{i}.jpg", VALID_JPG, "image/jpeg")) for i in range(5)],
    )
    assert ok_five.status_code == 201

    sixth = client.post(
        f"/api/v1/complaints/{cid}/attachments",
        headers={"Authorization": f"Bearer {s}"},
        files=[("files", ("p6.jpg", VALID_JPG, "image/jpeg"))],
    )
    assert sixth.status_code == 400
