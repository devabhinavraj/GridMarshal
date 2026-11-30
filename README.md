# GridMarshal – EV charging load coordinator (prototype)

## Run (2 terminals)

1. Backend: `cd backend && python -m venv .venv && source .venv/Scripts/activate   # PowerShell: .venv\Scripts\activate`
   `pip install -r requirements.txt && python -m uvicorn app.main:app --reload --port 8000`
2. Frontend: `cd frontend && npm install && npm run dev` -> http://localhost:5173

Click "Load 40-car demo" in the left rail. API docs: http://localhost:8000/docs
Uses local SQLite (`backend/gridmarshal.db`) by default; set `DATABASE_URL` to use PostgreSQL or another SQLAlchemy database.

## Algorithm (backend/app/scheduler.py)

Priority = least slack (hours available minus hours needed at charger rating). Each car then takes the
lowest-load, lowest-tariff 15-min slots inside its plug-in window, never exceeding 92% of transformer kVA.
# GridMarshal
