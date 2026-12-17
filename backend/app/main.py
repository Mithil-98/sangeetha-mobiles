r"""
Entry point of the Sangeetha Mobiles API.

Run from the backend folder with:
    .venv\Scripts\python.exe -m uvicorn app.main:app --reload
then open http://127.0.0.1:8000/docs for the interactive API documentation.
"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import account, auth, catalogue, health, orders, search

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

# Sign-in uses a cookie, which the browser sends with every request to this
# API. To stop another website from sending requests that change something
# (placing an order, signing out) on a visitor's behalf, such requests are
# refused when the browser says they come from a site not in CORS_ORIGINS.
# The cookie's SameSite=Lax setting already blocks most of these; this is a
# second, independent check.
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


@app.middleware("http")
async def reject_cross_site_changes(request: Request, call_next):
    origin = request.headers.get("origin")
    if (
        request.method not in SAFE_METHODS
        and origin is not None
        and origin not in get_settings().cors_origin_list
    ):
        return JSONResponse({"detail": "Cross-site request refused"}, status_code=403)
    return await call_next(request)


app.include_router(health.router)
app.include_router(catalogue.router)
app.include_router(orders.router)
app.include_router(auth.router)
app.include_router(account.router)
app.include_router(search.router)
