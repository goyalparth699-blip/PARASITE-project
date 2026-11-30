"""
Tests for production configuration, DATABASE_URL normalization,
JWT secret enforcement, Tesseract lookup, and watched-folder restrictions.
"""

from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from app.api.routes import health
from app.core.config import Settings
from app.services import folder_service, storage_service


class TestDatabaseUrlNormalization:
    def test_postgres_scheme_normalized_and_ssl_preserved(self):
        cfg = Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key="a" * 32,
            database_url="postgres://user:pass@ep-cool.neon.tech/neondb?sslmode=require",
        )
        assert cfg.database_url == (
            "postgresql+psycopg://user:pass@ep-cool.neon.tech/neondb?sslmode=require"
        )

    def test_postgresql_scheme_normalized_and_ssl_added_in_production(self):
        cfg = Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key="a" * 32,
            database_url="postgresql://user:pass@ep-cool.neon.tech/neondb",
        )
        assert cfg.database_url == (
            "postgresql+psycopg://user:pass@ep-cool.neon.tech/neondb?sslmode=require"
        )

    def test_postgres_parts_fallback_when_database_url_empty(self):
        cfg = Settings(
            _env_file=None,
            environment="development",
            database_url="",
            postgres_user="u1",
            postgres_password="p1",
            postgres_host="localhost",
            postgres_port=5432,
            postgres_db="parasite_db",
        )
        assert cfg.database_url == "postgresql+psycopg://u1:p1@localhost:5432/parasite_db"


class TestProductionJwtEnforcement:
    def test_production_rejects_default_or_short_jwt_secret(self):
        with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
            Settings(_env_file=None, environment="production")

        with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
            Settings(_env_file=None, environment="production", jwt_secret_key="short")

    def test_production_accepts_strong_jwt_secret(self):
        cfg = Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key="super_secret_production_jwt_key_123",
        )
        assert cfg.is_production is True


class TestWatchedFolderRestrictions:
    def test_allows_any_path_in_development(self, tmp_path: Path):
        outside = str(tmp_path / "desktop_docs")
        with patch.object(folder_service.settings, "environment", "development"), patch.object(
            folder_service.settings, "restrict_watched_folders", False
        ):
            assert folder_service._ensure_allowed_folder_path(outside) == outside

    def test_restricts_outside_paths_in_production(self, tmp_path: Path):
        storage_root = tmp_path / "storage"
        storage_root.mkdir()
        outside = str(tmp_path / "outside")
        inside = str(storage_root / "incoming")

        with (
            patch.object(folder_service.settings, "environment", "production"),
            patch.object(storage_service, "get_storage_root", return_value=storage_root),
        ):
            assert folder_service._ensure_allowed_folder_path(inside) == str(Path(inside).resolve())
            with pytest.raises(HTTPException) as exc_info:
                folder_service._ensure_allowed_folder_path(outside)
            assert exc_info.value.status_code == 400


class TestTesseractHealthCheck:
    def test_falls_back_to_shutil_which_when_configured_cmd_missing(self):
        class FakeCompleted:
            returncode = 0
            stdout = "tesseract 5.5.0\n"
            stderr = ""

        with (
            patch.object(health.settings, "tesseract_cmd", "/nonexistent/tesseract"),
            patch("app.api.routes.health.os.path.exists", return_value=False),
            patch("app.api.routes.health.shutil.which", return_value="/usr/bin/tesseract"),
            patch("subprocess.run", return_value=FakeCompleted()),
        ):
            result = health._check_tesseract()
            assert result.status == "ok"
            assert "/usr/bin/tesseract" in result.detail

    def test_returns_unavailable_when_no_binary_found(self):
        with (
            patch.object(health.settings, "tesseract_cmd", "/nonexistent/tesseract"),
            patch("app.api.routes.health.os.path.exists", return_value=False),
            patch("app.api.routes.health.shutil.which", return_value=None),
        ):
            result = health._check_tesseract()
            assert result.status == "unavailable"
