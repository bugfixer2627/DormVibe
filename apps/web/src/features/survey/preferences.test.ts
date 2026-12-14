import { describe, expect, it } from "vitest";

import { defaultPreferences, readPreferences, roomDnaCode } from "./preferences";

describe("Room DNA from saved design preferences", () => {
  it("loads older profiles without inventing a spending range", () => {
    const preferences = readPreferences([
      { questionId: "vibe", optionId: "cozy" },
      { questionId: "palette", optionId: "warm" },
      { questionId: "lighting", optionId: "ambient" },
    ]);
    expect(preferences).toEqual({ ...defaultPreferences, vibe: "cozy", palette: "warm", lighting: "ambient" });
    expect(roomDnaCode(preferences)).toBe("COW");
  });

  it("recomputes Room DNA from explicit edits", () => {
    const preferences = readPreferences([
      { questionId: "vibe", optionId: "social" },
      { questionId: "density", optionId: "full" },
      { questionId: "palette", optionId: "cool" },
      { questionId: "budget", optionId: "high" },
    ]);
    expect(roomDnaCode(preferences)).toBe("SFCP");
  });

  it("uses supported defaults for obsolete option IDs", () => {
    const preferences = readPreferences([
      { questionId: "palette", optionId: "toString" },
      { questionId: "budget", optionId: "retired" },
    ]);
    expect(preferences).toEqual(defaultPreferences);
    expect(roomDnaCode(preferences)).toBe("CON");
  });
});
