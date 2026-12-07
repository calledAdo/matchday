import { describe, expect, it } from "vitest";
import { deriveGwState, formatCountdown } from "./gw-state";

const base = { deadline: "2026-12-05T11:00:00Z", firstKickoff: "2026-12-05T12:30:00Z", estimatedEnd: "2026-12-06T18:25:00Z", dataChecked: false, finished: false };
const at = (iso: string, o: object = {}) => deriveGwState({ ...base, ...o, now: new Date(iso) });

describe("deriveGwState", () => {
  it("walks through the states", () => {
    expect(at("2026-12-04T00:00:00Z")).toBe("pre_deadline");
    expect(at("2026-12-05T11:30:00Z")).toBe("locked");
    expect(at("2026-12-05T13:00:00Z")).toBe("live");
    expect(at("2026-12-06T19:00:00Z")).toBe("settling");
    expect(at("2026-12-07T19:00:00Z", { dataChecked: true, finished: true })).toBe("settled");
  });
  it("data_checked wins", () => expect(at("2026-12-01T00:00:00Z", { dataChecked: true })).toBe("settled"));
});

describe("formatCountdown", () => {
  it("formats", () => {
    expect(formatCountdown(93_600_000)).toBe("1d 2h");
    expect(formatCountdown(3_900_000)).toBe("1h 5m");
    expect(formatCountdown(125_000)).toBe("2m 5s");
    expect(formatCountdown(-5)).toBe("now");
  });
});
