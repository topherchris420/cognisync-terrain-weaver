import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DECISIONS, decisionProblem } from "./decisions";
import { claimsFor } from "./evidence";
import { draftReadings, questionsFor, tally, tellingApart } from "./hypotheses";
import type { PatternsFile } from "./patterns";
import { PUBLICATIONS } from "./publications";
import { emptyReview, isEmpty, loadReview, parseReview, saveReview, serializeReview, setNote, setReading } from "./review";
import { testBaseline } from "./testBaseline";

const patterns = JSON.parse(readFileSync(resolve(__dirname, "../../../public/data/futures/patterns.json"), "utf8")) as PatternsFile;
const questions = questionsFor(testBaseline(), patterns);
const q = questions[0];

describe("questions", () => {
  it("give each finding a drafted reading for every answer and a known source", () => {
    const cited = new Set([...Object.keys(PUBLICATIONS), ...claimsFor(testBaseline()).flatMap((c) => c.findings.flatMap((f) => f.sources))]);
    for (const question of questions) {
      for (const item of question.evidence) {
        expect(Object.keys(item.draft).sort()).toEqual(question.hypotheses.map((h) => h.id).sort());
        for (const id of item.sources) expect(cited.has(id), id).toBe(true);
      }
    }
  });
  it("leave no answer untouched by contrary evidence, so none is set up to win", () => {
    for (const question of questions) {
      const against = question.hypotheses.map((h) => tally(question, draftReadings(question), h.id).against);
      expect(against.filter((n) => n > 0).length, question.id).toBeGreaterThanOrEqual(2);
    }
  });
  it("count only findings that tell answers apart", () => {
    const same = { [q.evidence[0].id]: { rain: "fits", surge: "fits", tide: "fits" }, [q.evidence[1].id]: { rain: "fits", surge: "against", tide: "fits" }, [q.evidence[2].id]: { rain: "fits" } } as const;
    expect(tellingApart(q, same as never)).toEqual([q.evidence[1].id]);
    expect(tally(q, same as never, "rain")).toEqual({ fits: 3, against: 0, nothing: 0, unread: q.evidence.length - 3 });
  });
});

describe("a saved review", () => {
  const mine = setNote(setReading(emptyReview("sha256:a"), q.id, q.evidence[0].id, "rain", "against"), q.id, "Check the tide gauge.");

  it("comes back exactly, and says when the data has changed since", () => {
    expect(parseReview(serializeReview(mine), questions, "sha256:a")).toEqual({ ok: true, review: mine, olderData: false });
    expect(parseReview(serializeReview(mine), questions, "sha256:b")).toMatchObject({ ok: true, olderData: true });
  });
  it("is refused whole when anything in it is unknown", () => {
    const edit = (change: (body: never) => void) => {
      const body = JSON.parse(serializeReview(mine));
      change(body as never);
      return parseReview(JSON.stringify(body), questions, "sha256:a");
    };
    const bad = [
      parseReview("{", questions, "x"),
      parseReview("[]", questions, "x"),
      parseReview("null", questions, "x"),
      parseReview(" ".repeat(300_000), questions, "x"),
      edit((b: { schemaVersion: string }) => (b.schemaVersion = "futures-review/9")),
      edit((b: { readings: Record<string, unknown> }) => (b.readings.other = {})),
      edit((b: { readings: Record<string, Record<string, unknown>> }) => (b.readings[q.id][q.evidence[0].id] = { rain: "constructor" })),
      edit((b: { notes: Record<string, unknown> }) => (b.notes[q.id] = { html: "<b>" })),
    ];
    for (const result of bad) expect(result.ok).toBe(false);
  });
  it("survives a browser that will not store anything", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadReview(questions, "x", blocked)).toBeNull();
    expect(saveReview(mine, blocked)).toBe(false);
    expect(loadReview(questions, "x", { getItem: () => "{damaged" })).toBeNull();
  });
  it("knows when nothing has been said", () => {
    expect(isEmpty(emptyReview("x"))).toBe(true);
    expect(isEmpty(mine)).toBe(false);
    expect(isEmpty(setReading(setNote(mine, q.id, " "), q.id, q.evidence[0].id, "rain", null))).toBe(true);
  });
});

describe("decisions", () => {
  it("are valid as committed", () => {
    for (const d of DECISIONS) expect(decisionProblem(d), d.id).toBeNull();
  });
  it("can be closed only by their owner, with a date and a reason", () => {
    const closed = { ...DECISIONS[0], status: "yes", decidedBy: "Christopher", decidedOn: "2027-01-02", note: "Ready." };
    expect(decisionProblem(closed)).toBeNull();
    expect(decisionProblem({ ...closed, decidedBy: "Claude" })).toMatch(/Only Christopher/);
    expect(decisionProblem({ ...closed, decidedOn: "soon" })).toMatch(/date/);
    expect(decisionProblem({ ...closed, note: " " })).toMatch(/reason/);
    expect(decisionProblem({ ...closed, status: "approved" })).toMatch(/Status/);
    expect(decisionProblem({ ...DECISIONS.find((d) => d.status === "open")!, note: "maybe" })).toMatch(/open/);
  });
});
