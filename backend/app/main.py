"""
Entry point of the Sangeetha Mobiles API.

Run from the backend folder with:
    .venv\Scripts\python.exe -m uvicorn app.main:app --reload
then open http://127.0.0.1:8000/docs for the interactive API documentation.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import health

app = FastAPI(
    title="Sangeetha Mobiles API",
    version="0.1.0",
    description=(
        "Backend for an independent portfolio project. "
        "All catalogue data is fictional development data."
    ),
)

# CORS: browsers block a web page from calling an API on a different address
# unless the API allows it. This allows only our Vite dev server.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(health.router)
