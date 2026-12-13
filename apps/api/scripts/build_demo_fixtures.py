"""Generate the browser demo fixtures with the actual catalogue and composer."""

from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.contexts.catalog.infrastructure.embeddings import for_style
from app.contexts.catalog.infrastructure.models import ProductModel
from app.contexts.catalog.infrastructure.repository import ProductRepository
from app.contexts.catalog.infrastructure.seed import seed_catalog
from app.contexts.scene.application.composer import compose
from app.contexts.scene.application.edit_reducer import validate_replacement
from app.contexts.scene.domain.scene_graph import Room, Scene, Vec3

ROOMS = [
    (
        "cozy-dorm", "Cozy Dorm", "温馨宿舍", "cozy", "COWM", (4.2, 4.6, 2.65),
        "Warm textiles and a quiet corner for reading.",
        "暖色织物和安静的阅读角。",
        ["bed-single", "sofa-mauve", "rug-round", "bedside-table", "lamp-floor", "plant-large"],
    ),
    (
        "study-studio", "Study Studio", "学习工作室", "study", "COCE", (4.8, 3.8, 2.7),
        "An oak workstation with storage and room to take a break.",
        "橡木工作区配有收纳空间和休息角。",
        ["desk-oak", "chair-black", "shelf-tall", "sofa-teal", "wardrobe-white", "lamp-floor"],
    ),
    (
        "creative-retreat", "Creative Retreat", "创意休憩室", "social", "SFBM", (5.5, 4.6, 2.9),
        "A colourful studio with a worktable and space to lounge.",
        "色彩丰富的工作室，兼有工作台和休闲空间。",
        ["sofa-grey", "desk-corner", "chair-pink", "rug-round", "chest-drawers", "plant-large"],
    ),
]


# Group seating with its work or lounge area after the deterministic floor pass.
# Values are (x, z, yaw) in metres and radians.
FINISHING_PLACEMENTS = {
    "cozy-dorm": {"rug-round": (-1.05, 0.55, 0.0), "lamp-floor": (-0.05, 1.05, 0.0)},
    "study-studio": {"chair-black": (-1.2, 0.88, 0.0)},
    "creative-retreat": {"chair-pink": (0.97, -1.12, 1.5707963267948966),
                         "rug-round": (-1.375, 0.53, 0.0)},
}


def build() -> dict[str, object]:
    engine = create_engine("sqlite://")
    ProductModel.__table__.create(engine)
    try:
        with Session(engine) as db:
            seed_catalog(db)
            repo = ProductRepository(db)
            products = repo.list_all()
            catalog = [
                {
                    "id": p.id, "name": p.name, "category": p.category, "color": p.color,
                    "widthM": p.width_m, "depthM": p.depth_m, "heightM": p.height_m,
                    "priceCny": p.price_cny, "retailerUrl": p.retailer_url,
                }
                for p in products
            ]
            examples = []
            for slug, name, name_zh, style, dna, (w, d, h), intro, intro_zh, candidates in ROOMS:
                room = Room(width_m=w, depth_m=d, height_m=h)
                result = compose(db=db, room=room, style=style, top_k=len(candidates),
                                 candidate_ids=frozenset(candidates))
                items = []
                for item in result.scene.items:
                    item = item.model_copy(update={"id": f"{slug}-{item.catalog_id}"})
                    if placement := FINISHING_PLACEMENTS[slug].get(item.catalog_id):
                        x, z, yaw = placement
                        item = item.model_copy(update={"position": Vec3(x=x, y=0, z=z),
                                                       "rotation_y_rad": yaw})
                    items.append(item)
                scene = Scene.model_validate(result.scene.model_copy(update={"items": items})
                                             .model_dump(by_alias=True))
                if {item.catalog_id for item in items} != set(candidates) or result.warnings:
                    raise ValueError(f"Unexpected starter placements in {slug}: {result.warnings}")
                validate_replacement(Scene(room=room), scene, repo.get)
                ranked = repo.recommend_by_vector(for_style(style), limit=len(products))
                examples.append({
                    "id": slug, "name": name, "nameZh": name_zh, "style": style, "sampleDna": dna,
                    "intro": intro, "introZh": intro_zh,
                    "scene": scene.model_dump(mode="json", by_alias=True),
                    "recommendations": [{"id": product.id, "distance": round(distance, 8)}
                                        for product, distance in ranked],
                })
            return {"catalog": catalog, "rooms": examples}
    finally:
        engine.dispose()


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[2] / "web/src/features/demo/fixtures.json"
    target.write_text(json.dumps(build(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
