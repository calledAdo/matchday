import { describe, expect, it } from "vitest";
import { buildQuestion, byteLength, truncateUtf8 } from "./question";

describe("truncateUtf8", () => {
  it("leaves short strings alone", () => expect(truncateUtf8("abc", 10)).toBe("abc"));
  it("never splits a code point and respects the limit", () => {
    const s = "Ünïcödé Fútbol Clüb 🔥🔥🔥";
    for (let max = 3; max < 30; max++) {
      const t = truncateUtf8(s, max);
      expect(byteLength(t)).toBeLessThanOrEqual(max);
      expect(t).not.toContain("�");
    }
  });
});

describe("buildQuestion", () => {
  it("keeps questions <= 64 bytes for long unicode names", () => {
    const names = [
      "Ñandú Fútbol Clüb de Zürich-Ålesund 🔥⚽🔥⚽🔥⚽",
      "日本語のとても長いチーム名前がここに入ります日本語のとても長いチーム名前",
      "😀".repeat(40),
      "Alice FC",
    ];
    for (const a of names) {
      for (const b of names) {
        const q = buildQuestion("GW14: {0} beats {1}?", [a, b]);
        expect(byteLength(q)).toBeLessThanOrEqual(64);
        expect(q.startsWith("GW14: ")).toBe(true);
        expect(q.endsWith("?")).toBe(true);
        expect(q).not.toContain("�");
      }
    }
  });
  it("does not truncate when it fits and gives the surplus to the longer name", () => {
    expect(buildQuestion("GW14: {0} beats {1}?", ["Alice FC", "Bob XI"])).toBe("GW14: Alice FC beats Bob XI?");
    const q = buildQuestion("GW14: {0} beats {1}?", ["A", "B".repeat(100)]);
    expect(q.startsWith("GW14: A beats B")).toBe(true);
    expect(byteLength(q)).toBeLessThanOrEqual(64);
  });
  it("strips newlines and control characters", () => {
    expect(buildQuestion("GW1: {0}?", ["a\nb\tc"])).toBe("GW1: a b c?");
  });
});
