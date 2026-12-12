import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { usePageTitle } from "@/hooks/use-page-title";
import { CaseShell, Choice, Evidence, EvidenceKey, Figure, FixtureMessage, Question, Slider, Sources, Step } from "@/components/demos/DemoKit";
import { useFixture } from "@/components/demos/useDemo";
import { RangeBars, TableView } from "@/components/demos/DemoCharts";
import { ParkingFieldBrief } from "@/components/demos/ParkingFieldBrief";
import { PARKING_FIELD_OPTIONS } from "@/lib/agri/parkingFieldBrief";
import { LotPlate } from "@/components/demos/LotPlate";
import { PARKING_FIXTURE_URL, type ParkingData } from "@/lib/agri/fixtures";
import { GI_PRACTICES, longTermCapture, NYC_FIRST_INCH_MM, retrofitCost, stormCapture, type GiAllocation } from "@/lib/agri/gi";
import { quantileSorted } from "@/lib/agri/spectral";
import { formatPercent, formatSig, formatUsd } from "@/lib/agri/format";

/** "range 51 % to 61 %", or a plain statement when the range collapses at display precision. */
function shareSpan(low: number, high: number, whenEqual: string): string {
  const lo = formatPercent(low);
  const hi = formatPercent(high);
  return lo === hi ? whenEqual : `range ${lo} to ${hi}`;
}

type PresetId = "edges" | "permeable" | "trees" | "all" | "custom";

interface Design {
  bio: number;
  bioRatio: number;
  permeable: number;
  trees: number;
}

const PRESETS: Record<Exclude<PresetId, "custom">, { label: string; detail: string; design: Design }> = {
  edges: { label: "Planted edges", detail: "Bioretention along the edges", design: { bio: PARKING_FIELD_OPTIONS[0].allocation.footprintShare, bioRatio: PARKING_FIELD_OPTIONS[0].allocation.loadingRatio, permeable: 0, trees: 0 } },
  permeable: { label: "Permeable stalls", detail: "Repave a third of the stalls", design: { bio: 0, bioRatio: 10, permeable: PARKING_FIELD_OPTIONS[1].allocation.footprintShare, trees: 0 } },
  trees: { label: "Trees and edges", detail: "A tree trench plus some bioretention", design: { bio: 0.04, bioRatio: 10, permeable: 0, trees: 0.03 } },
  all: { label: "All three", detail: "A mix of every practice", design: { bio: 0.05, bioRatio: 10, permeable: 0.2, trees: 0.02 } },
};

function allocationsFor(d: Design): GiAllocation[] {
  const out: GiAllocation[] = [];
  if (d.bio > 0) out.push({ practice: "bioretention", footprintShare: d.bio, loadingRatio: d.bioRatio });
  if (d.permeable > 0) out.push({ practice: "permeable", footprintShare: d.permeable, loadingRatio: PARKING_FIELD_OPTIONS[1].allocation.loadingRatio });
  if (d.trees > 0) out.push({ practice: "tree-trench", footprintShare: d.trees, loadingRatio: 6 });
  return out;
}

const ParkingLotDemo = () => {
  usePageTitle("Demonstration: a parking lot that soaks up rain");
  const state = useFixture<ParkingData>(PARKING_FIXTURE_URL);
  const [preset, setPreset] = useState<PresetId>("edges");
  const [design, setDesign] = useState<Design>(PRESETS.edges.design);
  const [stormId, setStormId] = useState<"typical" | "inch" | "heavy" | "max">("inch");

  const data = state.status === "ready" ? state.fixture.data : null;
  const rain = useMemo(() => (data ? data.rain.dailyMm.map((v) => v ?? 0) : []), [data]);
  const storms = useMemo(() => {
    const wet = rain.filter((v) => v >= 1).sort((a, b) => a - b);
    if (!wet.length) return null;
    return {
      typical: { label: "A typical rain day", mm: quantileSorted(wet, 0.5), detail: "median of days with 1 mm or more, 2015–2024" },
      inch: { label: "The first inch", mm: NYC_FIRST_INCH_MM, detail: "the depth New York’s 2010 Green Infrastructure Plan aims to manage" },
      heavy: { label: "A heavy day", mm: quantileSorted(wet, 0.95), detail: "95th percentile of rain days, 2015–2024" },
      max: { label: "The wettest day", mm: wet[wet.length - 1], detail: "largest daily total at Central Park, 2015–2024" },
    };
  }, [rain]);

  const allocations = allocationsFor(design);
  const area = data?.site.areaM2 ?? 0;
  const storm = storms?.[stormId];

  const results = useMemo(() => {
    if (!data || !storm) return null;
    const ev = (k: "low" | "central" | "high") => stormCapture(area, storm.mm, allocations, k);
    const lt = (k: "low" | "central" | "high") => longTermCapture(area, rain, allocations, k);
    const e = { low: ev("low"), central: ev("central"), high: ev("high") };
    const l = { low: lt("low"), central: lt("central"), high: lt("high") };
    const cost = retrofitCost(area, allocations);
    const years = l.central.years;
    const capturedPerYear = (k: "low" | "central" | "high") => (l[k].baselineRunoffM3 - l[k].retrofitRunoffM3) / years;
    const capacity = Number(data.site.osmTags.capacity ?? NaN);
    const m2PerSpace = Number.isFinite(capacity) && capacity > 0 ? area / capacity : NaN;
    const spacesLost = Number.isFinite(m2PerSpace) ? ((design.bio + design.trees) * area) / m2PerSpace : NaN;
    return {
      e,
      l,
      cost,
      perYear: { low: capturedPerYear("low"), central: capturedPerYear("central"), high: capturedPerYear("high") },
      costPerM3: {
        low: cost.total.low / Math.max(1e-9, capturedPerYear("high")),
        central: cost.total.central / Math.max(1e-9, capturedPerYear("central")),
        high: cost.total.high / Math.max(1e-9, capturedPerYear("low")),
      },
      spacesLost,
      capacity,
      warnings: e.central.warnings,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, storm, area, rain, design]);

  const update = (patch: Partial<Design>) => {
    setPreset("custom");
    setDesign((d) => ({ ...d, ...patch }));
  };

  const plate = data ? <LotPlate ring={data.site.ring} lat={data.site.centroid[1]} allocations={allocations} areaM2={area} /> : <FixtureMessage state={state} />;

  return (
    <CaseShell
      place="Flushing, Queens, New York City"
      title="Could this parking lot keep its rain out of the sewer?"
      lede={
        <>
        <p>
          {data ? data.site.name : "A municipal parking field"} is about {data ? formatSig(area, 2) : "2,700"} m² of asphalt. Almost every drop that lands on it runs off. Try replacing part of it with planted
          basins, permeable paving or trees, and see how much rain it could hold back, at what cost, and how sure we can be.
        </p>
        {results && <a className="field-brief-jump" href="#field-brief">Open the printable field brief ↓</a>}
        </>
      }
      plate={plate}
    >
      {!data || !storms || !results || !storm ? (
        <FixtureMessage state={state} />
      ) : (
        <>
          <ParkingFieldBrief areaM2={area} storm={storm} mappedCapacity={results.capacity} />
          <Step n={1} name="Understand">
            <Question ask="What’s the problem?">
              <p>
                Asphalt sheds rain within minutes. In much of New York the runoff flows into combined sewers, which overflow into rivers in heavy storms. Whether this particular lot drains to a combined sewer has
                not been checked here.
              </p>
              <dl className="demo-figures">
                <Figure label="Paved area" value={`${formatSig(area, 2)} m²`} detail="OpenStreetMap outline" kind="reference" />
                <Figure label={`Runoff from ${storm.label.toLowerCase()} today`} value={`${formatSig(results.e.central.baselineRunoffM3, 2)} m³`} detail={`${formatSig(storm.mm, 2)} mm of rain`} kind="model" />
                <Figure label="Rain days a year" value={formatSig(rain.filter((v) => v >= 1).length / results.l.central.years, 2)} detail="days with 1 mm or more, Central Park 2015–2024" kind="gauge" />
              </dl>
            </Question>
          </Step>

          <Step n={2} name="Transform">
            <Question ask="What can you change?">
              <Choice<PresetId>
                name="preset"
                legend="Start from a design"
                value={preset}
                onChange={(id) => {
                  setPreset(id);
                  if (id !== "custom") setDesign(PRESETS[id].design);
                }}
                options={[...Object.entries(PRESETS).map(([id, p]) => ({ id: id as PresetId, label: p.label, detail: p.detail })), { id: "custom", label: "Your own", detail: "Set by the sliders" }]}
              />
              <details className="demo-advanced" open>
                <summary>Adjust the design</summary>
                <Slider id="bio" label="Bioretention, share of the lot" value={design.bio} min={0} max={0.15} step={0.01} format={(v) => formatPercent(v)} onChange={(v) => update({ bio: v })} />
                <Slider
                  id="ratio"
                  label="Asphalt draining to each m² of bioretention"
                  value={design.bioRatio}
                  min={2}
                  max={15}
                  step={1}
                  format={(v) => `${v} m²`}
                  onChange={(v) => update({ bioRatio: v })}
                  hint="Design guides commonly cap this near 15:1 so basins don’t clog or flood."
                />
                <Slider id="perm" label="Permeable paving, share of the lot" value={design.permeable} min={0} max={0.5} step={0.05} format={(v) => formatPercent(v)} onChange={(v) => update({ permeable: v })} />
                <Slider id="trees" label="Tree trench, share of the lot" value={design.trees} min={0} max={0.06} step={0.01} format={(v) => formatPercent(v)} onChange={(v) => update({ trees: v })} />
              </details>
              <Choice<typeof stormId>
                name="storm"
                legend="Test it with"
                value={stormId}
                onChange={setStormId}
                options={(Object.keys(storms) as Array<keyof typeof storms>).map((id) => ({ id, label: `${storms[id].label}, ${formatSig(storms[id].mm, 2)} mm`, detail: storms[id].detail }))}
              />
              {results.warnings.map((w) => (
                <p key={w} className="demo-note">
                  {w}
                </p>
              ))}
            </Question>
          </Step>

          <Step n={3} name="Compare">
            <Question ask="What does the model estimate?">
              <RangeBars
                label={`Runoff to the sewer from ${storm.label.toLowerCase()}, today and with the retrofit`}
                axisLabel="m³ of runoff"
                rows={[
                  {
                    id: "today",
                    label: "Today",
                    low: results.e.central.baselineRunoffM3,
                    central: results.e.central.baselineRunoffM3,
                    high: results.e.central.baselineRunoffM3,
                    valueLabel: `${formatSig(results.e.central.baselineRunoffM3, 2)} m³`,
                  },
                  {
                    id: "after",
                    label: "With the retrofit",
                    low: results.e.high.retrofitRunoffM3,
                    central: results.e.central.retrofitRunoffM3,
                    high: results.e.low.retrofitRunoffM3,
                    valueLabel: `${formatSig(results.e.central.retrofitRunoffM3, 2)} m³`,
                    emphasis: true,
                  },
                ]}
              />
              <dl className="demo-figures">
                <Figure
                  label={`Kept out of the sewer, ${storm.label.toLowerCase()}`}
                  value={formatPercent(results.e.central.reductionShare)}
                  detail={shareSpan(results.e.low.reductionShare, results.e.high.reductionShare, "about the same under every storage assumption")}
                  kind="model"
                />
                <Figure
                  label="Kept out over a typical year"
                  value={formatPercent(results.l.central.captureShare)}
                  detail={`${shareSpan(results.l.low.captureShare, results.l.high.captureShare, "about the same under every storage assumption")}; replaying 2015–2024 day by day`}
                  kind="model"
                />
                <Figure
                  label="Construction cost"
                  value={allocations.length ? formatUsd(results.cost.total.central) : "–"}
                  detail={allocations.length ? `${formatUsd(results.cost.total.low)} to ${formatUsd(results.cost.total.high)} from published U.S. unit costs; not a quote` : "add a practice first"}
                  kind="assumption"
                />
                <Figure
                  label="Cost per m³ kept out each year"
                  value={allocations.length ? formatUsd(results.costPerM3.central) : "–"}
                  detail={allocations.length ? `${formatUsd(results.costPerM3.low)} to ${formatUsd(results.costPerM3.high)}; capital cost only` : "add a practice first"}
                  kind="model"
                />
                {Number.isFinite(results.spacesLost) && (
                  <Figure
                    label="Equivalent painted spaces, by area"
                    value={`about ${formatSig(results.spacesLost, 1)}`}
                    detail={`Based on ${results.capacity} mapped spaces; not a confirmed stall count or layout.`}
                    kind="assumption"
                  />
                )}
              </dl>
              <TableView
                caption="Retrofit results under low, central and high storage assumptions"
                head={["", "Low storage", "Central", "High storage"]}
                rows={[
                  ["Runoff after, this storm (m³)", ...(["low", "central", "high"] as const).map((k) => formatSig(results.e[k].retrofitRunoffM3, 2))],
                  ["Kept out, this storm", ...(["low", "central", "high"] as const).map((k) => formatPercent(results.e[k].reductionShare))],
                  ["Kept out, 2015–2024", ...(["low", "central", "high"] as const).map((k) => formatPercent(results.l[k].captureShare))],
                  ["Days a year with overflow", ...(["low", "central", "high"] as const).map((k) => formatSig(results.l[k].overflowDays / results.l[k].years, 2))],
                ]}
              />
            </Question>

            <Question ask="How reliable is this?">
              <ul className="demo-reliability">
                <li>
                  <Evidence kind="model" /> Runoff from asphalt is the most solid part: TR-55 curve number 98 gives nearly all rain as runoff, which matches how pavement behaves.
                </li>
                <li>
                  <Evidence kind="assumption" /> How much each practice holds comes from typical designs ({formatSig(GI_PRACTICES.bioretention.storageDepthM.low * 100, 2)}–{formatSig(GI_PRACTICES.bioretention.storageDepthM.high * 100, 2)} cm of
                  water for bioretention). The ranges above come from these assumptions.
                </li>
                <li>
                  <Evidence kind="assumption" /> Nobody has tested the soil under this lot. If it drains poorly, the basins empty slowly and the yearly figure falls.
                </li>
                <li>
                  <Evidence kind="gauge" /> Daily rain comes from Central Park, about 11 km away. Daily totals hide short downpours, so the yearly figure is an upper screen.
                </li>
                <li>
                  <Evidence kind="assumption" /> Costs are published ranges from other U.S. cities, converted from $/ft². Local bids can fall outside them.
                </li>
                <li>No built retrofit has been monitored to check these numbers.</li>
              </ul>
            </Question>

            <Question ask="What decision does this support?">
              <p>
                Whether this lot is worth a feasibility study, and which mix to study first. A study would add infiltration tests, a drainage survey and a check of the sewer it drains to. This screen cannot replace
                them.
              </p>
              <p>
                For a whole neighbourhood, open the <Link to="/">map workstation</Link> and draw your own area.
              </p>
            </Question>
          </Step>

          <EvidenceKey kinds={["gauge", "reference", "model", "assumption", "hypothetical"]} />
          <Sources
            provenance={state.status === "ready" ? state.fixture.provenance : undefined}
            extra={
              <>
                <h4>Methods</h4>
                <ul>
                  <li>Runoff: USDA TR-55 curve number method, CN 98 for impervious surfaces, initial abstraction 0.2S.</li>
                  <li>Capture: each practice stores water up to footprint × effective storage depth; inflow is rain on its footprint plus runoff from the asphalt draining to it; the rest overflows.</li>
                  <li>Year-round: a day-by-day replay of 2015–2024 where stored water drains over 48 hours (72 hours for tree trenches).</li>
                  <li>Spaces given up: footprint of bioretention and tree trenches divided by the lot’s area per mapped space.</li>
                </ul>
                <h4>Unit costs</h4>
                <ul>
                  {Object.values(GI_PRACTICES).flatMap((p) => p.costSources.map((s) => <li key={s}>{s}</li>))}
                </ul>
              </>
            }
          />
        </>
      )}
    </CaseShell>
  );
};

export default ParkingLotDemo;
