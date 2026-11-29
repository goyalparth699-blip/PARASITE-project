"""Add OAuth provider columns to users table

Revision ID: 006_oauth
Revises: 005_user_scoped_watched_folders
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "006_oauth"
down_revision = "005_user_scoped_watched_folders"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Allow password_hash to be NULL for OAuth-only accounts
    op.alter_column("users", "password_hash", nullable=True)

    # Add OAuth provider tracking columns
    op.add_column("users", sa.Column("auth_provider", sa.String(50), nullable=True))
    op.add_column("users", sa.Column("auth_provider_id", sa.String(255), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "auth_provider_id")
    op.drop_column("users", "auth_provider")
    op.alter_column("users", "password_hash", nullable=False)
