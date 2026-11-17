"""Add user_id to watched_folders and remove default bootstrap folder

Revision ID: 005_user_scoped_watched_folders
Revises: 004_users_auth
Create Date: 2026-11-17 10:15:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from alembic import op

revision: str = "005_user_scoped_watched_folders"
down_revision: Union[str, None] = "004_users_auth"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Clean up any auto-generated bootstrap "Default Incoming Folder"
    op.execute("DELETE FROM watched_folders WHERE name = 'Default Incoming Folder'")

    # 2. Add user_id column to watched_folders table
    op.add_column(
        "watched_folders",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.create_index("ix_watched_folders_user_id", "watched_folders", ["user_id"], unique=False)

    # 3. Drop global unique index on folder_path and replace with non-unique or user-scoped unique index
    op.drop_index("ix_watched_folders_folder_path", table_name="watched_folders")
    op.create_index("ix_watched_folders_folder_path", "watched_folders", ["folder_path"], unique=False)
    op.create_index("ix_watched_folders_user_path", "watched_folders", ["user_id", "folder_path"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_watched_folders_user_path", table_name="watched_folders")
    op.drop_index("ix_watched_folders_folder_path", table_name="watched_folders")
    op.create_index("ix_watched_folders_folder_path", "watched_folders", ["folder_path"], unique=True)
    op.drop_index("ix_watched_folders_user_id", table_name="watched_folders")
    op.drop_column("watched_folders", "user_id")
