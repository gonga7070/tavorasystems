import os
import logging

from fastapi import FastAPI
from fastapi.responses import JSONResponse

REQUIRED = ["DATABASE_URL", "JWT_SECRET", "PASSWORD_ENC_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD"]


def load_app() -> FastAPI:
    missing = [k for k in REQUIRED if not os.environ.get(k)]
    if missing:
        problem = "Backend is missing settings: " + ", ".join(missing)
    else:
        try:
            from server import app as real_app
            return real_app
        except Exception as e:
            from diagnose import explain
            logging.exception("Backend import failed")
            problem = explain(e)

    fallback = FastAPI()

    @fallback.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    async def not_configured(path: str):
        return JSONResponse({"detail": problem}, status_code=503)

    return fallback


app = load_app()
