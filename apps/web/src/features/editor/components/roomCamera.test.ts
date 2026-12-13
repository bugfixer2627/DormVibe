import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA_FOV, type CameraPreset, frameRoom } from "./roomCamera";

describe("room framing", () => {
  const rooms = [[4.8, 4.6, 2.6], [1.7, 6.4, 2.2], [18, 2, 4], [2, 2, 6]] as const;
  const aspects = [.64, 1, 1.68, 2.05];
  const presets: CameraPreset[] = ["perspective", "top"];
  for (const [w, d, h] of rooms) {
    for (const preset of presets) {
      it(`${preset} keeps ${w} × ${d} × ${h} m within each viewport`, () => {
        for (const aspect of aspects) {
          const frame = frameRoom(w, d, h, aspect, preset);
          const camera = new PerspectiveCamera(CAMERA_FOV, aspect, .05, 250);
          camera.position.copy(frame.position);
          camera.lookAt(frame.target);
          camera.updateMatrixWorld();
          for (const x of [-w / 2, w / 2]) for (const y of [0, h]) for (const z of [-d / 2, d / 2]) {
            const point = new Vector3(x, y, z).project(camera);
            expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(.92);
            expect(Math.abs(point.z)).toBeLessThan(1);
          }
        }
      });
    }
  }

  it("returns the same framing when resetting the same preset", () => {
    const initial = frameRoom(4, 5, 2.8, 1.4, "perspective");
    const top = frameRoom(4, 5, 2.8, 1.4, "top");
    expect(top.position).not.toEqual(initial.position);
    expect(top.target).toEqual(initial.target);
    expect(frameRoom(4, 5, 2.8, 1.4, "perspective")).toEqual(initial);
  });
});
