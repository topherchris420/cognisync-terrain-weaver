import { describe, expect, it } from "vitest";
import { stormCapture } from "./gi";
import { PARKING_FIELD_OPTIONS, parkingFieldComparison } from "./parkingFieldBrief";

describe("Flushing field brief", () => {
  it.each([5, 25.4, 80])("uses the same %s mm storm for both scenarios and the existing model", (mm) => {
    const area = 2652;
    const { baseline, options } = parkingFieldComparison(area, mm);
    expect(baseline).toBe(stormCapture(area, mm, []).baselineRunoffM3);
    expect(options.map(({ id }) => id)).toEqual(["edges", "permeable"]);
    options.forEach((option, i) => {
      const inputs = [PARKING_FIELD_OPTIONS[i].allocation];
      expect(option.central).toBe(stormCapture(area, mm, inputs, "central").retrofitRunoffM3);
      expect(option.lower).toBe(stormCapture(area, mm, inputs, "high").retrofitRunoffM3);
      expect(option.upper).toBe(stormCapture(area, mm, inputs, "low").retrofitRunoffM3);
      expect(option.lower).toBeLessThanOrEqual(option.central);
      expect(option.central).toBeLessThanOrEqual(option.upper);
    });
  });
  it("treats touching ranges as indistinguishable", () => {
    expect(parkingFieldComparison(2652, 0).rangesOverlap).toBe(true);
  });
});
