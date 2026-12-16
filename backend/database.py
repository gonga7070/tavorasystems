import os
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote
from uuid import uuid4

from dotenv import load_dotenv
from sqlalchemy import URL
from sqlalchemy.ext.asyncio import create_async_engine

load_dotenv(Path(__file__).parent / ".env")

DEFAULT_URL = "postgresql://postgres.svumzjmhrroofstbyxau:@aws-1-us-west-2.pooler.supabase.com:6543/postgres"


@lru_cache
def get_engine():
    m = re.match(r"^postgres(?:ql)?://([^:@/]+):(.*)@([^@/:]+):(\d+)/([^/?]+)", (os.environ.get("DATABASE_URL") or DEFAULT_URL).strip())
    if not m:
        raise ValueError("DATABASE_URL is not a Postgres connection string")
    user, password, host, port, name = m.groups()
    password = os.environ.get("SUPABASE_DB_PASSWORD") or password
    if not password:
        raise KeyError("SUPABASE_DB_PASSWORD")
    if re.fullmatch(r"\[?YOUR[-_ A-Z]*PASSWORD\]?", password):
        raise ValueError("DATABASE_URL placeholder password")
    if password.startswith("[") and password.endswith("]"):
        password = password[1:-1]
    direct = re.match(r"^db\.([a-z0-9]+)\.supabase\.co$", host)
    pooler = os.environ.get("SUPABASE_POOLER_HOST", "").strip()
    if direct and pooler:
        user, host, port = f"postgres.{direct.group(1)}", pooler, 6543
    return create_async_engine(
        URL.create("postgresql+asyncpg", username=user, password=unquote(password), host=host, port=int(port), database=name,
                   query={"prepared_statement_cache_size": "0"}),
        pool_size=10,
        max_overflow=5,
        pool_timeout=30,
        pool_recycle=1800,
        pool_pre_ping=False,
        echo=False,
        connect_args={
            "statement_cache_size": 0,
            "command_timeout": 30,
            "timeout": 10,
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4()}__",
        },
    )
