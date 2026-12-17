import { describe, expect, it } from "vitest";
import { appPathFromLink } from "./native-links";

describe("appPathFromLink", () => {
  it("turns an app link into an in-app page", () => {
    expect(appPathFromLink("myfitpod://health?fitbit=connected")).toBe("/health?fitbit=connected");
    expect(appPathFromLink("myfitpod://health")).toBe("/health");
    expect(appPathFromLink("myfitpod://coach/profile")).toBe("/coach/profile");
  });

  it("ignores other links", () => {
    expect(appPathFromLink("https://www.myfitpod.app/health")).toBeNull();
    expect(appPathFromLink("not a link")).toBeNull();
  });
});
