import { useMemo, useState } from "react";
import { usePageTitle } from "@/hooks/use-page-title";
import { CaseShell, Choice, Evidence, EvidenceKey, Figure, FixtureMessage, Question, Sources, Step } from "@/components/demos/DemoKit";
import { useFixture } from "@/components/demos/useDemo";
import { RangeBars, SeasonChart, SoilWaterChart, TableView, type BandPoint } from "@/components/demos/DemoCharts";
import { VineyardPlate, type PlateLayer } from "@/components/demos/VineyardPlate";
import { rampCss, rampDomain } from "@/components/demos/ramps";
import { dailyWeather, indexSeries, VINEYARD_FIXTURE_URL, type VineyardData } from "@/lib/agri/fixtures";
import { climatologyAt, evaluateRules, type FieldAlert } from "@/lib/agri/seasonal";
import { relativeErosion, ROW_PRACTICES, supportPractice, VINEYARD_MANAGEMENT, type PracticeOption } from "@/lib/agri/erosion";
import {
  CLAY_LOAM_TAW_MM_PER_M,
  DEFICIT_SHARE_OF_ETC,
  FAO56_WINE_GRAPE_DEPLETION_P,
  FAO56_WINE_GRAPES,
  IRRIGATION_STRATEGIES,
  VINE_ROOT_DEPTH_M,
  VINEYARD_RUNOFF_CN_HSG_C,
  waterScenarios,
  type IrrigationStrategy,
  type WaterBalance,
} from "@/lib/agri/water";
import { formatPercent, formatSig } from "@/lib/agri/format";
import { INDEX_META } from "@/lib/agri/spectral";

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** What the rainfed water balance says about the days an alert covers. A model check, not a diagnosis. */
function waterDuringAlert(alert: FieldAlert, rainfed: WaterBalance): string {
  const span = rainfed.days.filter((d) => d.date >= alert.start && d.date <= alert.end);
  if (!span.length) return "The water balance does not cover these dates.";
  const short = span.filter((d) => d.ks < 1).length;
  if (short === 0)
    return "In the central water-balance scenario the rainfed root zone still held easily available water throughout this dip, so a water shortage is a weaker explanation here than for a dry spell. This is a model check, not a diagnosis.";
  return `In the central water-balance scenario rainfed vines were short of easily available water on ${short} of the ${span.length} days of this dip, so water stress is one plausible explanation among those listed. This is a model check, not a diagnosis.`;
}

function AlertCard({ alert, waterNote }: { alert: FieldAlert; waterNote?: string }) {
  return (
    <article className="demo-alert" aria-label={alert.title}>
      <h4>{alert.title}</h4>
      <p>{alert.headline}</p>
      <div className="demo-alert-grid">
        <div>
          <h5>Possible causes</h5>
          <ul>
            {alert.possibleCauses.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <div>
          <h5>What the satellite cannot tell</h5>
          <p>{alert.cannotTell}</p>
          <h5>What to do next</h5>
          <p>{alert.suggestedAction}</p>
        </div>
      </div>
      {waterNote && (
        <p className="demo-alert-water">
          <Evidence kind="model" /> {waterNote}
        </p>
      )}
      <p className="demo-alert-confidence">
        Confidence: <strong>{alert.confidence}</strong>. {alert.confidenceReasons.join(" ")}
      </p>
    </article>
  );
}

const VineyardDemo = () => {
  usePageTitle("Demonstration: a Kakheti vineyard through the season");
  const state = useFixture<VineyardData>(VINEYARD_FIXTURE_URL);
  const data = state.status === "ready" ? state.fixture.data : null;

  const [index, setIndex] = useState<"ndvi" | "ndmi">("ndvi");
  const [year, setYear] = useState<number | null>(null);
  const [layer, setLayer] = useState<"rgb" | "map">("rgb");
  const [management, setManagement] = useState(VINEYARD_MANAGEMENT[0].id);
  const [rows, setRows] = useState<PracticeOption["id"]>("downslope");
  const [strategy, setStrategy] = useState<IrrigationStrategy["id"]>("deficit");

  const series = useMemo(() => (data ? { ndvi: indexSeries(data.scenes, "ndvi"), ndmi: indexSeries(data.scenes, "ndmi") } : null), [data]);
  const alerts = useMemo(() => (series ? evaluateRules(series) : []), [series]);
  const years = useMemo(() => (series ? [...new Set(series.ndvi.map((o) => Number(o.date.slice(0, 4))))].sort() : []), [series]);
  const alertSeasons = new Set(alerts.map((a) => a.start.slice(0, 4)));
  const shownYear = year ?? (alerts.length ? Number(alerts[alerts.length - 1].start.slice(0, 4)) : years[years.length - 1]);

  const band: BandPoint[] = useMemo(() => {
    if (!series) return [];
    const out: BandPoint[] = [];
    for (let doy = 60; doy <= 334; doy += 4) {
      const c = climatologyAt(series[index], doy, shownYear);
      if (c) out.push({ doy, p10: c.p10, median: c.median, p90: c.p90 });
    }
    return out;
  }, [series, index, shownYear]);

  const weather = useMemo(() => (data ? dailyWeather(data.weather) : []), [data]);
  const ratio = data?.weather.rainCheck.ratio ?? 1;
  const water = useMemo(
    () =>
      weather.length
        ? waterScenarios(weather, shownYear, {
            tawPerMetreMm: CLAY_LOAM_TAW_MM_PER_M,
            rootDepthM: VINE_ROOT_DEPTH_M,
            rainScale: { low: 1, high: 1 / ratio },
            strategy,
            runoffCn: VINEYARD_RUNOFF_CN_HSG_C,
          })
        : null,
    [weather, shownYear, ratio, strategy]
  );

  if (!data || !series || !water || !water.central.days.length) {
    return (
      <CaseShell place="Kakheti, Georgia" title="Is this vineyard behaving normally this season?" lede={<p>Loading eight seasons of satellite observations…</p>} plate={<FixtureMessage state={state} />}>
        <FixtureMessage state={state} />
      </CaseShell>
    );
  }

  const mapIndex = Math.max(
    0,
    data.maps.findIndex((m) => m.date.startsWith(String(shownYear)))
  );
  const plateLayer: PlateLayer = layer === "rgb" ? { kind: "rgb" } : { kind: index, mapIndex };
  const yearAlerts = alerts.filter((a) => a.start.startsWith(String(shownYear)) && a.index === index);
  const points = series[index].filter((o) => o.date.startsWith(String(shownYear))).map((o) => ({ date: o.date, value: o.median, clearFraction: o.clearFraction }));
  const measured = data.scenes.filter((s) => s.ndvi).length;

  // Erosion: relative to a bare, tilled inter-row with rows up and down the slope.
  const slope = data.terrain.slopePct.median;
  const tilled = VINEYARD_MANAGEMENT.find((m) => m.id === "tilled")!;
  const baseline = { ls: 1, c: tilled.c, p: supportPractice("downslope", slope) };
  const p = supportPractice(rows, slope);
  const erosionRows = VINEYARD_MANAGEMENT.map((m) => {
    const r = relativeErosion({ ls: 1, c: m.c, p }, baseline);
    return { id: m.id, label: m.label, low: r.low, central: r.ratio, high: r.high, valueLabel: `${formatSig(r.ratio * 100, 2)} %`, emphasis: m.id === management };
  });
  const chosen = erosionRows.find((r) => r.id === management)!;

  // Water: a daily root-zone balance in three bracketing scenarios.
  const strat = IRRIGATION_STRATEGIES.find((s) => s.id === strategy)!;
  const area = data.site.areaHa;
  const { central, wettest, driest, rainfed } = water;
  const rainLow = driest.precipMm;
  const rainHigh = wettest.precipMm;
  const lost = [wettest, central, driest].map((b) => b.runoffMm + b.drainageMm);
  const lostShare = (central.runoffMm + central.drainageMm) / Math.max(1, central.precipMm);
  const irrigation = { low: wettest.irrigationMm, central: central.irrigationMm, high: driest.irrigationMm };
  const coverage = central.days.length;
  const seasonLength = FAO56_WINE_GRAPES.stages.reduce((a, b) => a + b, 0);
  const shortFrom = rainfed.central.firstStressDate;
  const shortDetail = (() => {
    const dry = rainfed.driest.firstStressDate;
    const wet = rainfed.wettest.firstStressDate;
    const tail = `${rainfed.central.stressDays} short days in the central case`;
    if (!dry) return "in none of the scenarios";
    if (!shortFrom) return `from ${fmtDay(dry)} in the driest scenario; ${tail}`;
    return `${fmtDay(dry)} in the driest scenario, ${wet ? fmtDay(wet) : "never"} in the wettest; ${tail}`;
  })();
  const soilDays = rainfed.central.days.map((d, i) => ({
    date: d.date,
    rainfed: rainfed.central.tawMm - d.depletionMm,
    managed: strategy === "rainfed" ? null : central.tawMm - central.days[i].depletionMm,
    rainMm: d.precipMm,
    irrigationMm: strategy === "rainfed" ? 0 : central.days[i].irrigationMm,
  }));

  const plate = (
    <>
      <VineyardPlate data={data} layer={plateLayer} />
      <div className="demo-plate-controls">
        <Choice<"rgb" | "map">
          name="layer"
          legend="Show"
          value={layer}
          onChange={setLayer}
          options={[
            { id: "rgb", label: "True colour" },
            { id: "map", label: `${index.toUpperCase()}, mid-July ${shownYear}` },
          ]}
        />
        {layer === "map" && (
          <div className="demo-ramp">
            <span style={{ background: rampCss(index) }} aria-hidden="true" />
            <div>
              <span>{rampDomain(index)[0]}</span>
              <span>{index === "ndvi" ? "more green canopy" : "more canopy water"}</span>
              <span>{rampDomain(index)[1]}</span>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <CaseShell
      place="Near Tsinandali, Kakheti, Georgia"
      title="Is this vineyard behaving normally this season?"
      lede={
        <p>
          A {formatSig(area, 2)} ha block mapped as vineyard in OpenStreetMap, seen by Sentinel-2 {measured} times between 2019 and 2026. Compare any season with the field’s own history, see what an alert would
          say and what it could not know, then try changes to the inter-rows and to irrigation.
        </p>
      }
      plate={plate}
    >
      <Step n={1} name="Understand">
        <Question ask="What’s the problem?">
          <p>
            Nobody can walk every row of {formatSig(area, 2)} ha every week. The satellite passes every few days, but its signal moves with the weather, the canopy and the grass between the rows. The question is
            when a change is unusual enough to justify a walk, and how slope and soil shape this block’s water and erosion risk.
          </p>
          <dl className="demo-figures">
            <Figure label="Slope" value={`${formatSig(slope, 2)} %`} detail={`typical; steepest tenth above ${formatSig(data.terrain.slopePct.p90, 2)} %; faces ${data.terrain.aspectLabel}`} kind="reference" />
            <Figure label="Topsoil" value={data.soil.textureClass} detail={`SoilGrids prediction, ${formatSig(data.soil.texturePct.clay, 2)} % clay`} kind="reference" />
            <Figure label="Elevation" value={`${formatSig(data.terrain.elevationM.median, 3)} m`} detail="SRTM" kind="reference" />
          </dl>
          <div className="demo-toolbar">
            <Choice<"ndvi" | "ndmi">
              name="index"
              legend="Signal"
              value={index}
              onChange={setIndex}
              options={[
                { id: "ndvi", label: "Green canopy (NDVI)" },
                { id: "ndmi", label: "Canopy water (NDMI)" },
              ]}
            />
            <label className="demo-select">
              <span>Season</span>
              <select value={shownYear} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                    {alertSeasons.has(String(y)) ? " (alert)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SeasonChart
            label={`Field-median ${index.toUpperCase()} in ${shownYear} against the range seen in the other years`}
            points={points}
            band={band}
            alerts={yearAlerts}
            yDomain={index === "ndvi" ? [0, 1] : [-0.3, 0.5]}
          />
          <p className="demo-chart-key">
            <span className="demo-key-dot" aria-hidden="true" /> {shownYear}, field median of clear pixels (hollow: partly cloudy)
            <span className="demo-key-band" aria-hidden="true" /> 10th–90th percentile in the other seasons
            {yearAlerts.length > 0 && (
              <>
                <span className="demo-key-alert" aria-hidden="true" /> alert
              </>
            )}
          </p>
          <p className="demo-note">
            <Evidence kind="satellite" /> {INDEX_META[index].label} shows {lowerFirst(INDEX_META[index].indicates)} It cannot show {lowerFirst(INDEX_META[index].doesNotIndicate)}
          </p>
          {yearAlerts.length ? (
            yearAlerts.map((a) => <AlertCard key={a.rule + a.start} alert={a} waterNote={waterDuringAlert(a, rainfed.central)} />)
          ) : (
            <p className="demo-quiet">No alert fired on {index.toUpperCase()} in {shownYear}: no two clear observations in a row fell below this field’s usual range.</p>
          )}
          <p className="demo-note">
            On this field the rule fired in {alertSeasons.size} of {years.length} seasons ({[...alertSeasons].join(", ")}). Without field records nobody can say which of those were real problems. An alert this
            frequent would need calibrating with the grower before anyone relied on it. A young vineyard filling out, or a change in how the inter-rows are managed, would also move the field’s own baseline.
          </p>
        </Question>
      </Step>

      <Step n={2} name="Transform">
        <Question ask="What can you change?">
          <Choice<string>
            name="management"
            legend="Between the rows"
            value={management}
            onChange={setManagement}
            options={VINEYARD_MANAGEMENT.map((m) => ({ id: m.id, label: m.label }))}
          />
          <Choice<PracticeOption["id"]> name="rows" legend="Row direction" value={rows} onChange={setRows} options={ROW_PRACTICES.map((r) => ({ id: r.id, label: r.label }))} />
          <Choice<IrrigationStrategy["id"]>
            name="irrigation"
            legend="Irrigation"
            value={strategy}
            onChange={setStrategy}
            options={IRRIGATION_STRATEGIES.map((s) => ({ id: s.id, label: s.label, detail: s.description }))}
          />
        </Question>
      </Step>

      <Step n={3} name="Compare">
        <Question ask="What does the model estimate?">
          <h4 className="demo-subhead">Soil loss compared with bare, tilled rows running downhill</h4>
          <RangeBars
            label="Soil loss for each inter-row choice relative to bare tilled rows running downhill"
            axisLabel="relative soil loss"
            rows={erosionRows.map((r) => ({ ...r, label: r.label }))}
            reference={{ value: 1, label: "bare, tilled, downhill = 1" }}
            max={Math.max(1.6, ...erosionRows.map((r) => r.high))}
          />
          {management === "tilled" && rows === "downslope" ? (
            <p>
              <strong>Bare, tilled rows running downhill</strong> are the reference case: every other choice is shown as a share of their soil loss. Pick a cover or a row direction above to compare.{" "}
              <Evidence kind="model" />
            </p>
          ) : (
            <p>
              <strong>{VINEYARD_MANAGEMENT.find((m) => m.id === management)!.label}</strong> with {ROW_PRACTICES.find((r) => r.id === rows)!.label.toLowerCase()}: about{" "}
              <strong>{formatSig(chosen.central * 100, 2)} %</strong> of the soil loss of bare, tilled rows running downhill (plausible range {formatSig(chosen.low * 100, 2)}–{formatSig(chosen.high * 100, 2)} %).{" "}
              <Evidence kind="model" />
            </p>
          )}

          <h4 className="demo-subhead">Soil water through the {shownYear} season, from 1 April</h4>
          <SoilWaterChart
            days={soilDays}
            tawMm={central.tawMm}
            thresholdMm={central.tawMm - central.rawMm}
            managedLabel={strat.label}
            label={`Water the vines can use in the root zone through ${shownYear}, rainfed${strategy === "rainfed" ? "" : ` and with ${strat.label.toLowerCase()} irrigation`}, central scenario`}
          />
          <p className="demo-chart-key">
            Central scenario: {formatSig(central.tawMm, 3)} mm of usable water in a {formatSig(VINE_ROOT_DEPTH_M.central, 2)} m root zone, gauge-corrected rain halfway. Rain the soil cannot hold drains away, so
            a wet spring does not water the vines in August.
          </p>
          <dl className="demo-figures">
            <Figure label="Vine water demand" value={`${formatSig(central.etcMm, 2)} mm`} detail="unstressed FAO-56 wine grapes, Hargreaves reference ET" kind="model" />
            <Figure label="Rain in the season" value={`${formatSig(rainLow, 2)}–${formatSig(rainHigh, 2)} mm`} detail={`reanalysis, up to reanalysis ÷ ${ratio} for the gauge bias`} kind="reference" />
            <Figure
              label="Rain that ran off or drained past the roots"
              value={formatPercent(lostShare)}
              detail={`${formatSig(Math.min(...lost), 2)}–${formatSig(Math.max(...lost), 2)} mm across the scenarios`}
              kind="model"
            />
            <Figure
              label="Rainfed vines short of water from"
              value={shortFrom ? fmtDay(shortFrom) : "not this season"}
              detail={shortDetail}
              kind="model"
            />
            <Figure
              label={`Irrigation, ${strat.label.toLowerCase()}`}
              value={strat.id === "rainfed" ? "none" : `${formatSig(irrigation.central, 2)} mm`}
              detail={
                strat.id === "rainfed"
                  ? "the vines rely on rain and stored soil water"
                  : irrigation.central > 0
                    ? `range ${formatSig(irrigation.low, 2)}–${formatSig(irrigation.high, 2)} mm; about ${formatSig(irrigation.central * 10 * area, 2)} m³ for the block`
                    : `range ${formatSig(irrigation.low, 2)}–${formatSig(irrigation.high, 2)} mm across the scenarios`
              }
              kind="model"
            />
          </dl>
          {coverage < seasonLength && (
            <p className="demo-note">
              Weather covers {coverage} of the {seasonLength} season days, so these totals are for part of the season.
            </p>
          )}
          <TableView
            caption={`Season ${shownYear} water balance, three scenarios`}
            head={["", "Wettest", "Central", "Driest"]}
            rows={[
              ["Usable water in the root zone, mm", formatSig(wettest.tawMm, 3), formatSig(central.tawMm, 3), formatSig(driest.tawMm, 3)],
              ["Depleted at 1 April, mm", ...[water.zones.wettest, water.zones.central, water.zones.driest].map((z) => formatSig(z.initialDepletionMm, 2))],
              ["Rain, mm", formatSig(wettest.precipMm, 3), formatSig(central.precipMm, 3), formatSig(driest.precipMm, 3)],
              ["Runoff (TR-55, CN 85), mm", formatSig(wettest.runoffMm, 2), formatSig(central.runoffMm, 2), formatSig(driest.runoffMm, 2)],
              ["Drained below the roots, mm", formatSig(wettest.drainageMm, 2), formatSig(central.drainageMm, 2), formatSig(driest.drainageMm, 2)],
              ["Unstressed demand ETc, mm", formatSig(wettest.etcMm, 3), formatSig(central.etcMm, 3), formatSig(driest.etcMm, 3)],
              [`Vine use with ${strat.label.toLowerCase()}, mm`, formatSig(wettest.etaMm, 3), formatSig(central.etaMm, 3), formatSig(driest.etaMm, 3)],
              [`Irrigation, ${strat.label.toLowerCase()}, mm`, formatSig(wettest.irrigationMm, 2), formatSig(central.irrigationMm, 2), formatSig(driest.irrigationMm, 2)],
              ["Rainfed days short of water", String(rainfed.wettest.stressDays), String(rainfed.central.stressDays), String(rainfed.driest.stressDays)],
            ]}
          />
        </Question>

        <Question ask="How reliable is this?">
          <ul className="demo-reliability">
            <li>
              <Evidence kind="satellite" /> The canopy signals are measurements, but a 10 m pixel mixes vines, bare soil and grass. They describe the whole field surface.
            </li>
            <li>
              <Evidence kind="model" /> Alerts compare a season with the field’s other seasons. They have not been checked against what growers saw in these rows.
            </li>
            <li>
              <Evidence kind="reference" /> Rain comes from a reanalysis about 50 km across that includes mountains. On days with gauge readings at Telavi, about 15 km away, it gave{" "}
              {Math.round(ratio * 100)} % of the gauge total ({data.weather.rainCheck.pairedDays.toLocaleString("en-US")} days, {data.weather.rainCheck.period.slice(0, 4)}–2015). The range above carries that bias.
            </li>
            <li>
              <Evidence kind="assumption" /> Vine water demand uses FAO-56 crop coefficients for unstressed wine grapes and a temperature-only reference ET. Canopy size, row spacing and cover crops change real
              demand.
            </li>
            <li>
              <Evidence kind="assumption" /> How much water the soil holds for the vines is the largest unknown. Root depth ({VINE_ROOT_DEPTH_M.low}–{VINE_ROOT_DEPTH_M.high} m) and the soil’s water holding are
              taken from FAO-56 tables, not measured, and the profile’s state at budbreak is guessed. The scenarios bracket these guesses; they are not a probability range.
            </li>
            <li>
              <Evidence kind="assumption" /> Soil loss is shown only as a ratio: cover factors come from published vineyard studies with wide ranges. Tonnes per hectare would need a local rainfall erosivity this
              demo does not have.
            </li>
            <li>
              <Evidence kind="reference" /> Slope comes from SRTM at about 30 m; soil from SoilGrids at 250 m. Neither is a survey of this block.
            </li>
          </ul>
        </Question>

        <Question ask="What decision does this support?">
          <p>
            Where and when to walk the block, whether a cover-crop trial on the steeper rows is worth discussing, and a first estimate of seasonal water to budget and when it is likely to be needed. A pressure chamber, soil-moisture probes or a
            visit from an agronomist decide what to actually do.
          </p>
          {data.flags.length > 0 && (
            <p className="demo-note">
              {data.flags.length} scenes were set aside because their pixel values did not make physical sense ({data.offsets.alreadyApplied} scenes needed a correction to avoid applying the Sentinel-2 offset
              twice). Details are in the sources below.
            </p>
          )}
        </Question>
      </Step>

      <EvidenceKey kinds={["satellite", "reference", "model", "assumption"]} />
      <Sources
        provenance={state.status === "ready" ? state.fixture.provenance : undefined}
        extra={
          <>
            <h4>About this place</h4>
            <p>
              The block is OpenStreetMap way {data.site.osmWay}, tagged landuse = vineyard, next to Tsinandali village. Its operator has not been identified or contacted, and its outline and current use have not
              been checked on the ground. Tsinandali is a registered appellation on the right bank of the Alazani; whether this block lies inside it was not verified.
            </p>
            <h4>Methods</h4>
            <ul>
              <li>Indices: NDVI = (B08 − B04)/(B08 + B04); NDMI = (B8A − B11)/(B8A + B11), after Gao (1996).</li>
              <li>Usual range: for each day of the season, the 10th–90th percentile of clear observations within ±16 days in every other year.</li>
              <li>Alerts: two consecutive clear observations (≥ 80 % of the field clear) from May to September, each below the 10th percentile and at least 1.5 robust standard deviations below the median.</li>
              <li>Soil loss ratio: RUSLE cover (C) and support practice (P) factors; contour P from USDA Handbook 537 for the field’s median slope.</li>
              <li>Water demand: FAO-56 single crop coefficient (Kc 0.30 / 0.70 / 0.45; stages 30 / 60 / 40 / 80 days from 1 April) times Hargreaves reference ET (FAO-56 eq. 52).</li>
              <li>
                Soil water: FAO-56 chapter 8 daily root-zone balance (eqs. 83–85). Usable water {CLAY_LOAM_TAW_MM_PER_M.low}–{CLAY_LOAM_TAW_MM_PER_M.high} mm per metre (FAO-56 Table 19), roots{" "}
                {VINE_ROOT_DEPTH_M.low}–{VINE_ROOT_DEPTH_M.high} m, stress once {Math.round(FAO56_WINE_GRAPE_DEPLETION_P * 100)} % of it is used (Table 22), 0–30 % depleted at budbreak, daily runoff by TR-55 curve
                number {VINEYARD_RUNOFF_CN_HSG_C}. Capillary rise is ignored.
              </li>
              <li>
                Irrigation: full replacement refills the root zone when the easily available water is used; regulated deficit then supplies {Math.round(DEFICIT_SHARE_OF_ETC * 100)} % of each day’s demand.
              </li>
            </ul>
            {data.flags.length > 0 && (
              <>
                <h4>Scenes set aside</h4>
                <ul>
                  {data.flags.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        }
      />
    </CaseShell>
  );
};

export default VineyardDemo;
