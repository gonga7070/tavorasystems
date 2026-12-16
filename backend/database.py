import os
from functools import lru_cache
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from sqlalchemy import URL
from sqlalchemy.ext.asyncio import create_async_engine

load_dotenv(Path(__file__).parent / ".env")

@lru_cache
def get_engine():
    return create_async_engine(
        URL.create("postgresql+asyncpg", username="postgres.svumzjmhrroofstbyxau", password=os.environ["SUPABASE_DB_PASSWORD"],
                   host="aws-1-us-west-2.pooler.supabase.com", port=6543, database="postgres",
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
