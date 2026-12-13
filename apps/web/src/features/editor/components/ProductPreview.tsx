import type { CatalogProduct } from "@/shared/types";
import { furnitureParts } from "./furnitureModels";

export function ProductPreview({ product }: { product: CatalogProduct }) {
  const { id, category, color, widthM, heightM, depthM } = product;
  const scale = 24 / Math.max(widthM, heightM, depthM);
  const point = (x: number, y: number, z: number) =>
    [33 + (x - z * .76) * scale, 46 + (.34 * (x + z) - y) * scale].join(",");
  const parts = furnitureParts(id, category, color).sort((a, b) =>
    (a.center[0] * widthM + a.center[2] * depthM) - (b.center[0] * widthM + b.center[2] * depthM));
  return (
    <svg viewBox="0 0 66 58" className="studio-product-preview" aria-hidden="true">
      {parts.map(({ center: [x, y, z], size: [w, h, d], color: fill, shape }, i) => {
        const left = (x - w / 2) * widthM;
        const right = (x + w / 2) * widthM;
        const near = (z + d / 2) * depthM;
        const far = (z - d / 2) * depthM;
        const base = (y - h / 2) * heightM;
        const top = (y + h / 2) * heightM;
        if (category === "rug") {
          return <ellipse key={i} cx="33" cy="38" rx={w * 24} ry={d * 9}
            transform="rotate(-7 33 38)" fill={fill} />;
        }
        if (shape === "leaf") {
          const [cx, cy] = point(x * widthM, y * heightM, z * depthM).split(",");
          return <ellipse key={i} cx={cx} cy={cy} rx={Math.max(1, (right - left) * scale / 2)}
            ry={Math.max(1, (top - base) * scale / 2)} fill={fill} />;
        }
        const a = point(left, top, far), b = point(right, top, far);
        const c = point(right, top, near), dTop = point(left, top, near);
        const e = point(left, base, near), f = point(right, base, near), g = point(right, base, far);
        return <g key={i} fill={fill}>
          <polygon points={`${a} ${b} ${c} ${dTop}`} />
          <polygon points={`${dTop} ${c} ${f} ${e}`} style={{ filter: "brightness(.85)" }} />
          <polygon points={`${b} ${g} ${f} ${c}`} style={{ filter: "brightness(.69)" }} />
        </g>;
      })}
    </svg>
  );
}
