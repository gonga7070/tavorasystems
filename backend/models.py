from sqlalchemy import BigInteger, Column, MetaData, Table
from sqlalchemy.dialects.postgresql import JSONB

metadata = MetaData()
COLLECTIONS = ["admins", "restaurants", "categories", "menu_items", "tables", "waiters", "requests", "files", "meta", "sessions"]

TABLES = {
    name: Table(name, metadata,
                Column("pk", BigInteger, primary_key=True, autoincrement=True),
                Column("doc", JSONB, nullable=False))
    for name in COLLECTIONS
}
