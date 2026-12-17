r"""
Entry point of the Sangeetha Mobiles API.

Run from the backend folder with:
    .venv\Scripts\python.exe -m uvicorn app.main:app --reload
then open http://127.0.0.1:8000/docs for the interactive API documentation.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import catalogue, health, orders

app = FastAPI(
    title="Sangeetha Mobiles API",
    version="0.1.0",
    description=(
        "Backend for an independent portfolio project. "
        "All catalogue data is fictional development data."
    ),
)

# CORS: browsers block a web page from calling an API on a different address
# unless the API allows it. Only the origins listed in CORS_ORIGINS are allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.include_router(health.router)
app.include_router(catalogue.router)
app.include_router(orders.router)
