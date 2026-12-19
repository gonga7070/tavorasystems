"""table sessions"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("sessions",
                    sa.Column("pk", sa.BigInteger, primary_key=True, autoincrement=True),
                    sa.Column("doc", JSONB, nullable=False))
    op.execute('CREATE INDEX ix_sessions_doc ON "sessions" USING gin (doc jsonb_path_ops)')
    op.execute("CREATE UNIQUE INDEX ux_sessions_id ON \"sessions\" ((doc->>'id'))")
    op.execute('ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY')


def downgrade():
    op.drop_table("sessions")
