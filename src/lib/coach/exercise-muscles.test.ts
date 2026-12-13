import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { EXERCISE_MUSCLES } from "./exercise-muscles";
import { EXERCISE_CATALOG } from "./exercise-catalog";

describe("EXERCISE_MUSCLES", () => {
  const keys = Object.keys(EXERCISE_MUSCLES);

  it("only lists live catalogue exercises, each with at least one muscle", () => {
    const live = new Set(EXERCISE_CATALOG.map((e) => e.key));
    expect(keys.filter((key) => !live.has(key))).toEqual([]);
    for (const key of keys) expect(EXERCISE_MUSCLES[key].length).toBeGreaterThan(0);
  });

  it("only lists exercises with no position photo (the diagram replaces the photo)", () => {
    const withPhoto = keys.filter((key) => existsSync(path.join(process.cwd(), "public", "exercises", key, "0.jpg")));
    expect(withPhoto).toEqual([]);
  });
});
