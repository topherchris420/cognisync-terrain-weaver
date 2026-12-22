import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildBrief, flushingSite, keptOut, REFERENCE_SCENARIO, type BriefSite, type FieldScenario } from "./parkingFieldBrief";
import { ownBriefSite, type LngLat } from "./siteBrief";
import { append, CHECKS, evidence, figures, flags, mergeSites, nextSteps, readiness, readRecord, readSitesFile, saveSite, sitesFile, siteStatus, type CheckId, type SiteEvent, type SiteRecord, type SiteState } from "./siteRecord";

const fixture = JSON.parse(readFileSync("public/data/demos/flushing-parking-field.json", "utf8"));
const queens: BriefSite = flushingSite(fixture);
const t = (n: number) => new Date(Date.UTC(2026, 11, 22, 9, n));
const square: LngLat[] = [[-74, 41.9], [-73.9994, 41.9], [-73.9994, 41.9004], [-74, 41.9004]];
const other = ownBriefSite({ corners: square, name: "Kingston lot", spaces: 40 }, { id: "USC00304424", name: "KINGSTON", distanceKm: 3, dailyMm: [5, 10, null, 40, 80] }, t(0));

const must = (r: ReturnType<typeof append>): SiteRecord => {
  if (!r.ok) throw new Error(r.problem);
  return r.record;
};
const saved = (site = queens, scenario: FieldScenario = REFERENCE_SCENARIO) => must(saveSite(site, scenario, "Ana Ruiz", t(0)));
const add = (record: SiteRecord, ...events: SiteEvent[]) => events.reduce((r, e, i) => must(append(r, e, t(i + 1))), record);
const stateOf = (record: SiteRecord): SiteState => {
  const read = readRecord(record);
  if (!read.ok) throw new Error(`${read.entry}: ${read.problem}`);
  return read.state;
};
const check = (id: CheckId, finding: "ok" | "issue" | "na" | "open" = "ok", note = "", count?: number): SiteEvent => ({ kind: "checked", by: "Ana Ruiz", check: id, finding, note, ...(count !== undefined && { count }) });
const wider = { ...REFERENCE_SCENARIO, edgesPct: 9 };
const propose: SiteEvent = { kind: "proposed", by: "Ana Ruiz", change: "c1", scenario: wider, reason: "The east edge has room." };
const sign = (role: "preparer" | "reviewer", by: string, alone?: boolean): SiteEvent => ({ kind: "signed", by, change: "c1", role, ...(alone && { alone }) });

describe("the log", () => {
  it("starts with the lot and scenario that were saved", () => {
    expect(stateOf(saved())).toMatchObject({ scenario: REFERENCE_SCENARIO, changes: [], checks: { stalls: { finding: "open" } } });
  });

  it("refuses to save a scenario that has no brief", () => {
    expect(saveSite(queens, { ...REFERENCE_SCENARIO, edgesPct: Number.NaN }, "Ana", t(0))).toMatchObject({ ok: false });
    expect(saveSite({ ...queens, areaM2: Number.NaN }, REFERENCE_SCENARIO, "Ana", t(0))).toMatchObject({ ok: false });
  });

  it("never alters the record it was given", () => {
    const record = saved();
    const before = JSON.stringify(record);
    add(record, check("stalls"));
    expect(JSON.stringify(record)).toBe(before);
  });

  // The draft hashed one timestamp and stored another, so nobody could check it.
  it("notices any entry changed after it was written", () => {
    const record = add(saved(), check("drains", "issue", "Inlet is blocked"), check("slope"));
    const edits: Array<(r: SiteRecord) => void> = [
      (r) => ((r.log[1].event as { note: string }).note = "Inlet is fine"),
      (r) => (r.log[1].at = t(30).toISOString()),
      (r) => ((r.log[0].event as { by: string }).by = "Someone else"),
      (r) => r.log.splice(1, 1),
      (r) => r.log.reverse(),
      (r) => (r.site.areaM2 *= 1.001),
      (r) => (r.log[2].prev = r.log[0].hash),
    ];
    for (const edit of edits) {
      const copy = JSON.parse(JSON.stringify(record)) as SiteRecord;
      edit(copy);
      expect(readRecord(copy), edit.toString()).toMatchObject({ ok: false });
      expect(append(copy, check("routes"), t(9))).toMatchObject({ ok: false, problem: expect.stringMatching(/changed outside the app/) });
    }
    expect(readRecord(record).ok).toBe(true);
  });

  it("survives being written to a file and read back", () => {
    const record = add(saved(other, { ...REFERENCE_SCENARIO, stormId: "own", ownIn: 5, ownBasis: "10-year" }), check("stalls", "ok", "", 38));
    const read = readSitesFile(sitesFile([record]));
    expect(read).toEqual({ ok: true, records: [record] });
  });
});

describe("what a visit can do next", () => {
  it("holds the soil check until drains and slope are settled", () => {
    const start = stateOf(saved());
    expect(readiness(start, "soil", "dry")).toEqual({ state: "blocked", blockers: ["Settle drains and slope first. A test spot has to be somewhere water can reach."] });
    expect(readiness(stateOf(add(saved(), check("drains"), check("slope", "na"))), "soil", "dry").state).toBe("ready");
    expect(readiness(stateOf(add(saved(), check("drains"), check("slope", "issue", "Ponds at the gate"))), "soil", "dry").blockers[0]).toMatch(/Settle slope first/);
  });

  it("rules out what snow hides, and says nothing about weather it was not given", () => {
    const s = stateOf(saved());
    expect(readiness(s, "stalls", "snow").blockers).toEqual(["Snow hides the striping."]);
    expect(readiness(s, "chargers", "snow").state).toBe("ready");
    expect(readiness(s, "stalls", null).state).toBe("ready");
  });

  it("reports a finished check as done rather than ready", () => {
    expect(readiness(stateOf(add(saved(), check("stalls"))), "stalls", "snow")).toEqual({ state: "done", blockers: [] });
  });

  it("names an unknown check instead of failing on it", () => {
    expect(() => readiness(stateOf(saved()), "crane" as CheckId, "dry")).toThrow(/no check called/);
  });

  it("offers work across lots under the same conditions, without logging the question", () => {
    const [a, b] = [add(saved(), check("drains", "issue", "Blocked")), saved(other)];
    const sites = [b, a].map((record) => ({ record, state: stateOf(record) }));
    const snow = nextSteps(sites, "snow");
    expect(snow.map((s) => [s.record.site.name, s.check.id])).toEqual([[a.site.name, "chargers"], [b.site.name, "chargers"]]);
    const rain = nextSteps(sites, "rain");
    expect(rain.slice(0, 3).map((s) => [s.record.site.name, s.check.id])).toEqual([[a.site.name, "slope"], [a.site.name, "stalls"], [a.site.name, "routes"]]);
    expect(rain[0].why).toMatch(/ponds/);
    expect(a.log).toHaveLength(2);
  });

  it("has no check that waits for itself", () => {
    const visit = (id: CheckId, path: CheckId[]): void => {
      expect(path).not.toContain(id);
      CHECKS.find((c) => c.id === id)!.after.forEach((next) => visit(next, [...path, id]));
    };
    CHECKS.forEach((c) => visit(c.id, []));
  });

  it("sums the visit up", () => {
    const of = (...events: SiteEvent[]) => siteStatus(stateOf(add(saved(), ...events)));
    expect(of()).toBe("to-visit");
    expect(of(check("stalls"))).toBe("started");
    expect(of(check("stalls", "issue", "Faded"))).toBe("held");
    expect(of(...CHECKS.map((c) => check(c.id)))).toBe("screened");
    expect(of(check("stalls"), check("stalls", "open"))).toBe("to-visit");
  });

  it("wants a reason with a problem and a real number with a count", () => {
    for (const bad of [check("stalls", "issue", "  "), check("stalls", "ok", "", 4.5), check("drains", "ok", "", 4), { ...check("stalls"), by: " " }]) expect(append(saved(), bad, t(1)).ok).toBe(false);
  });
});

describe("changing the agreed scenario", () => {
  // In the draft, an approved change was logged and the plan stayed as it was.
  it("changes on the second signature and not before", () => {
    const one = add(saved(), propose, sign("preparer", "Ana Ruiz"));
    expect(stateOf(one).scenario).toEqual(REFERENCE_SCENARIO);
    const both = stateOf(add(one, sign("reviewer", "Ben Cole")));
    expect(both.scenario).toEqual(wider);
    expect(both.changes[0]).toMatchObject({ status: "applied", from: REFERENCE_SCENARIO, to: wider, alone: false, signed: { preparer: { by: "Ana Ruiz" }, reviewer: { by: "Ben Cole" } } });
  });

  it("will not let one person be both unless they say they work alone", () => {
    const one = add(saved(), propose, sign("preparer", "Ana Ruiz"));
    expect(append(one, sign("reviewer", " ana  ruiz"), t(5))).toMatchObject({ ok: false, problem: expect.stringMatching(/somebody else/) });
    expect(stateOf(add(one, sign("reviewer", "Ana Ruiz", true))).changes[0]).toMatchObject({ status: "applied", alone: true });
  });

  it("refuses a change with no reason, no difference, no brief, or another still open", () => {
    const p = propose as Extract<SiteEvent, { kind: "proposed" }>;
    for (const bad of [{ ...p, reason: "" }, { ...p, scenario: REFERENCE_SCENARIO }, { ...p, scenario: { ...wider, permeablePct: 90 } }]) expect(append(saved(), bad, t(1)).ok).toBe(false);
    expect(append(add(saved(), propose), { ...p, change: "c2" }, t(5)).ok).toBe(false);
  });

  it("leaves the scenario alone when a change is withdrawn, and settles it for good", () => {
    const gone = add(saved(), propose, sign("preparer", "Ana Ruiz"), { kind: "withdrawn", by: "Ana Ruiz", change: "c1" });
    expect(stateOf(gone)).toMatchObject({ scenario: REFERENCE_SCENARIO, changes: [{ status: "withdrawn" }] });
    expect(append(gone, sign("reviewer", "Ben Cole"), t(8)).ok).toBe(false);
    expect(append(gone, { ...sign("reviewer", "Ben Cole"), change: "nope" } as SiteEvent, t(8)).ok).toBe(false);
  });
});

describe("comparing lots", () => {
  it.each(["edges", "permeable"] as const)("shows the same %s numbers as the lot’s own brief", (option) => {
    const storm = { stormId: "inch" };
    const f = figures(queens, wider, option, storm)!;
    const own = buildBrief(queens, { ...wider, ...storm });
    if (!own.ok) throw new Error();
    const o = own.brief.options.find((x) => x.id === option)!;
    expect(f).toMatchObject({ keptM3: keptOut(own.brief, o).central, costUsd: o.cost.central, usdPerM3: o.cost.central / keptOut(own.brief, o).central });
  });

  it("uses the shared storm, not the one the lot was saved with", () => {
    const heavy = { ...REFERENCE_SCENARIO, stormId: "own", ownIn: 6, ownBasis: "100-year" };
    expect(figures(queens, heavy, "edges", { stormId: "inch" })).toEqual(figures(queens, REFERENCE_SCENARIO, "edges", { stormId: "inch" }));
  });

  it("gives no figure, rather than zero, for a storm a lot has no record of", () => {
    expect(figures({ ...queens, rain: null }, REFERENCE_SCENARIO, "edges", { stormId: "max" })).toBeNull();
  });
});

describe("open questions", () => {
  const texts = (record: SiteRecord) => flags(record, stateOf(record)).map((f) => f.text);

  it("keeps conflicting counts in view until somebody counts, and then says what they found", () => {
    expect(texts(saved())).toContain("Parking counts disagree: 82 and 87.");
    expect(texts(add(saved(), check("stalls", "ok", "", 84)))).toContain("Counted 84 spaces. Records say 82 and 87.");
    expect(texts(add(saved(other), check("stalls", "ok", "", 40))).join()).not.toMatch(/spaces|count/i);
  });

  it("puts what the visit found ahead of what the records lack", () => {
    const list = flags(...(((r) => [r, stateOf(r)]) as (r: SiteRecord) => [SiteRecord, SiteState])(add(saved(other), check("drains", "issue", "No inlet found"))));
    expect(list[0]).toEqual({ from: "site", text: "Drains: No inlet found" });
    expect(list.map((f) => f.text)).toEqual(expect.arrayContaining(["No soil record.", "No lidar slope."]));
  });

  it("repeats the soil survey’s own words and depths", () => {
    const soil = [{ symbol: "Cx", name: "Churchville", share: 1, group: "C/D", drainage: "Somewhat poorly drained", waterTableCm: 15, bedrockCm: 90 }];
    expect(texts(saved({ ...other, soil }))).toEqual(
      expect.arrayContaining(["Mapped soil is hydrologic group C/D, which takes in water slowly.", "Seasonal water table on record as shallow as 0.5 ft.", "Bedrock on record as shallow as 3 ft."])
    );
  });
});

describe("what the numbers stand on", () => {
  const standing = (record: SiteRecord) => Object.fromEntries(evidence(record, stateOf(record)).map((e) => [e.id, e.standing]));

  it("tells published, entered, conflicting and missing apart", () => {
    expect(standing(saved())).toEqual({ outline: "published", rain: "published", count: "conflict", slope: "published", soil: "published", drains: "missing" });
    expect(standing(saved(other))).toEqual({ outline: "entered", rain: "published", count: "entered", slope: "missing", soil: "missing", drains: "missing" });
    expect(standing(saved({ ...other, counts: [], rain: null }))).toMatchObject({ count: "missing", rain: "missing" });
  });

  it("calls something checked only once the visit says so, and keeps the old records beside it", () => {
    const seen = add(saved(), check("stalls", "ok", "", 84), check("drains"), check("slope", "issue", "Falls the other way"));
    expect(standing(seen)).toMatchObject({ count: "checked", drains: "checked", slope: "conflict", soil: "published" });
    expect(evidence(seen, stateOf(seen)).find((e) => e.id === "count")!.text).toBe("84 counted on site. Records say 82 and 87.");
  });
});

describe("files from somebody else", () => {
  const file = (change: (r: SiteRecord) => void, base = saved(other)) => {
    const r = JSON.parse(JSON.stringify(base)) as SiteRecord;
    change(r);
    return sitesFile([r]);
  };

  it("takes nothing from a file it cannot trust", () => {
    const bad = [
      "",
      "null",
      "[]",
      '{"format":"mannahatta-sites","version":2,"sites":[]}',
      '{"format":"mannahatta-sites","version":1,"sites":[null]}',
      file((r) => ((r.log[0].event as { by: string }).by = "x")),
      file((r) => (r.id = "elsewhere")),
      file((r) => (r.site.areaM2 *= 10)),
      file((r) => (r.site.path = "//evil.example")),
      file((r) => r.site.records.push([{ text: "click", href: "javascript:alert(1)" }])),
      file((r) => ((r.log[0].event as { scenario: unknown }).scenario = { stormId: 4 })),
      file((r) => (r.log = [])),
    ];
    for (const raw of bad) expect(readSitesFile(raw), raw.slice(0, 80)).toMatchObject({ ok: false });
  });

  it("adds new lots, takes a longer history, and keeps its own when the two part", () => {
    const base = saved();
    const mine = add(base, check("stalls"));
    const theirs = add(base, check("drains"));
    expect(mergeSites([base], [saved(other)])).toMatchObject({ added: ["Kingston lot"], updated: [], apart: [] });
    expect(mergeSites([base], [mine])).toMatchObject({ records: [mine], updated: [queens.name] });
    expect(mergeSites([mine], [base])).toMatchObject({ records: [mine], updated: [], apart: [] });
    expect(mergeSites([mine], [theirs])).toMatchObject({ records: [mine], updated: [], apart: [queens.name] });
  });
});
