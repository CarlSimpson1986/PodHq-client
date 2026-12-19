import { describe, it, expect } from "vitest";
import { compareVersions, isOutdated, newestVersion, VERSION_BEFORE_REPORTING } from "./versions";

describe("app versions", () => {
  it("compares number by number, not as text", () => {
    expect(compareVersions("1.9.0", "1.10.0")).toBeLessThan(0);
    expect(compareVersions("2.0", "1.9.9")).toBeGreaterThan(0);
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
  });

  it("flags only a phone older than the live version", () => {
    expect(isOutdated("1.2.0", "1.3.0")).toBe(true);
    expect(isOutdated("1.3.0", "1.3.0")).toBe(false);
    // A test build ahead of the store.
    expect(isOutdated("1.4.0", "1.3.0")).toBe(false);
  });

  it("treats an app too old to report its version as outdated once a newer one is live", () => {
    expect(isOutdated(VERSION_BEFORE_REPORTING, "1.0")).toBe(false);
    expect(isOutdated(VERSION_BEFORE_REPORTING, "1.1")).toBe(true);
  });

  it("stays quiet when a version is missing or unreadable", () => {
    expect(isOutdated("1.2.0", null)).toBe(false);
    expect(isOutdated("", "1.3.0")).toBe(false);
    expect(isOutdated("1.2.0", "1.3.0-beta")).toBe(false);
  });

  it("picks the newest announced version", () => {
    expect(newestVersion(["1.9.0", "1.10.0", "1.2.0"])).toBe("1.10.0");
    expect(newestVersion([])).toBeNull();
  });
});
