"""A fresh schema per test on a disposable loopback PostgreSQL service."""

from __future__ import annotations

import importlib
import os
from collections.abc import Iterator
from contextlib import contextmanager
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


@contextmanager
def postgres_client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    url = make_url(os.environ["DORMVIBE_QA_POSTGRES_URL"])
    if (url.drivername != "postgresql+psycopg" or url.host != "127.0.0.1"
            or url.database != "dormvibe_qa" or url.query):
        raise ValueError("Use the dedicated loopback dormvibe_qa database without URL options.")

    schema = "qa_" + uuid4().hex
    control = create_engine(url)
    try:
        with control.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public"))
            conn.execute(text(f"CREATE SCHEMA {schema}"))

        test_url = url.update_query_dict({"options": f"-csearch_path={schema},public"})
        monkeypatch.setenv("DATABASE_URL", test_url.render_as_string(hide_password=False))
        monkeypatch.setenv("APP_ENV", "local")
        monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
        monkeypatch.setenv("LIVE_GENERATION_ENABLED", "false")
        import app.core.config as config
        import app.db.session as db
        import app.main as main

        importlib.reload(config)
        importlib.reload(db)
        importlib.reload(main)
        try:
            with TestClient(main.app) as client:
                yield client
        finally:
            db.engine.dispose()
    finally:
        with control.begin() as conn:
            conn.execute(text(f"DROP SCHEMA IF EXISTS {schema} CASCADE"))
        control.dispose()
