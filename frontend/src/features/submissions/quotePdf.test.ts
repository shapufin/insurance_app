import { describe, expect, it } from "vitest";
import { quotePdfUrl } from "./quotePdf";

describe("quotePdfUrl", () => {
  it("carries the PDF locale", () => {
    expect(quotePdfUrl(7, "en")).toBe("/api/submissions/7/quote.pdf?locale=en");
  });

  it("adds the inline flag for an embedded preview", () => {
    expect(quotePdfUrl(7, "sq", true)).toBe("/api/submissions/7/quote.pdf?inline=1&locale=sq");
  });
});
