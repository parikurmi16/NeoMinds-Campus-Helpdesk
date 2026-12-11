# Campus Helpdesk — Hackathon Demo Guide

## 1. Prerequisites
- **PostgreSQL 16** running on `127.0.0.1:5432` (via Postgres.app) with database `campus_helpdesk`
- **Python 3.9+** with `.venv` at project root
- **Node.js & npm** for the React + Vite frontend

Verify PostgreSQL is accepting connections:
```sh
/Applications/Postgres.app/Contents/Versions/16/bin/pg_isready -h 127.0.0.1 -p 5432
```

---

## 2. Environment Configuration
1. **Backend (`backend/.env`):**
   - `DATABASE_URL=postgresql://apple@127.0.0.1:5432/campus_helpdesk`
   - `JWT_SECRET_KEY=<your-random-secret>`
   - `GEMINI_API_KEY=<your-gemini-api-key>` *(optional: if omitted, AI triage falls back to Manual Routing)*
2. **Frontend (`frontend/.env`):**
   - `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`

---

## 3. Database Migration & Demo Account Seeding
```sh
source .venv/bin/activate
cd backend
alembic upgrade head
python -m app.db.seed
```
`python -m app.db.seed` idempotently seeds roles, teams, one staff account (`staff@campus.edu`), and two receiving-team accounts (`network.team@campus.edu`, `facilities.team@campus.edu`). Passwords can be supplied via `DEMO_STAFF_PASSWORD` / `DEMO_TEAM_PASSWORD` or entered interactively when prompted.

---

## 4. Start the Application
**Terminal 1 — FastAPI Backend:**
```sh
source .venv/bin/activate
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — React + Vite Frontend:**
```sh
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/` in your browser.

---

## 5. `PS.md` Demo Walkthrough
1. **Student:** Register at `/register` → submit a complaint at `/student/submit` → note the `REQ-XXXXXXXX` reference code → view it in `/student/requests`.
2. **Staff:** Sign in at `/login` as `staff@campus.edu` → open `/staff/queue` → click **Review Triage** → click **Generate AI Suggestion** (or toggle **Route Manually** if Gemini is unavailable) → edit any field → click **Approve Assignment** → **Confirm & Dispatch**.
3. **Receiving Team:** Sign in at `/login` as the assigned team (`network.team@campus.edu` or `facilities.team@campus.edu`) → inspect the handoff instructions on `/team` → submit a `Public` work update and change status to `In Progress` or `Resolved`.
4. **Student Verification:** Sign back in as the student → open `/student/requests` to confirm the updated status and public update are visible (while internal notes remain hidden).
