import { describe, expect, it } from "vitest";
import { formatDateTime, formatMoney } from "./format";

describe("admin language formatting", () => {
  const iso = "2026-12-08T09:05:00";

  it("writes dates with Albanian months by default and English months for en", () => {
    expect(formatDateTime(iso)).toBe("8 dhj 2026, 09:05");
    expect(formatDateTime(iso, "en")).toBe("8 Dec 2026, 09:05");
  });

  it("returns text that is not a date unchanged", () => {
    expect(formatDateTime("soon", "en")).toBe("soon");
  });

  it("formats money for the chosen language", () => {
    expect(formatMoney("1234.5", "EUR", "en")).toBe("€1,234.50");
    expect(formatMoney("1234.5", "EUR")).not.toBe("€1,234.50");
  });
});
