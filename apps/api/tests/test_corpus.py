"""Cross-language corpus test.

Python and Vitest consume the same full-scene and geometry cases. Both reducers
must agree on scene values and on the codes for rejected operations.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter

from app.contexts.catalog.domain.product import find_by_id
from app.contexts.scene.application.edit_reducer import SceneOpError, apply_all
from app.contexts.scene.domain.scene_graph import EditOp, Scene

CORPUS = Path(__file__).parent / "fixtures" / "scene_ops" / "corpus.json"
GEOMETRY = json.loads(CORPUS.with_name("geometry.json").read_text(encoding="utf-8"))

_op_adapter: TypeAdapter[EditOp] = TypeAdapter(EditOp)


def _load_cases() -> list[dict]:
    return json.loads(CORPUS.read_text(encoding="utf-8"))["fixtures"]


@pytest.mark.parametrize("case", _load_cases(), ids=lambda c: c["name"])
def test_corpus_case(case: dict) -> None:
    initial = Scene.model_validate(case["initial"])
    ops = [_op_adapter.validate_python(o) for o in case["ops"]]
    expected = Scene.model_validate(case["expected"])
    actual = apply_all(initial, ops)
    # Compare via canonical JSON to surface any drift cleanly.
    a = actual.model_dump(by_alias=True, mode="json")
    e = expected.model_dump(by_alias=True, mode="json")
    assert a == e, f"Mismatch in {case['name']}:\n  expected={e}\n  actual={a}"


def test_fixture_dimensions_match_catalog() -> None:
    for product_id, dimensions in GEOMETRY["catalog"].items():
        product = find_by_id(product_id)
        assert product is not None
        assert dimensions == {
            "widthM": product.width_m, "depthM": product.depth_m, "heightM": product.height_m,
        }


@pytest.mark.parametrize("case", GEOMETRY["cases"], ids=lambda case: case["name"])
def test_geometry_case(case: dict) -> None:
    base = GEOMETRY["initial"]
    scene = Scene.model_validate({
        **base, "items": [{**base["items"][0], **case.get("patch", {})}],
    })
    ops = [_op_adapter.validate_python(op) for op in case["ops"]]
    if "error" in case:
        with pytest.raises(SceneOpError) as failure:
            apply_all(scene, ops)
        assert type(failure.value).__name__ == case["error"]
        return
    out = apply_all(scene, ops)
    assert out.version == scene.version + len(ops)
    assert len(out.items) == case.get("itemCount", 1)
    item = out.items[0].model_dump(by_alias=True)
    assert {key: item[key] for key in case["item"]} == case["item"]
