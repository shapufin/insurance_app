import { describe, expect, it } from "vitest";
import { formatBytes } from "./formatBytes";

describe("formatBytes", () => {
  it("keeps bytes whole and switches to binary units", () => {
    expect(formatBytes(512, "en")).toBe("512 B");
    expect(formatBytes(1024, "en")).toBe("1 KB");
    expect(formatBytes(1536, "en")).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 * 1024, "en")).toBe("5 MB");
  });

  it("uses the locale's decimal separator", () => {
    expect(formatBytes(1536, "sq")).toBe("1,5 KB");
  });

  it("returns an empty string for an unknown size", () => {
    expect(formatBytes(Number.NaN, "en")).toBe("");
    expect(formatBytes(-1, "en")).toBe("");
  });
});
