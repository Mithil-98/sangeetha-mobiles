# Backend (FastAPI)

The API for the Sangeetha Mobiles portfolio project.

## Folder structure

```
backend/
├── app/
│   ├── main.py        Creates the FastAPI app and registers routes
│   └── routers/       One file per group of endpoints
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

## Run the API

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

`--reload` restarts the server automatically when you save a Python file.

- API health check: http://127.0.0.1:8000/api/health
- Interactive docs: http://127.0.0.1:8000/docs
