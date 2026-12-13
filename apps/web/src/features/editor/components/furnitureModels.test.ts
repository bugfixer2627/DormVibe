import { readFileSync } from "node:fs";
import { BoxGeometry, Raycaster, Vector3, Mesh, MeshBasicMaterial, Group, Box3, Euler } from "three";
import { describe, expect, it } from "vitest";

import { furnitureParts } from "./furnitureModels";

const source = readFileSync(new URL(
  "../../../../../api/app/contexts/catalog/domain/product.py", import.meta.url,
), "utf8");

const catalog = [...source.matchAll(/Product\("([^"]+)",\s*"[^"]+",\s*"([^"]+)",\s*"(#[\da-f]+)",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/gi)]
  .map(([, id, category, color, w, d, h]) => ({
    id: id!, category: category!, color: color!, width: Number(w), depth: Number(d), height: Number(h),
  }));

const tolerance = 1e-9;

describe("catalogue furniture", () => {
  it("covers the full seeded furniture catalogue", () => {
    expect(catalog).toHaveLength(24);
    expect([...new Set(catalog.map((product) => product.category))].sort()).toEqual([
      "bed", "chair", "decor", "desk", "lamp", "rug", "shelf", "sofa", "storage", "wardrobe",
    ]);
  });

  it.each(catalog)("$id has several visible parts inside its metre envelope", ({ id, category, color, width, depth, height }) => {
    const parts = furnitureParts(id, category, color);
    expect(parts.length).toBeGreaterThan(1);
    const full = new Box3();
    parts.forEach(({ center, size }) => {
      const scaledCenter = new Vector3(...center).multiply(new Vector3(width, height, depth));
      const scaledHalf = new Vector3(...size).multiply(new Vector3(width, height, depth)).multiplyScalar(.5);
      full.expandByPoint(scaledCenter.clone().sub(scaledHalf));
      full.expandByPoint(scaledCenter.clone().add(scaledHalf));
    });
    expect(full.min.x).toBeGreaterThanOrEqual(-width / 2 - tolerance);
    expect(full.max.x).toBeLessThanOrEqual(width / 2 + tolerance);
    expect(full.min.z).toBeGreaterThanOrEqual(-depth / 2 - tolerance);
    expect(full.max.z).toBeLessThanOrEqual(depth / 2 + tolerance);
    expect(full.min.y).toBeCloseTo(0, 9);
    expect(full.max.y).toBeLessThanOrEqual(height + tolerance);
  });

  it("provides a full bottom-centred box for an unknown type", () => {
    expect(furnitureParts("unknown", "other", "#123456")).toEqual([
      { center: [0, .5, 0], size: [1, 1, 1], color: "#123456", shape: "box" },
    ]);
  });

  it("can replace model parts while preserving the shared transform and pick envelope", () => {
    const object = new Group();
    const origin = new Vector3(.5, .2, -.35);
    object.position.copy(origin);
    object.rotation.copy(new Euler(0, Math.PI / 2, 0));
    object.scale.setScalar(.8);
    const material = new MeshBasicMaterial({ opacity: 0, transparent: true });
    const ray = new Raycaster(new Vector3(origin.x, 4, origin.z), new Vector3(0, -1, 0));

    const envelopes = catalog.filter((product) => ["sofa-mauve", "chair-black"].includes(product.id));
    expect(envelopes).toHaveLength(2);
    for (const product of envelopes) {
      const mesh = new Mesh(new BoxGeometry(product.width, product.height, product.depth), material);
      mesh.position.y = product.height / 2;
      object.clear().add(mesh);
      object.updateMatrixWorld(true);
      const box = new Box3().setFromObject(object);
      expect(box.min.y).toBeCloseTo(origin.y, 7);
      expect(box.max.x - box.min.x).toBeCloseTo(product.depth * .8, 7);
      expect(ray.intersectObject(mesh)).toHaveLength(2);
      mesh.geometry.dispose();
    }
    material.dispose();
  });
});
