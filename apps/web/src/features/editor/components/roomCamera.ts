import { Vector3 } from "three";

export type CameraPreset = "perspective" | "top";
export const CAMERA_FOV = 45;

export function frameRoom(width: number, depth: number, height: number, aspect: number, preset: CameraPreset) {
  const direction = preset === "top" ? new Vector3(0, 1, .001) : new Vector3(1, 1.19, 1.35);
  direction.normalize();
  const right = new Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const vertical = Math.tan(CAMERA_FOV * Math.PI / 360);
  let fit = 0;
  for (const x of [-width / 2, width / 2]) {
    for (const y of [-height / 2, height / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        const corner = new Vector3(x, y, z);
        fit = Math.max(fit, corner.dot(direction) + 1.14 * Math.max(
          Math.abs(corner.dot(right)) / (vertical * aspect),
          Math.abs(corner.dot(up)) / vertical,
        ));
      }
    }
  }
  const target = new Vector3(0, height / 2, 0);
  const distance = fit + .12;
  return { position: direction.multiplyScalar(distance).add(target), target, distance };
}
