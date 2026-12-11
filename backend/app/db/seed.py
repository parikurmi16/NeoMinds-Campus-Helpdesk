import getpass
import os
from typing import Optional

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Role, Team, User

DEFAULT_ROLES = [
    ("student", "Campus student who submits and tracks requests"),
    ("staff", "Helpdesk staff who review, correct, and approve triage"),
    ("team", "Receiving campus team member who handles assigned work"),
]

DEFAULT_TEAMS = [
    ("network", "Network Services", "Wi-Fi, Ethernet, and campus internet issues"),
    ("facilities", "Facilities & Hostel", "Hostel, mess, laundry, and building maintenance"),
    ("accounts", "Accounts Office", "Fees, scholarships, and instalments"),
    ("student", "Student Services", "ID cards, bus passes, and bonafide certificates"),
    ("labs", "Lab Support", "Lab workstations, software, and equipment"),
    ("exams", "Exam Cell", "Hall tickets, timetables, and roll numbers"),
]


def seed_roles_and_teams(db: Session) -> None:
    """Idempotently seed core roles and campus receiving teams."""
    for name, description in DEFAULT_ROLES:
        if db.query(Role).filter(Role.name == name).first() is None:
            db.add(Role(name=name, description=description))

    for code, name, description in DEFAULT_TEAMS:
        if db.query(Team).filter(Team.code == code).first() is None:
            db.add(Team(code=code, name=name, description=description))

    db.commit()


def _resolve_password(env_var: str, label: str) -> str:
    value = os.getenv(env_var, "").strip()
    if value:
        return value
    return getpass.getpass(f"Enter password for {label}: ")


def _create_user_if_missing(
    db: Session,
    *,
    full_name: str,
    email: str,
    password: str,
    role_id: int,
    team_id: Optional[int] = None,
) -> bool:
    normalized = email.strip().lower()
    if db.query(User).filter(User.email == normalized).first() is not None:
        return False

    db.add(
        User(
            full_name=full_name,
            email=normalized,
            password_hash=hash_password(password),
            role_id=role_id,
            team_id=team_id,
            is_active=True,
        )
    )
    return True


def seed_demo_accounts(db: Session) -> dict[str, int]:
    """Idempotently provision one staff account and two receiving-team accounts."""
    staff_role = db.query(Role).filter(Role.name == "staff").one()
    team_role = db.query(Role).filter(Role.name == "team").one()
    network_team = db.query(Team).filter(Team.code == "network").one()
    facilities_team = db.query(Team).filter(Team.code == "facilities").one()

    staff_email = os.getenv("DEMO_STAFF_EMAIL", "staff@campus.edu")
    net_email = os.getenv("DEMO_TEAM_NETWORK_EMAIL", "network.team@campus.edu")
    fac_email = os.getenv("DEMO_TEAM_FACILITIES_EMAIL", "facilities.team@campus.edu")

    created = 0
    skipped = 0

    accounts_to_seed = [
        ("Helpdesk Staff", staff_email, "DEMO_STAFF_PASSWORD", staff_role.id, None),
        ("Network Services Team", net_email, "DEMO_TEAM_PASSWORD", team_role.id, network_team.id),
        ("Facilities & Hostel Team", fac_email, "DEMO_TEAM_PASSWORD", team_role.id, facilities_team.id),
    ]

    for full_name, email, pw_env, role_id, team_id in accounts_to_seed:
        if db.query(User).filter(User.email == email.strip().lower()).first() is not None:
            skipped += 1
            continue
        password = _resolve_password(pw_env, f"{full_name} ({email})")
        if _create_user_if_missing(
            db,
            full_name=full_name,
            email=email,
            password=password,
            role_id=role_id,
            team_id=team_id,
        ):
            created += 1

    db.commit()
    return {"created": created, "skipped": skipped}


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed_roles_and_teams(db)
        result = seed_demo_accounts(db)
        print(f"Seed complete: {result['created']} created, {result['skipped']} skipped.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
