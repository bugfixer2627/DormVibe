"""Refresh-token rotation, reuse detection, and logout (ERROR_LOG B2 + C2)."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _register(client: TestClient, email: str = "rot@example.com") -> dict:
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "p4ssw0rd-secret!", "displayName": "Rot"},
    )
    assert r.status_code == 201, r.text
    return r.json()["tokens"]


def _refresh(client: TestClient, refresh_token: str):
    return client.post("/api/v1/auth/refresh", json={"refreshToken": refresh_token})


def test_refresh_rotates_tokens(test_app_client: TestClient) -> None:
    rt0 = _register(test_app_client)["refreshToken"]

    r = _refresh(test_app_client, rt0)
    assert r.status_code == 200, r.text
    rt1 = r.json()["refreshToken"]
    assert rt1 != rt0, "refresh must rotate the refresh token"

    # The freshly rotated token is itself usable and rotates again.
    r2 = _refresh(test_app_client, rt1)
    assert r2.status_code == 200, r2.text
    assert r2.json()["refreshToken"] != rt1
    # (Revocation of the rotated-away token is covered by the reuse test below.)


def test_refresh_reuse_revokes_entire_chain(test_app_client: TestClient) -> None:
    rt0 = _register(test_app_client)["refreshToken"]
    rt1 = _refresh(test_app_client, rt0).json()["refreshToken"]

    # Replay the already-rotated rt0 → reuse detected → all tokens revoked.
    assert _refresh(test_app_client, rt0).status_code == 401
    # Therefore even rt1 (the otherwise-valid successor) is now dead.
    assert _refresh(test_app_client, rt1).status_code == 401


def test_logout_revokes_refresh_token(test_app_client: TestClient) -> None:
    rt = _register(test_app_client)["refreshToken"]
    r = test_app_client.post("/api/v1/auth/logout", json={"refreshToken": rt})
    assert r.status_code == 204, r.text
    assert _refresh(test_app_client, rt).status_code == 401


def test_logout_is_idempotent_for_bad_token(test_app_client: TestClient) -> None:
    r = test_app_client.post("/api/v1/auth/logout", json={"refreshToken": "not-a-jwt"})
    assert r.status_code == 204


def test_refresh_rejects_invalid_token(test_app_client: TestClient) -> None:
    assert _refresh(test_app_client, "not-a-jwt").status_code == 401


def test_concurrent_refresh_consumes_token_once(test_app_client, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.contexts.identity.infrastructure.refresh_token_repository import RefreshTokenRepository

    original = RefreshTokenRepository.rotate
    barrier = Barrier(2, timeout=8)
    token = _register(test_app_client)["refreshToken"]

    def rotate(repo, **kwargs):
        barrier.wait()
        return original(repo, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(RefreshTokenRepository, "rotate", rotate)
        with ThreadPoolExecutor(max_workers=2) as pool:
            requests = [pool.submit(_refresh, test_app_client, token) for _ in range(2)]
            responses = [work.result(timeout=15) for work in requests]

    assert sorted(r.status_code for r in responses) == [200, 401]
    successor = next(r.json()["refreshToken"] for r in responses if r.status_code == 200)
    # This application treats both replay and a simultaneous duplicate as revocation.
    assert _refresh(test_app_client, successor).status_code == 401


def test_successor_insert_failure_rolls_back_consumption(test_app_client, monkeypatch):
    import pytest
    from sqlalchemy.exc import IntegrityError

    from app.contexts.identity.application.tokens import decode
    from app.contexts.identity.infrastructure.refresh_token_repository import RefreshTokenRepository

    token = _register(test_app_client)["refreshToken"]
    original_jti = decode(token, expected_type="refresh")["jti"]
    stage = RefreshTokenRepository._stage

    def duplicate(repo, *, jti, user_id, expires_at):
        stage(repo, jti=original_jti, user_id=user_id, expires_at=expires_at)

    with monkeypatch.context() as patch:
        patch.setattr(RefreshTokenRepository, "_stage", duplicate)
        with pytest.raises(IntegrityError):
            _refresh(test_app_client, token)

    assert _refresh(test_app_client, token).status_code == 200


def test_replay_and_logout_are_isolated_to_the_token_owner(test_app_client):
    owner = _register(test_app_client)["refreshToken"]
    other = _register(test_app_client, "other@example.com")["refreshToken"]
    successor = _refresh(test_app_client, owner).json()["refreshToken"]
    assert test_app_client.post("/api/v1/auth/logout", json={"refreshToken": owner}).status_code == 204
    assert _refresh(test_app_client, owner).status_code == 401
    assert _refresh(test_app_client, successor).status_code == 401
    assert _refresh(test_app_client, other).status_code == 200
