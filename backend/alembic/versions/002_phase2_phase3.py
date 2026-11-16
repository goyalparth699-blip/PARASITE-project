"""Phase 2 and 3 schema — extend documents, add processing_logs

Revision ID: 002_phase2_phase3
Revises: 001_initial
Create Date: 2026-11-16 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision: str = "002_phase2_phase3"
down_revision: Union[str, None] = "001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    # 1. Update PostgreSQL ENUM if on postgres
    if is_postgres:
        op.execute("ALTER TYPE document_status ADD VALUE IF NOT EXISTS 'duplicate';")
        op.execute("ALTER TYPE document_status ADD VALUE IF NOT EXISTS 'review_required';")

    # 2. Add columns to documents
    op.add_column("documents", sa.Column("stored_filename", sa.String(512), nullable=True))
    op.add_column("documents", sa.Column("file_path", sa.String(1024), nullable=True))
    op.add_column("documents", sa.Column("mime_type", sa.String(128), nullable=True))
    op.add_column("documents", sa.Column("sha256_hash", sa.String(64), nullable=True))
    op.add_column("documents", sa.Column("extracted_text", sa.Text(), nullable=True))
    op.add_column("documents", sa.Column("extracted_metadata", sa.JSON(), nullable=True))
    op.add_column("documents", sa.Column("confidence_score", sa.Float(), nullable=True))

    op.create_index("ix_documents_sha256_hash", "documents", ["sha256_hash"])

    # 3. Create processing_logs table
    op.create_table(
        "processing_logs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True) if is_postgres else sa.String(36),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()") if is_postgres else None,
            nullable=False,
        ),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True) if is_postgres else sa.String(36),
            sa.ForeignKey("documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("stage", sa.String(64), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="info"),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_processing_logs_document_id", "processing_logs", ["document_id"])


def downgrade() -> None:
    op.drop_index("ix_processing_logs_document_id", table_name="processing_logs")
    op.drop_table("processing_logs")

    op.drop_index("ix_documents_sha256_hash", table_name="documents")
    op.drop_column("documents", "confidence_score")
    op.drop_column("documents", "extracted_metadata")
    op.drop_column("documents", "extracted_text")
    op.drop_column("documents", "sha256_hash")
    op.drop_column("documents", "mime_type")
    op.drop_column("documents", "file_path")
    op.drop_column("documents", "stored_filename")
