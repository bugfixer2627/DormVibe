from __future__ import annotations

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.contexts.projects.infrastructure.repository import ProjectRepository

from .conftest import auth_headers

SOFA = {
    "id": "sofa", "catalogId": "sofa-mauve", "name": "Sofa",
    "position": {"x": 0, "y": 0, "z": 0}, "scale": 1,
    "rotationYRad": 0, "locked": False,
}


def _create(client: TestClient, headers: dict[str, str]) -> dict[str, Any]:
    response = client.post("/api/v1/projects", headers=headers, json={"name": "Fixture"})
    assert response.status_code == 201
    return response.json()


@pytest.mark.parametrize("competing", ["edit", "replace", "recompose"])
def test_competing_scene_writes_use_one_version(
    test_app_client: TestClient, monkeypatch: pytest.MonkeyPatch, competing: str,
) -> None:
    client = test_app_client
    headers = auth_headers(client)
    project = _create(client, headers)
    url = f"/api/v1/projects/{project['id']}/scene"
    proposed = {**project["scene"], "version": 99, "items": [SOFA]}
    barrier = Barrier(2, timeout=8)
    original = ProjectRepository.compare_and_set_scene

    def compare_and_set(repo, project_id, version, scene):
        assert version == 1
        barrier.wait()
        return original(repo, project_id, version, scene)

    monkeypatch.setattr(ProjectRepository, "compare_and_set_scene", compare_and_set)

    def edit(identifier: str):
        return client.post(f"{url}/edits", headers=headers, json={
            "expectedVersion": 1,
            "ops": [{"op": "ADD_ITEM", "item": {**SOFA, "id": identifier}}],
        })

    actions: dict[str, Callable[[], Any]] = {
        "edit": lambda: edit("second"),
        "replace": lambda: client.put(url, headers=headers, json={
            "expectedVersion": 1, "scene": proposed,
        }),
        "recompose": lambda: client.post(f"{url}/recompose", headers=headers, json={
            "expectedVersion": 1, "style": "cozy",
        }),
    }
    with ThreadPoolExecutor(max_workers=2) as pool:
        one = pool.submit(edit, "first")
        two = pool.submit(actions[competing])
        results = [one.result(timeout=15), two.result(timeout=15)]
    assert sorted(r.status_code for r in results) == [200, 409]
    accepted = next(r.json() for r in results if r.status_code == 200)
    conflict = next(r.json()["detail"] for r in results if r.status_code == 409)
    assert conflict == {"code": "SCENE_VERSION_CONFLICT", "expected": 1, "actual": 2}
    scene = accepted.get("project", accepted)["scene"]
    assert scene["version"] == 2
    assert client.get(url.removesuffix("/scene"), headers=headers).json()["scene"] == scene


def test_historical_snapshots_keep_authoritative_version_and_locks(test_app_client: TestClient):
    client = test_app_client
    headers = auth_headers(client)
    project = _create(client, headers)
    url = f"/api/v1/projects/{project['id']}/scene"
    add = client.post(f"{url}/edits", headers=headers, json={
        "expectedVersion": 1, "ops": [{"op": "ADD_ITEM", "item": SOFA}],
    }).json()["scene"]
    lock = client.post(f"{url}/edits", headers=headers, json={
        "expectedVersion": 2, "ops": [{"op": "LOCK_ITEM", "itemId": "sofa", "locked": True}],
    }).json()["scene"]
    assert lock["version"] == 3

    for candidate, expected_status in (
        ({**lock, "items": []}, 400),
        ({**lock, "items": [{**SOFA, "scale": 1.2}]}, 400),
        ({**lock, "room": {**lock["room"], "widthM": 5}}, 400),
    ):
        r = client.put(url, headers=headers, json={"expectedVersion": 3, "scene": candidate})
        assert r.status_code == expected_status, r.text
        assert client.get(url.removesuffix("/scene"), headers=headers).json()["scene"] == lock

    stale = client.put(url, headers=headers, json={"expectedVersion": 2, "scene": add})
    assert stale.status_code == 409
    undo = client.put(url, headers=headers, json={"expectedVersion": 3, "scene": add})
    assert undo.status_code == 200 and undo.json()["scene"] == {**add, "version": 4}
    redo = client.put(url, headers=headers, json={"expectedVersion": 4, "scene": lock})
    assert redo.status_code == 200 and redo.json()["scene"] == {**lock, "version": 5}


def test_full_scene_replacement_requires_version_and_finite_geometry(test_app_client: TestClient):
    client = test_app_client
    headers = auth_headers(client)
    project = _create(client, headers)
    url = f"/api/v1/projects/{project['id']}/scene"
    assert client.put(url, headers=headers, json={"scene": project["scene"]}).status_code == 422
    r = client.put(url, headers=headers, json={
        "expectedVersion": 1, "scene": {**project["scene"], "items": [{**SOFA, "scale": 6}]},
    })
    assert r.status_code == 400 and r.json()["detail"]["code"] == "ItemOutsideRoom"
    r = client.put(url, headers=headers, content=(
        '{"expectedVersion":1,"scene":{"room":{"widthM":NaN,"depthM":4,"heightM":2.6}}}'
    ))
    assert r.status_code == 422 and isinstance(r.json()["detail"], list)
    assert client.get(url.removesuffix("/scene"), headers=headers).json()["scene"] == project["scene"]

