"""
PARASITE Backend — Application Settings
========================================
Uses pydantic-settings to load configuration from environment variables
or a .env file. All secrets are read from the environment; nothing is
hardcoded here.
"""

from typing import Any
from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application-wide settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── PostgreSQL ──────────────────────────────────────────────────────────
    postgres_user: str = "parasite_user"
    postgres_password: str = "password"
    postgres_db: str = "parasite_db"
    postgres_host: str = "localhost"
    postgres_port: int = 5432

    @property
    def database_url(self) -> str:
        """Assemble the SQLAlchemy connection string from individual parts."""
        return (
            f"postgresql+psycopg://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    # ── Storage & Automation ────────────────────────────────────────────────
    storage_dir: str = "storage"
    incoming_dir: str = "storage/incoming"
    organized_dir: str = "storage/organized"
    duplicates_dir: str = "storage/duplicates"
    original_dir: str = "storage/original"
    temp_dir: str = "storage/temp"
    max_upload_size_bytes: int = 25 * 1024 * 1024  # 25 MB

    # ── OCR & AI ────────────────────────────────────────────────────────────
    tesseract_cmd: str = "/opt/homebrew/bin/tesseract"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3:8b"  # Default / fast model

    # Multi-tier AI model configuration
    ai_fast_model: str = "qwen3:8b"       # Fast: classification, simple extraction
    ai_balanced_model: str = "qwen3:8b"    # Balanced: structured extraction, chat
    ai_max_model: str = "qwen3:8b"         # Max: complex analysis, comparison
    ai_embed_model: str = "nomic-embed-text"  # Embedding model for semantic search

    ollama_timeout_seconds: float = 60.0
    ollama_connect_timeout: float = 5.0
    ollama_keep_alive: str = "5m"
    ai_temperature: float = 0.1
    ai_max_tokens: int = 1024
    ai_snippet_max_chars: int = 6000

    # Embedding settings
    embedding_dimensions: int = 768
    embedding_chunk_size: int = 512
    embedding_chunk_overlap: int = 64

    # ── API ─────────────────────────────────────────────────────────────────
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000

    # ── Authentication & Security ───────────────────────────────────────────
    jwt_secret_key: str = "parasite_dev_key_change_in_production"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60 * 24 * 7  # 7 days

    # ── OAuth / Social Sign-In ─────────────────────────────────────────────
    # Google OAuth 2.0
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"

    # Apple Sign In (Sign in with Apple)
    apple_client_id: str = ""       # e.g. com.yourcompany.parasite
    apple_team_id: str = ""
    apple_key_id: str = ""
    apple_private_key: str = ""     # PEM-encoded .p8 key content
    apple_redirect_uri: str = "http://localhost:8000/api/auth/apple/callback"

    # Comma-separated list or JSON array of allowed CORS origins
    allowed_origins_raw: str = Field(
        default="http://localhost:3000",
        alias="allowed_origins",
    )

    @property
    def allowed_origins(self) -> list[str]:
        val = self.allowed_origins_raw.strip()
        if val.startswith("[") and val.endswith("]"):
            import json
            try:
                return [str(i) for i in json.loads(val)]
            except Exception:
                pass
        return [i.strip() for i in val.split(",") if i.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance (singleton per process)."""
    return Settings()


# Module-level singleton for convenience imports
settings = get_settings()
