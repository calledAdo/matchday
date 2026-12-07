import { describe, expect, it } from "vitest";
import { managerLivePoints } from "./live-points";

describe("managerLivePoints", () => {
  const live = new Map([[1, { total_points: 9, minutes: 90 }], [2, { total_points: 4, minutes: 60 }]]);
  it("applies multipliers, skips bench, subtracts hits", () => {
    expect(managerLivePoints([{ element: 1, multiplier: 2 }, { element: 2, multiplier: 1 }, { element: 3, multiplier: 0 }], live, 4)).toBe(18 + 4 - 4);
  });
  it("missing live rows count as 0", () => expect(managerLivePoints([{ element: 9, multiplier: 1 }], live, 0)).toBe(0));
});
