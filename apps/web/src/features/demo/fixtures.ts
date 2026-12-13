import type { CatalogProduct, Scene } from "@/shared/types";

import data from "./fixtures.json";

export type DemoRoom = {
  id: string;
  name: string;
  nameZh: string;
  style: string;
  sampleDna: string;
  intro: string;
  introZh: string;
  scene: Scene;
  recommendations: { id: string; distance: number }[];
};

export const demoRooms: readonly DemoRoom[] = data.rooms;
export const demoCatalog: readonly CatalogProduct[] = data.catalog;
export const defaultDemoId = "cozy-dorm";
