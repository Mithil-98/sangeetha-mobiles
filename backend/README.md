# Backend (FastAPI)

The API for the Sangeetha Mobiles portfolio project.

## Folder structure

```
backend/
├── app/
│   ├── main.py        Creates the FastAPI app and registers routes
│   ├── config.py      Settings read from .env
│   ├── database.py    PostgreSQL connection (SQLAlchemy)
│   └── routers/       One file per group of endpoints
├── .env.example       Template for your private .env file
└── requirements.txt   Python packages
```

## First-time setup (Windows)

Run these from the `backend` folder:

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

`.venv` is a private Python environment for this project, so its packages
don't mix with other projects. We call `.venv\Scripts\python.exe` directly,
which avoids PowerShell's script-permission errors with `Activate.ps1`.

## Connect to the database

1. Create the API's read-only database user (once), from the project root:

   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -d sangeetha_dev -v ON_ERROR_STOP=1 -f database\roles\001_create_api_role.sql
   ```

2. Copy `backend/.env.example` to `backend/.env` and put that user's password
   in `DATABASE_URL`. `.env` is ignored by Git, so it stays on your computer.

## Run the API

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

`--reload` restarts the server automatically when you save a Python file.

- API health check: http://127.0.0.1:8000/api/health
- Database check: http://127.0.0.1:8000/api/health/db
- Interactive docs: http://127.0.0.1:8000/docs
