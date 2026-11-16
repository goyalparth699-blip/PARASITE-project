"""Add watched_folders and user_settings tables

Revision ID: 003_watched_folders_settings
Revises: 002_phase2_phase3
Create Date: 2026-11-16 20:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision: str = "003_watched_folders_settings"
down_revision: Union[str, None] = "002_phase2_phase3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create watched_folders table
    op.create_table(
        "watched_folders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("folder_path", sa.String(500), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("process_automatically", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("move_processed", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("detect_duplicates", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("run_ocr", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("run_ai", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("require_review", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("processed_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("last_activity_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_watched_folders_folder_path", "watched_folders", ["folder_path"], unique=True)

    # 2. Create user_settings table
    op.create_table(
        "user_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("key", sa.String(100), nullable=False),
        sa.Column("value", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_user_settings_key", "user_settings", ["key"], unique=True)


def downgrade() -> None:
    op.drop_table("user_settings")
    op.drop_table("watched_folders")
