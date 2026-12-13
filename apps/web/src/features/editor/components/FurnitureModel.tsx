import { memo } from "react";
import { BoxGeometry, CylinderGeometry, SphereGeometry } from "three";

import type { CatalogProduct } from "@/shared/types";
import { furnitureParts } from "./furnitureModels";

const geometry = {
  box: new BoxGeometry(1, 1, 1),
  round: new CylinderGeometry(.5, .5, 1, 24),
  shade: new CylinderGeometry(.30, .5, 1, 20),
  leaf: new SphereGeometry(.5, 12, 8),
};

export const FurnitureModel = memo(function FurnitureModel({ product }: { product: CatalogProduct | undefined }) {
  const parts = furnitureParts(product?.id ?? "", product?.category ?? "", product?.color ?? "#a79bb1");
  return (
    <group scale={[product?.widthM ?? 1.6, product?.heightM ?? .8, product?.depthM ?? .8]}>
      {parts.map(({ center, size, color, shape }, index) => (
        <mesh key={index} geometry={geometry[shape]} position={center} scale={size}
          raycast={() => null} castShadow receiveShadow>
          <meshStandardMaterial color={color} roughness={.86} />
        </mesh>
      ))}
    </group>
  );
});

