/**
 * The review room: questions the evidence does not settle, each with
 * competing answers and the findings that bear on them. A finding that fits
 * every answer tells you nothing, so the room counts the ones that tell
 * answers apart. No AI runs here. `draft` is a reading written with AI
 * assistance from the cited sources; it stays hidden until a visitor asks.
 */
import type { FuturesBaseline } from "./types";
import { ORDINARY_HIGH_TIDE_FT, SEA_RISE_IN, SANDY_PEAK_FT } from "./model";
import type { PatternsFile } from "./patterns";

export type Reading = "fits" | "against" | "nothing";
export const READINGS: Record<Reading, { label: string; mark: string }> = {
  fits: { label: "Fits", mark: "+" },
  against: { label: "Goes against", mark: "−" },
  nothing: { label: "Says nothing", mark: "○" },
};

export interface Hypothesis {
  id: string;
  name: string;
  /** What you would expect to see if it were true. */
  expect: string;
}

export interface EvidenceItem {
  id: string;
  text: string;
  sources: string[];
  draft: Record<string, Reading>;
}

export interface Question {
  id: string;
  title: string;
  hypotheses: Hypothesis[];
  evidence: EvidenceItem[];
  /** The observation that would do most to separate the answers. */
  wouldSettle: string;
}

const draft = (ids: string[], marks: string): Record<string, Reading> =>
  Object.fromEntries(ids.map((id, i) => [id, marks[i] === "+" ? "fits" : marks[i] === "-" ? "against" : "nothing"]));

export function questionsFor(baseline: FuturesBaseline, patterns?: Pick<PatternsFile, "sameDay" | "facts">): Question[] {
  const zone = baseline.sandyCheck.both + baseline.sandyCheck.recordOnly;
  const r = (a: string, b: string) => patterns?.sameDay.find((p) => p.a === a && p.b === b)?.r.toFixed(2);
  const facts = patterns?.facts;
  const [rise50Low, rise50High] = SEA_RISE_IN["2050s"];
  const tide50 = [rise50Low, rise50High].map((inches) => (ORDINARY_HIGH_TIDE_FT + inches / 12).toFixed(1));
  const water = ["rain", "surge", "tide"];
  const retrofit = ["third", "less", "picked"];
  const benefit = ["residents", "owners", "few"];
  return [
    {
      id: "which-water",
      title: "Which water matters most here?",
      hypotheses: [
        { id: "rain", name: "Rain the sewers cannot take", expect: "Trouble follows heavy rain, far from the shore as well as near it." },
        { id: "surge", name: "The harbor in a storm", expect: "Trouble is rare, severe and worst on low ground by the water." },
        { id: "tide", name: "The everyday tide, creeping up", expect: "Trouble comes and goes with the two-week rhythm of the tide." },
      ],
      evidence: [
        { id: "sandy-zone", text: `Hurricane Sandy reached ${SANDY_PEAK_FT} feet, and its mapped flood zone holds ${zone} of ${baseline.buildings.withGround} buildings here.`, sources: ["noaa-battery", "nyc-sandy-inundation"], draft: draft(water, "0+0") },
        ...(facts
          ? [
              { id: "sandy-day", text: `On the day Sandy's water peaked, Central Park had ${facts.highestTide.rainIn} inches of rain and all of Manhattan made ${facts.highestTide.complaints} flooding complaints. The most on any day was ${facts.mostComplaints.complaints}.`, sources: ["futures-daily-series"], draft: draft(water, "-+0") },
              { id: "worst-days", text: `Of the ${facts.worst.days} days with the most complaints, ${facts.worst.rainOverInch} had over an inch of rain and ${facts.worst.tideOverFiveFt === 0 ? "none" : facts.worst.tideOverFiveFt} had a tide above 5 feet.`, sources: ["futures-daily-series"], draft: draft(water, "+--") },
            ]
          : []),
        { id: "complaints-rain", text: `Across Manhattan, flooding complaints move with the same day's rain${r("complaints", "rain") ? ` (correlation ${r("complaints", "rain")})` : ""} more than with the tide${r("complaints", "tide") ? ` (${r("complaints", "tide")})` : ""}.`, sources: ["futures-daily-series"], draft: draft(water, "+0-") },
        { id: "no-fortnight", text: "The tide rises and falls on a cycle of 14.8 days. Complaints show no such cycle.", sources: ["futures-daily-series"], draft: draft(water, "+0-") },
        { id: "low-spots", text: "Streets by the Seaport dip to about 5 feet, and the city's design study calls the area highly vulnerable to future daily tides.", sources: ["arcadis-2021"], draft: draft(water, "0++") },
        { id: "tide-2050s", text: `With ${rise50Low} to ${rise50High} inches of rise, an ordinary high tide in the 2050s reaches ${tide50[0]} to ${tide50[1]} feet.`, sources: ["npcc4", "noaa-battery"], draft: draft(water, "00-") },
      ],
      wouldSettle: "Water-level sensors on a few low streets, read alongside a rain gauge in the neighborhood.",
    },
    {
      id: "retrofits",
      title: "How much would office retrofits really save?",
      hypotheses: [
        { id: "third", name: "About a third", expect: "Meters show savings above 30% in most projects, not only the famous ones." },
        { id: "less", name: "Something, but far less", expect: "Typical metered savings are well under the promise." },
        { id: "picked", name: "It depends who was picked", expect: "Big savings appear where wasteful buildings or keen owners were chosen." },
      ],
      evidence: [
        { id: "eighteen", text: "Eighteen large offices with meters before and after saved 37% on average.", sources: ["aceee-2022"], draft: draft(retrofit, "+-+") },
        { id: "chosen", text: "Those 18 were selected because each had saved more than 25%.", sources: ["aceee-2022"], draft: draft(retrofit, "-0+") },
        { id: "two-towers", text: "Two towers in this neighborhood saved 33% and 31%.", sources: ["aceee-2022"], draft: draft(retrofit, "+-0") },
        { id: "ordinary", text: "Across about 450 ordinary projects the middle saving was 18%; among 74 offices it was 23%.", sources: ["beca-1990"], draft: draft(retrofit, "-++") },
        { id: "audits", text: "Required energy audits in New York went with a 4.9% drop in office energy use.", sources: ["kontokosta-2020"], draft: draft(retrofit, "0+0") },
        { id: "homes", text: "In a program for homes in Michigan, savings came in far below what engineers had projected.", sources: ["fowlie-2018"], draft: draft(retrofit, "-+0") },
      ],
      wouldSettle: "Meter readings from every building that started a retrofit, including the ones that stopped.",
    },
    {
      id: "who-benefits",
      title: "Who would benefit from greener streets?",
      hypotheses: [
        { id: "residents", name: "People who live here now", expect: "Health and comfort improve, and the same people are still here to feel it." },
        { id: "owners", name: "Owners, and people who arrive later", expect: "Prices rise near the planting and the population changes." },
        { id: "few", name: "Hardly anyone notices", expect: "Shade, air and temperature barely change between tall buildings." },
      ],
      evidence: [
        { id: "trial", text: "In a randomised trial in Philadelphia, people near greened lots felt depressed less often.", sources: ["south-2018"], draft: draft(benefit, "+0-") },
        { id: "cities", text: "In 17 of 28 cities, greening went with later gentrification. In 11 it did not.", sources: ["anguelovski-2022"], draft: draft(benefit, "-+0") },
        { id: "high-line", text: "Homes closest to the High Line gained about 35% in value over others nearby.", sources: ["black-2020"], draft: draft(benefit, "0+-") },
        { id: "forty", text: `Cooling was strongest above 40% canopy. This neighborhood has ${baseline.green.canopyPct.toFixed(1)}%.`, sources: ["ziter-2019", "nyc-canopy-forecast"], draft: draft(benefit, "-0+") },
        { id: "trapped-air", text: "On streets with traffic, trees can hold dirty air in place.", sources: ["vos-2013"], draft: draft(benefit, "-0+") },
      ],
      wouldSettle: "Asking residents, and following rents and moves on planted and unplanted blocks for ten years.",
    },
  ];
}

export type QuestionReadings = Record<string, Record<string, Reading>>;

export interface Tally {
  fits: number;
  against: number;
  nothing: number;
  unread: number;
}

/** Counts for one answer. Not a score: three weak findings do not outweigh one strong one. */
export function tally(question: Question, readings: QuestionReadings, hypothesisId: string): Tally {
  const out: Tally = { fits: 0, against: 0, nothing: 0, unread: 0 };
  for (const item of question.evidence) out[readings[item.id]?.[hypothesisId] ?? "unread"] += 1;
  return out;
}

/** Findings read differently for at least two answers. Only these can tell the answers apart. */
export function tellingApart(question: Question, readings: QuestionReadings): string[] {
  return question.evidence
    .filter((item) => {
      const marks = question.hypotheses.map((h) => readings[item.id]?.[h.id]);
      return marks.every(Boolean) && new Set(marks).size > 1;
    })
    .map((item) => item.id);
}

export const draftReadings = (question: Question): QuestionReadings => Object.fromEntries(question.evidence.map((item) => [item.id, item.draft]));
