"""
PARASITE Backend — Database Session Management
==============================================
Creates the SQLAlchemy engine and session factory from the assembled
DATABASE_URL. Provides a FastAPI dependency (get_db) that manages the
session lifecycle — opening, yielding, and closing in a try/finally block
to guarantee cleanup even on errors.
"""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

# ── Engine ─────────────────────────────────────────────────────────────────

engine = create_engine(
    settings.database_url,
    # Echo SQL to stdout in development — set to False for production
    echo=False,
    # Maintain a small connection pool appropriate for a single-node dev setup
    pool_pre_ping=True,
)

# ── Session factory ────────────────────────────────────────────────────────

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)

# ── Declarative base ───────────────────────────────────────────────────────


class Base(DeclarativeBase):
    """All SQLAlchemy models inherit from this base class."""


# ── Dependency ─────────────────────────────────────────────────────────────


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that provides a database session per request.

    Usage::

        @router.get("/example")
        def example(db: Session = Depends(get_db)):
            ...
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
