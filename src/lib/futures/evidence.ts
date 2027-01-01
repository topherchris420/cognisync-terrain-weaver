/**
 * The evidence ledger of the urban futures lab.
 *
 * Each claim is a sentence the lab leans on. Beneath it are the findings for
 * and against, what was assumed, and what nobody here knows. Its standing is
 * computed from those findings by `standingOf`, never typed in, after the
 * ATLAS rule that a verdict is computed and not voted.
 */
import type { FuturesBaseline } from "./types";
import type { PatternsFile } from "./patterns";
import { buildingsBelow, CURB_LANE_M, FUTURES, evaluate, ORDINARY_HIGH_TIDE_FT, type IndicatorId } from "./model";

/** Where a finding was observed: that decides how much weight it can carry here. */
export type Basis = "here" | "new-york" | "elsewhere" | "model" | "record";
export const BASIS: Record<Basis, string> = {
  here: "Counted or measured in this neighborhood",
  "new-york": "Measured in New York City",
  elsewhere: "Measured somewhere else",
  model: "A model or design study",
  record: "An official record or statement",
};

export type Stance = "for" | "against" | "limits";

export interface Finding {
  stance: Stance;
  basis: Basis;
  text: string;
  /** Publication ids, dataset source ids, or "lab" for something worked out by this code. */
  sources: string[];
}

export interface Claim {
  id: string;
  /** What the lab leans on, as a sentence that could be wrong. */
  statement: string;
  usedBy: IndicatorId[];
  findings: Finding[];
  assumptions: string[];
  unknown: string;
}

export type Standing = "supported" | "contradicted" | "unresolved";

export const STANDING: Record<Standing, { label: string; rule: string }> = {
  supported: { label: "Supported", rule: "Measured in New York or counted here, and nothing in the list goes against it." },
  contradicted: { label: "Contradicted", rule: "Something measured goes against it and nothing measured supports it." },
  unresolved: { label: "Unresolved", rule: "Findings point both ways, or the support comes from a model or from another place." },
};

const LOCAL: Basis[] = ["here", "new-york"];

/** The whole rule. Limits never change a standing; they are shown beside it. */
export function standingOf(findings: Finding[]): Standing {
  const has = (stance: Stance, bases: Basis[]) => findings.some((f) => f.stance === stance && bases.includes(f.basis));
  const measured: Basis[] = [...LOCAL, "elsewhere"];
  if (has("for", LOCAL) && !findings.some((f) => f.stance === "against")) return "supported";
  if (has("against", measured) && !has("for", measured)) return "contradicted";
  return "unresolved";
}

const pct = (part: number, whole: number) => `${Math.round((100 * part) / whole)}%`;
const group = (value: number) => Math.round(value).toLocaleString("en-US");

export function claimsFor(baseline: FuturesBaseline, patterns?: Pick<PatternsFile, "sameDay" | "facts">): Claim[] {
  const b = baseline;
  const check = b.sandyCheck;
  const inZone = check.both + check.recordOnly;
  const reach = b.access.cornersWithin400;
  const last = reach[reach.length - 1];
  const sponge = evaluate(b, FUTURES[0].plan(b), { rainIn: 1, sea: "ordinary" }).find((i) => i.id === "canopy")!;
  const firstFull = reach.findIndex((n) => n === last);
  const r = patterns?.sameDay.find((p) => p.a === "complaints" && p.b === "rain")?.r;
  return [
    {
      id: "planted-space",
      statement: "Mapped park land is a fair stand-in for planted ground.",
      usedBy: ["planted"],
      findings: [
        { stance: "for", basis: "here", text: `Park properties cover ${pct(b.green.parkM2, b.place.landAreaM2)} of the neighborhood's land, from the city's own map.`, sources: ["nyc-parks-properties"] },
        { stance: "against", basis: "record", text: "The same map draws property lines, not planting. Plazas, playgrounds and esplanades inside parks are often paved.", sources: ["nyc-parks-properties"] },
        { stance: "limits", basis: "record", text: `The city's tracker of green infrastructure lists ${b.green.trackedAssets === 0 ? "nothing" : `${b.green.trackedAssets} assets`} inside this boundary, so planted roofs that exist may be missing from today's figure.`, sources: ["nyc-dep-green-infrastructure"] },
      ],
      assumptions: ["Every planted roof or garden in a future is counted at its full area."],
      unknown: "How much of the park land is soil. A land-cover survey of the neighborhood would settle it.",
    },
    {
      id: "canopy-cools",
      statement: "More trees on these streets would make them cooler and healthier to be on.",
      usedBy: ["canopy"],
      findings: [
        { stance: "for", basis: "elsewhere", text: "In Madison, Wisconsin, summer days were cooler under canopy, most of all where trees covered more than 40% of a block.", sources: ["ziter-2019"] },
        { stance: "for", basis: "elsewhere", text: "In a randomised trial in Philadelphia, people near greened vacant lots reported feeling depressed 41.5% less often. A wider measure of poor mental health did not change clearly.", sources: ["south-2018"] },
        { stance: "against", basis: "model", text: "On roads with traffic, trees can slow the wind and raise pollution where people walk.", sources: ["vos-2013"] },
        { stance: "limits", basis: "here", text: `Canopy was ${b.green.canopyPct.toFixed(1)}% in ${b.green.canopySurveyYear}. Even the high end of the Sponge future reaches ${Math.round(sponge.high)}%, short of the 40% where cooling was strongest.`, sources: ["nyc-canopy-forecast", "lab"] },
      ],
      assumptions: ["One new tree every 8 to 12 meters of planted curb.", "A grown street tree shades 20 to 64 square meters, a crown 5 to 9 meters across."],
      unknown: "Whether the Madison result holds between towers that already shade the street, and how many young trees would survive here.",
    },
    {
      id: "rain-gardens-hold",
      statement: "Rain gardens and planted roofs keep storm water out of the sewers.",
      usedBy: ["rain-kept"],
      findings: [
        { stance: "for", basis: "new-york", text: "After rain gardens were built in three monitored areas, the share of rain reaching the sewer fell by 20 to 23% in storms under 1 inch.", sources: ["dep-2014"] },
        { stance: "for", basis: "new-york", text: "Three planted roofs kept 36%, 47% and 61% of the rain that fell on them while they were monitored.", sources: ["carson-2013"] },
        { stance: "for", basis: "new-york", text: "In storms of 1 inch or less, a planted roof the city monitored in 2012 typically kept 30 to 100% of the rain.", sources: ["dep-pilot"] },
        { stance: "against", basis: "new-york", text: "In one of those three areas, storms over 1 inch showed no evident reduction at all.", sources: ["dep-2014"] },
        { stance: "against", basis: "new-york", text: "In storms of 2 inches or more the same roofs kept only 21 to 34%. Big storms are the ones that flood streets.", sources: ["carson-2013"] },
      ],
      assumptions: [
        "Rain gardens are built to the city's standard depth and hold 43 centimeters of water at most.",
        "They catch water from streets and sidewalks only. Roof drains go straight to the sewer.",
        "The ground drains here as it did in Brooklyn and the Bronx. Much of this neighborhood sits close to harbor level, where water below ground may leave less room.",
        "Runoff from roofs and streets follows the curve-number method, which is least reliable for small storms.",
      ],
      unknown: "What the sewers under these streets can carry. Without that, less runoff cannot be turned into less flooding.",
    },
    {
      id: "ground-below-water",
      statement: "A building whose ground is lower than the harbor's peak gets water at its door.",
      usedBy: ["below-water"],
      findings: [
        { stance: "for", basis: "here", text: `Run against Hurricane Sandy, the rule marks ${check.both} of the ${inZone} buildings inside the mapped 2012 flood zone (${pct(check.both, inZone)}).`, sources: ["nyc-sandy-inundation", "nyc-building-footprints", "noaa-battery"] },
        { stance: "limits", basis: "here", text: `It also marks ${check.modelOnly} buildings the map leaves dry. The mapped zone was itself drawn with a terrain model, so the two are not fully independent.`, sources: ["nyc-sandy-inundation", "lab"] },
        { stance: "limits", basis: "model", text: "Waves are left out. A design study for this shore puts wave run-up as high as 26 feet by 2100, well over the still water used here.", sources: ["arcadis-2021"] },
        { stance: "limits", basis: "here", text: `${buildingsBelow(b, ORDINARY_HIGH_TIDE_FT)} buildings are recorded with ground below an ordinary high tide. Those are more likely piers or bad readings than places that flood every day.`, sources: ["nyc-building-footprints"] },
      ],
      assumptions: ["A storm like Sandy arrives on top of the average sea, which adds the whole rise to its peak.", "Ground height is the lowest recorded at each building, to the nearest foot."],
      unknown: "How water moves through basements, tunnels and vents, and how long it stays.",
    },
    {
      id: "gate-holds",
      statement: "A gate line that is high enough keeps the neighborhood dry.",
      usedBy: ["below-water"],
      findings: [
        { stance: "for", basis: "model", text: "A city design study for this shore sets the top of the wall at 21 feet for the 2050s and 23 feet for 2100.", sources: ["arcadis-2021"] },
        { stance: "against", basis: "model", text: "The same study found no room under the FDR Drive for a full-height line except along about 750 feet, and that flip-up gates there could reach only 19 feet, which it calls insufficient.", sources: ["arcadis-2021"] },
        { stance: "limits", basis: "record", text: "The memo is marked as a draft for internal review.", sources: ["arcadis-2021"] },
      ],
      assumptions: ["The line is unbroken, every opening is shut in time, and it continues past the neighborhood's ends."],
      unknown: "Where rain would go while the gates are shut, and what happens to the streets next door.",
    },
    {
      id: "white-roofs-cool",
      statement: "White and planted roofs stay cooler than dark ones.",
      usedBy: ["cooler-roof"],
      findings: [
        { stance: "for", basis: "new-york", text: "At the hottest part of the day in summer 2011, white membranes on two New York roofs averaged 42°F cooler than black ones beside them.", sources: ["gaffin-2012"] },
        { stance: "limits", basis: "new-york", text: "A roof painted white averaged 21°F cooler, and the paint lost about half its reflectance within two years.", sources: ["gaffin-2012"] },
        { stance: "limits", basis: "new-york", text: "These are roof surfaces, not the air people breathe on the sidewalk.", sources: ["gaffin-2012"] },
      ],
      assumptions: ["Any roof can be planted or painted. Load limits, equipment and roof decks are ignored."],
      unknown: "How many roofs here are already white. No record used in this lab says.",
    },
    {
      id: "step-free-reach",
      statement: "Rebuilding stations is enough to put every corner near a step-free one.",
      usedBy: ["step-free"],
      findings: [
        { stance: "against", basis: "here", text: `Today ${reach[0]} of ${b.access.corners} corners are within a 400 meter walk of a step-free station. With all ${reach.length - 1} others rebuilt it is ${last}. After the first ${firstFull}, no more come into reach.`, sources: ["mta-subway-stations", "nyc-street-centerline", "lab"] },
        { stance: "limits", basis: "here", text: `The other ${b.access.corners - last} corners are too far from any subway station. Only buses, shuttles or new entrances would change that.`, sources: ["lab"] },
        { stance: "limits", basis: "record", text: "The MTA has agreed to make 95% of stations accessible by 2055, so some of these may be rebuilt whatever anyone chooses here.", sources: ["mta-access"] },
      ],
      assumptions: ["A station is one point near its middle. Real entrances and elevators are not mapped here.", "Walking follows street lines. Hills, scaffolding and crossings without ramps are not subtracted."],
      unknown: "How often the elevators work. A station with a broken elevator is not step-free that day.",
    },
    {
      id: "ramp-screen",
      statement: "The city's ramp survey shows which corners work for a wheelchair.",
      usedBy: ["ramps"],
      findings: [
        { stance: "for", basis: "here", text: `Of ${group(b.access.ramps.measured)} ramps measured here, ${b.access.ramps.passesScreen} had both a slope of 1 in 12 or gentler and a sound warning surface.`, sources: ["nyc-pedestrian-ramps"] },
        { stance: "against", basis: "record", text: "The city says its measurements are not indicative of ADA compliance.", sources: ["nyc-pedestrian-ramps"] },
        { stance: "limits", basis: "record", text: `The survey ran from ${b.access.ramps.surveyedFrom.slice(0, 4)} to ${b.access.ramps.surveyedTo.slice(0, 4)}. Ramps rebuilt since then still count as they were.`, sources: ["nyc-pedestrian-ramps"] },
      ],
      assumptions: ["A rebuilt ramp passes both parts of the screen."],
      unknown: "Which corners people who use wheelchairs avoid, and why. Nobody was asked for this.",
    },
    {
      id: "retrofits-save",
      statement: "Deep retrofits cut an office building's energy by about a third.",
      usedBy: ["energy"],
      findings: [
        { stance: "for", basis: "here", text: "Two office towers in this neighborhood used 33% and 31% less energy after deep retrofits, by their own meters.", sources: ["aceee-2022"] },
        { stance: "for", basis: "elsewhere", text: "Across 18 large offices with meter readings before and after, the average saving was 37%.", sources: ["aceee-2022"] },
        { stance: "limits", basis: "elsewhere", text: "Those 18 were picked because they saved more than 25%. Projects that fell short are not in the average.", sources: ["aceee-2022"] },
        { stance: "against", basis: "elsewhere", text: "Across about 450 ordinary commercial projects the middle saving was 18%. For the 74 offices among them it was 23%.", sources: ["beca-1990"] },
        { stance: "against", basis: "new-york", text: "When New York required energy audits, office energy use fell by about 4.9%.", sources: ["kontokosta-2020"] },
      ],
      assumptions: ["Only disclosed offices are retrofitted. Housing and hotels stay as they are, because the evidence found was about offices.", "Buildings are used as much as they were in 2024."],
      unknown: "What small buildings use. Only buildings over 25,000 square feet must report.",
    },
    {
      id: "walking-room",
      statement: "Turning curb lane into sidewalk adds room to walk.",
      usedBy: ["walking"],
      findings: [
        { stance: "for", basis: "here", text: `The city maps ${group(b.streets.sidewalkM2 / 1000)},000 square meters of sidewalk here, and the curb lanes would add up to ${group((b.streets.curbLaneM * CURB_LANE_M) / 1000)},000 more.`, sources: ["nyc-planimetric-sidewalk", "nyc-street-centerline"] },
        { stance: "limits", basis: "record", text: "The map counts sidewalk under stairs, stands and scaffolding. It does not record the width left to walk in.", sources: ["nyc-planimetric-sidewalk"] },
      ],
      assumptions: [`A curb lane is ${CURB_LANE_M} meters (8 feet) wide.`],
      unknown: "Where the sidewalks are crowded today. No pedestrian counts are used.",
    },
    {
      id: "curb-is-shared",
      statement: "Every future is drawing on the same curb.",
      usedBy: ["curb-left"],
      findings: [
        { stance: "for", basis: "here", text: `The city's street file records ${(b.streets.curbLaneM / 1000).toFixed(0)} kilometers of curb lane here. A meter given to planting is not there for walking, loading or parking.`, sources: ["nyc-street-centerline"] },
        { stance: "limits", basis: "here", text: `${b.streets.curbLaneUnknownSegments} street segments have no lane count and are left out.`, sources: ["nyc-street-centerline"] },
      ],
      assumptions: ["Hydrants, bus stops, corners and driveways are treated like any other curb, which overstates what could be changed."],
      unknown: "Who uses the curb now. Deliveries, paratransit pickup and placard parking are not separated in the record.",
    },
    {
      id: "greening-benefits-residents",
      statement: "Greener streets benefit the people who already live here.",
      usedBy: [],
      findings: [
        { stance: "for", basis: "elsewhere", text: "The Philadelphia trial found better self-reported mental health near greened lots, strongest in poorer areas.", sources: ["south-2018"] },
        { stance: "against", basis: "elsewhere", text: "In 17 of 28 cities studied, greening in the 1990s and 2000s went with gentrification in the years that followed.", sources: ["anguelovski-2022"] },
        { stance: "against", basis: "new-york", text: "Homes closest to the High Line sold for about 35% more than others nearby after it opened.", sources: ["black-2020"] },
      ],
      assumptions: ["None. No future here includes rent, ownership or who stays."],
      unknown: "Who would be living here by the time a tree planted now casts real shade.",
    },
    {
      id: "complaints-measure-flooding",
      statement: "Street flooding complaints measure street flooding.",
      usedBy: [],
      findings: [
        { stance: "for", basis: "new-york", text: `Complaints rise on wet days${r === undefined ? "" : ` (same-day correlation ${r.toFixed(2)})`}.`, sources: ["futures-daily-series", "lab"] },
        ...(patterns
          ? [{ stance: "against" as const, basis: "new-york" as const, text: `They miss storm surge. On the day Hurricane Sandy's water peaked, all of Manhattan made ${patterns.facts.highestTide.complaints}. The most on any day was ${patterns.facts.mostComplaints.complaints}, in a rainstorm.`, sources: ["futures-daily-series"] }]
          : []),
        { stance: "against", basis: "new-york", text: "Complaints also follow the working week, and rain does not. People report less on weekends.", sources: ["futures-daily-series", "lab"] },
      ],
      assumptions: ["The daily count is for all of Manhattan. It is not published here for single streets or people."],
      unknown: "How many floods nobody reports.",
    },
  ];
}

/** Shown on the page beside the futures, so the list of indicators never reads as complete. */
export const NOT_MODELED: string[] = [
  "What any of it would cost, and who would pay",
  "Rent, ownership and who could stay",
  "What the sewers can carry",
  "Basements, tunnels and vents",
  "Waves and how fast water moves",
  "PATH trains, ferries and buses",
  "Upkeep, and what happens when it stops",
  "Years of construction",
  "The electric grid",
];
