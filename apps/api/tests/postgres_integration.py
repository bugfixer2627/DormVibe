"""Explicit PostgreSQL-only startup and existing-representation checks."""

from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from .conftest import auth_headers


def test_startup_seeds_and_reads_existing_project_json(test_app_client: TestClient) -> None:
    from app.db import session

    assert session.engine.dialect.name == "postgresql"
    assert test_app_client.get("/api/v1/health").status_code == 200
    catalogue = test_app_client.get("/api/v1/catalog/products").json()["items"]
    assert len(catalogue) == 24

    guest = test_app_client.post("/api/v1/auth/guest")
    assert guest.status_code == 201
    headers = auth_headers(test_app_client)
    created = test_app_client.post("/api/v1/projects", headers=headers, json={"name": "QA room"})
    assert created.status_code == 201
    project = created.json()
    route = f"/api/v1/projects/{project['id']}"
    foreign = {"Authorization": f"Bearer {guest.json()['tokens']['accessToken']}"}
    blocked = test_app_client.get(route, headers=foreign)
    assert blocked.status_code == 403
    assert blocked.json() == {"detail": "Forbidden"}

    with session.engine.begin() as conn:
        assert conn.scalar(text("SELECT count(*) FROM pg_extension WHERE extname='vector'")) == 1
        assert conn.scalar(text("SELECT pg_typeof(scene)::text FROM projects WHERE id=:id"),
                           {"id": project["id"]}) == "json"
        conn.execute(text("ALTER TABLE products DROP COLUMN price_cny"))
        conn.execute(text("ALTER TABLE products DROP COLUMN retailer_url"))

    session.init_db()
    assert {col["name"] for col in inspect(session.engine).get_columns("products")} >= {
        "price_cny", "retailer_url",
    }
    restored = test_app_client.get(route, headers=headers)
    assert restored.status_code == 200
    assert restored.json()["scene"] == project["scene"]
    assert test_app_client.get("/api/v1/catalog/recommend?style=cozy", headers=headers).json()["items"]
