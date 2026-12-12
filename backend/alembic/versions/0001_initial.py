"""initial document tables"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

COLLECTIONS = ["admins", "restaurants", "categories", "menu_items", "tables", "waiters", "requests", "files", "meta"]


def upgrade():
    for name in COLLECTIONS:
        op.create_table(name,
                        sa.Column("pk", sa.BigInteger, primary_key=True, autoincrement=True),
                        sa.Column("doc", JSONB, nullable=False))
        op.execute(f'CREATE INDEX ix_{name}_doc ON "{name}" USING gin (doc jsonb_path_ops)')
        op.execute(f"CREATE UNIQUE INDEX ux_{name}_id ON \"{name}\" ((doc->>'id'))")
        op.execute(f'ALTER TABLE "{name}" ENABLE ROW LEVEL SECURITY')
    op.execute("CREATE UNIQUE INDEX ux_restaurants_code ON restaurants ((doc->>'code'))")
    op.execute("CREATE UNIQUE INDEX ux_admins_username ON admins ((doc->>'username_key'))")
    op.execute("ALTER TABLE alembic_version ENABLE ROW LEVEL SECURITY")
    op.execute("CREATE INDEX ix_requests_expires ON requests ((doc->>'expires_at'))")


def downgrade():
    for name in COLLECTIONS:
        op.drop_table(name)
