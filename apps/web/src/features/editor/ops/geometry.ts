import type { CatalogProduct } from "@/shared/types";

export type Dimensions = Pick<CatalogProduct, "widthM" | "depthM" | "heightM">;
export const BOUNDARY_TOLERANCE_M = 1e-6;

export function footprint({ widthM, depthM }: Dimensions, yaw: number, scale: number) {
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  return { width: scale * (widthM * c + depthM * s), depth: scale * (widthM * s + depthM * c) };
}
