import { describe, expect, it } from "vitest";
import { formatPercent, formatRange, formatSig, formatUsd, formatUsdRange, roundSig } from "./format";

describe("precision-aware formatting", () => {
  it("rounds to significant figures", () => {
    expect(roundSig(1284.37)).toBe(1300);
    expect(roundSig(0.04217)).toBe(0.042);
    expect(roundSig(-0.0071, 1)).toBe(-0.007);
    expect(formatSig(1284.37, 3)).toBe("1,280");
    expect(formatSig(NaN)).toBe("–");
  });

  it("prints ranges and collapses equal ends", () => {
    expect(formatRange({ low: 870, central: 1230, high: 1610 }, 2, "m³")).toBe("1,200 m³ (870–1,600)");
    expect(formatRange({ low: 0, central: 0, high: 0 })).toBe("0");
  });

  it("never prints 100 % for something short of it or 0 % for something above it", () => {
    expect(formatPercent(0.9996)).toBe("over 99 %");
    expect(formatPercent(0.004)).toBe("under 1 %");
    expect(formatPercent(0.4567)).toBe("46 %");
    expect(formatPercent(1)).toBe("100 %");
  });

  it("formats money without false cents", () => {
    expect(formatUsd(48231.5)).toBe("$48,000");
    expect(formatUsd(2_340_000)).toBe("$2.3 million");
    expect(formatUsdRange({ low: 31_200, central: 48_231, high: 97_000 })).toBe("$48,000 ($31,000–$97,000)");
  });
});
