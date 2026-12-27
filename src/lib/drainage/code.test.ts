import { describe, expect, it } from "vitest";
import { authorityRecord, blankCode, determineCode, type CodeInput } from "./code";

const dc: CodeInput = {
  ...blankCode("dc"),
  scope: true,
  disturbance: "5000",
  impervious: "2500",
  compacted: "1000",
  bmp: "500",
  onSite: "1159.4",
  offSite: "1159.4",
  reference: "Test plan DC",
};
const ny: CodeInput = {
  ...blankCode("nyc"),
  scope: true,
  disturbance: "19000",
  newImpervious: "5000",
  contributing: "24000",
  impervious: "12000",
  group: "C",
  managed: "1500",
  reduced: "178.125",
  reference: "Test plan NYC",
};

describe("Documented volume determinations", () => {
  it("uses the DC cover coefficients, statutory gallons, total obligation and separate on-site floor", () => {
    const result = determineCode(dc);
    expect(result.status).toBe("meets");
    // (2500 + 500) * .95 + 1000 * .25 = 3100. Apply .1 foot and 7.48 gal/ft³.
    expect(result.checks[1].required).toBeCloseTo(2318.8);
    expect(determineCode({ ...dc, onSite: "1159.39", offSite: "3000" }).status).toBe("short");
    expect(determineCode({ ...dc, offSite: "1159.39" }).status).toBe("short");
    expect(determineCode({ ...dc, offSite: "" }).status).toBe("unknown");
    expect(determineCode({ ...dc, disturbance: "4999" }).status).toBe("below");
    const low = { ...dc, impervious: "2499" };
    expect(determineCode(low).status).toBe("unknown");
    expect(determineCode({ ...low, preNatural: "no" }).status).toBe("below");
    expect(determineCode({ ...low, preNatural: "yes" }).status).toBe("meets");
  });

  it("checks documented DC 24-hour peaks separately, including the conditional 100-year limit", () => {
    const q = { ...dc, peaks: true, twoBefore: "1", twoAfter: "1", fifteenBefore: "6", fifteenAfter: "5.98" };
    expect(determineCode(q).status).toBe("unknown");
    const five = { ...q, hundredApplies: "yes" as const, hundredBefore: "11", hundredAfter: "10" };
    expect(determineCode(five).checks).toHaveLength(5);
    expect(determineCode(five).status).toBe("meets");
    expect(determineCode({ ...five, hundredAfter: "" }).status).toBe("unknown");
    expect(determineCode({ ...five, hundredAfter: "11.01" }).status).toBe("short");
    expect(determineCode({ ...five, twoAfter: "1.01" }).status).toBe("short");
    expect(determineCode({ ...five, fifteenAfter: "6.01" }).status).toBe("short");
    expect(determineCode({ ...q, hundredApplies: "no" }).status).toBe("meets");
  });

  it("implements both NYC inclusive triggers, WQv and minimum RRv without guessing the soil group", () => {
    const result = determineCode(ny);
    expect(result.status).toBe("meets");
    expect(result.checks[0].required).toBeCloseTo(1500);
    expect(result.checks[1].required).toBeCloseTo(178.125);
    expect(determineCode({ ...ny, group: "A" }).status).toBe("short");
    expect(determineCode({ ...ny, group: "unknown" }).status).toBe("unknown");
    expect(determineCode({ ...ny, managed: "1499.99" }).status).toBe("short");
    expect(determineCode({ ...ny, newImpervious: "4999" }).status).toBe("below");
    expect(determineCode({ ...ny, disturbance: "20000", newImpervious: "0", group: "unknown", reduced: "0" }).status).toBe("meets");
    expect(determineCode({ ...ny, impervious: "25000" }).status).toBe("unknown");
    expect(determineCode({ ...ny, newImpervious: "12001" }).status).toBe("unknown");
  });

  it("never promotes an external decision into a passing numeric result", () => {
    const authority = {
      office: "Test authority",
      document: "A1",
      issued: "2026-01-01",
      through: "2026-12-31",
      conditions: "",
      matches: true,
      outcome: "conditional" as const,
    };
    expect(authorityRecord(authority, "2026-06-01")).toContain("incomplete");
    authority.conditions = "Recheck inlets";
    expect(authorityRecord(authority, "2026-06-01")).toContain("conditional approval");
    expect(authorityRecord(authority, "2027-01-01")).toContain("expired");
    expect(authorityRecord({ ...authority, matches: false }, "2026-06-01")).toContain("incomplete");
    expect(determineCode({ ...dc, authority, onSite: "0" }).status).toBe("short");
  });

  it("withholds conclusions for missing scope, sources, invalid or unsupported inputs", () => {
    for (const data of [dc, ny]) {
      for (const change of [{ scope: false }, { reference: " " }, { disturbance: "-1" }, { impervious: "NaN" }, { jurisdiction: "unknown" as const }])
        expect(determineCode({ ...data, ...change }).status).toBe("unknown");
    }
    const local = { ...blankCode("local"), target: "1000", managed: "950", scope: true, reference: "Test calculation" };
    expect(determineCode(local).status).toBe("unknown");
    expect(determineCode({ ...local, rule: "Example town §1 (2026)" }).status).toBe("short");
    expect(determineCode({ ...local, rule: "Example town §1 (2026)", managed: "1000" }).status).toBe("meets");
    expect(determineCode({ ...local, rule: "Example town §1 (2026)", target: "0.0000000001", managed: "0" }).status).toBe("short");
  });
});
