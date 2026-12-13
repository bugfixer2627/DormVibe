import { readFileSync } from "node:fs";

import type { EditOp, Scene, SceneItem } from "@/shared/types";

import type { Dimensions } from "./geometry";

const fixtureFile = new URL("../../../../../api/tests/fixtures/scene_ops/geometry.json", import.meta.url);
export const geometryFixtures: {
  catalog: Record<string, Dimensions>;
  initial: Scene;
  cases: Array<{
    name: string;
    patch?: Partial<SceneItem>;
    ops: EditOp[];
    error?: string;
    item?: Partial<SceneItem>;
    itemCount?: number;
  }>;
} = JSON.parse(readFileSync(fixtureFile, "utf-8"));

export const testCatalog = new Map(Object.entries(geometryFixtures.catalog));
