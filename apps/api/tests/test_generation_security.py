from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import NoReturn

import httpx
import pytest
from fastapi.testclient import TestClient

from app.ai.providers import minimax
from app.core.config import load_settings

from .conftest import auth_headers

TRANSFORM = "/api/v1/transform-room"
# A synthetic 1 × 1 PNG. No user image or repository screenshot is involved.
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII="
)
TEST_SECRET = "_SyntheticOnly-j0wnQ45Ura3wF76iVq0rszmpaFtUc_k"


@pytest.mark.parametrize("env", ["staging", "production"])
@pytest.mark.parametrize(
    "secret", [None, "", "dev-insecure-change-me", "change-me-to-32-random-bytes", "short", "a" * 64]
)
def test_nonlocal_rejects_missing_or_weak_key(
    monkeypatch: pytest.MonkeyPatch, env: str, secret: str | None
) -> None:
    monkeypatch.setenv("APP_ENV", env)
    if secret is None:
        monkeypatch.delenv("JWT_SECRET", raising=False)
    else:
        monkeypatch.setenv("JWT_SECRET", secret)
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        load_settings()


@pytest.mark.parametrize("env", ["staging", "production"])
def test_nonlocal_accepts_configured_key_and_rejects_live_generation(
    monkeypatch: pytest.MonkeyPatch, env: str
) -> None:
    monkeypatch.setenv("APP_ENV", env)
    monkeypatch.setenv("JWT_SECRET", TEST_SECRET)
    monkeypatch.setenv("LIVE_GENERATION_ENABLED", "false")
    assert load_settings().jwt_secret == TEST_SECRET
    assert not load_settings().live_generation_enabled

    monkeypatch.setenv("LIVE_GENERATION_ENABLED", "true")
    with pytest.raises(RuntimeError, match="restricted to local"):
        load_settings()


def guest_headers(client: TestClient) -> dict[str, str]:
    guest = client.post("/api/v1/auth/guest")
    guest.raise_for_status()
    return {"Authorization": f"Bearer {guest.json()['tokens']['accessToken']}"}


@pytest.mark.parametrize("guest", [False, True])
def test_key_alone_never_initializes_provider(
    monkeypatch: pytest.MonkeyPatch, test_app_client: TestClient, guest: bool
) -> None:
    from app.core import config

    def blocked(*args: object, **kwargs: object) -> NoReturn:
        pytest.fail("Room generation reached the HTTP client")

    monkeypatch.setenv("MINIMAX_API_KEY", "synthetic-only")
    monkeypatch.delenv("LIVE_GENERATION_ENABLED", raising=False)
    monkeypatch.setattr(config, "settings", load_settings())
    monkeypatch.setattr("app.ai.providers.minimax.httpx.Client", blocked)
    client = test_app_client
    headers = guest_headers(client) if guest else auth_headers(client)
    response = client.post(TRANSFORM, headers=headers, json={})
    assert response.status_code == 503
    assert response.json() == {"detail": "Room image generation is disabled"}


@pytest.mark.parametrize(
    "body", [{"room_type": "garage"}, {"style": "x" * 81}, {"interests": ["x"] * 13}, {"room_dna": "OTHER"}]
)
def test_invalid_generation_inputs(test_app_client: TestClient, body: dict[str, object]) -> None:
    response = test_app_client.post(TRANSFORM, headers=auth_headers(test_app_client), json=body)
    assert response.status_code == 422


def fake_provider(monkeypatch: pytest.MonkeyPatch, body: object) -> list[httpx.Client]:
    original = httpx.Client
    clients: list[httpx.Client] = []

    def image(request: httpx.Request) -> httpx.Response:
        assert request.url == "https://api.minimaxi.com/v1/image_generation"
        assert json.loads(request.content)["response_format"] == "base64"
        return httpx.Response(
            200,
            stream=httpx.ByteStream(json.dumps(body).encode()),
            headers={"content-type": "application/json"},
        )

    def client(**kwargs: object) -> httpx.Client:
        assert kwargs["follow_redirects"] is False
        assert kwargs["trust_env"] is False
        created = original(transport=httpx.MockTransport(image), **kwargs)
        clients.append(created)
        return created

    monkeypatch.setattr(minimax.httpx, "Client", client)
    return clients


def enable_local(monkeypatch: pytest.MonkeyPatch, storage: Path) -> None:
    from app.core import config

    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setenv("JWT_SECRET", TEST_SECRET)
    monkeypatch.setenv("LIVE_GENERATION_ENABLED", "true")
    monkeypatch.setenv("MINIMAX_API_KEY", "synthetic-only")
    monkeypatch.setenv("MINIMAX_BASE_URL", "https://api.minimaxi.com/v1")
    monkeypatch.setenv("STORAGE_DIR", str(storage))
    monkeypatch.setattr(config, "settings", load_settings())


def test_generated_image_is_owner_only(
    monkeypatch: pytest.MonkeyPatch, test_app_client: TestClient, tmp_path: Path
) -> None:
    from app.main import app

    monkeypatch.chdir(tmp_path)
    public = TestClient(app)
    enable_local(monkeypatch, tmp_path)
    clients = fake_provider(monkeypatch, {
        "base_resp": {"status_code": 0},
        "data": {"image_base64": [base64.b64encode(PNG).decode()]},
    })
    client = test_app_client
    owner = auth_headers(client)
    other = auth_headers(client, "other@example.com")
    guest = guest_headers(client)
    assert client.post(TRANSFORM, headers=guest, json={}).status_code == 403
    assert clients == []

    created = client.post(TRANSFORM, headers=owner, json={"room_dna": "SFCM"})
    assert created.status_code == 200
    assert "prompt_used" not in created.json()
    assert len(clients) == 1 and clients[0].is_closed
    url = "/api/v1" + created.json()["image_url"]

    assert client.get(url).status_code == 401
    assert client.get(url, headers=other).status_code == 404
    owned = client.get(url, headers=owner)
    assert owned.status_code == 200 and owned.content == PNG
    assert owned.headers["content-type"] == "image/png"
    assert owned.headers["cache-control"] == "private, no-store"
    historical = tmp_path / "public/generated/images/synthetic-legacy.png"
    historical.parent.mkdir(parents=True)
    historical.write_bytes(PNG)
    assert public.get(f"/generated/images/{historical.name}").status_code == 404


def test_availability_reports_local_configuration_without_calling_provider(
    monkeypatch: pytest.MonkeyPatch, test_app_client: TestClient, tmp_path: Path
) -> None:
    from app.core import config

    client = test_app_client
    owner = auth_headers(client)
    guest = guest_headers(client)
    path = f"{TRANSFORM}/availability"

    def blocked(*args: object, **kwargs: object) -> NoReturn:
        pytest.fail("Reading availability must never reach the provider")

    monkeypatch.setattr("app.ai.providers.minimax.httpx.Client", blocked)
    monkeypatch.setenv("LIVE_GENERATION_ENABLED", "false")
    monkeypatch.setenv("MINIMAX_API_KEY", "synthetic-only")
    monkeypatch.setattr(config, "settings", load_settings())
    assert client.get(path).status_code == 401
    disabled = client.get(path, headers=owner)
    assert disabled.json() == {"status": "disabled"}
    assert disabled.headers["cache-control"] == "private, no-store"

    enable_local(monkeypatch, tmp_path)
    assert client.get(path, headers=owner).json() == {"status": "available"}
    assert client.get(path, headers=guest).json() == {"status": "guest"}
    monkeypatch.delenv("MINIMAX_API_KEY")
    monkeypatch.setattr(config, "settings", load_settings())
    assert client.get(path, headers=owner).json() == {"status": "disabled"}


@pytest.mark.parametrize("oversized", [False, True])
def test_bad_provider_response_is_redacted_and_closed(
    monkeypatch: pytest.MonkeyPatch, test_app_client: TestClient, tmp_path: Path,
    caplog: pytest.LogCaptureFixture, oversized: bool,
) -> None:
    enable_local(monkeypatch, tmp_path)
    if oversized:
        monkeypatch.setattr(minimax, "MAX_RESPONSE_BYTES", 32)
    marker = "https://example.invalid/private-output-marker"
    clients = fake_provider(monkeypatch, {
        "base_resp": {"status_code": 0},
        "data": {"image_urls": [marker]},
    })
    response = test_app_client.post(TRANSFORM, headers=auth_headers(test_app_client), json={})
    assert response.status_code == 502
    assert response.json() == {"detail": "Room image generation failed"}
    assert marker not in response.text and marker not in caplog.text
    assert len(clients) == 1 and clients[0].is_closed
    assert not (tmp_path / "generated").exists()
