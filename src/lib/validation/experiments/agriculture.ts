import { dailyWeather, indexSeries } from "@/lib/agri/fixtures";
import { evaluateRules } from "@/lib/agri/seasonal";
import { DEFAULT_BENCHMARK, DEFAULT_SYNTHETIC, runChangeBenchmark } from "@/lib/agri/changepoint";
import {
  CLAY_LOAM_TAW_MM_PER_M,
  FAO56_WINE_GRAPE_DEPLETION_P,
  soilWaterBalance,
  VINE_ROOT_DEPTH_M,
  VINEYARD_RAIN_SCENARIO_MULTIPLIERS,
  VINEYARD_RUNOFF_CN_HSG_C,
  waterScenarios,
  type DailyWeather,
} from "@/lib/agri/water";
import type { Experiment } from "../experiment";
import { AGRI_SERIES_PATH, type AgriSeriesData } from "../agri-fixture";
import { quantile, round, spearman } from "../metrics";

/* ------------------------------------------------ A1 alert rate, real field */

const SUMMER = (date: string) => {
  const m = Number(date.slice(5, 7));
  return m >= 6 && m <= 8;
};

function median(xs: number[]): number | null {
  return xs.length ? quantile(xs, 0.5) : null;
}

function waterInputs() {
  return {
    tawPerMetreMm: CLAY_LOAM_TAW_MM_PER_M,
    rootDepthM: VINE_ROOT_DEPTH_M,
    rainScale: VINEYARD_RAIN_SCENARIO_MULTIPLIERS,
    runoffCn: VINEYARD_RUNOFF_CN_HSG_C,
  };
}

export const vineyardAlertRate: Experiment = {
  spec: {
    id: "agriculture/A1-kakheti-alert-rate",
    domain: "agriculture",
    title: "How often does the vineyard alert fire on a real field, and does it line up with modelled water shortage?",
    question:
      "On eight seasons of Sentinel-2 field statistics for one Kakheti vineyard block, how many seasons trigger the canopy or canopy-water alert, and how many alerts fall in periods the rainfed water balance marks as short of water?",
    hypothesis: null,
    tier: "internal-consistency",
    inputs: [AGRI_SERIES_PATH],
    conditions: {
      site: "OSM way 1053288841, near Tsinandali, Kakheti",
      seasons: "2019–2026",
      alertRule: "two consecutive clear observations May–September below the leave-one-year-out p10 and ≤ −1.5 robust z",
      waterScenario: "central rainfed FAO-56 root-zone balance using uncorrected NASA POWER rainfall",
      overlapRule: "an alert overlaps when Ks < 1 on at least half of its days",
    },
    split: "None. No field observations exist for this block, so no alert can be scored as right or wrong.",
    metrics: ["seasons with at least one alert", "alerts per index", "alerts overlapping modelled shortage", "Spearman ρ of year vs June–August median NDVI"],
    limitations: [
      "No ground truth: precision and recall of the alert are unknown, and this experiment cannot estimate them.",
      "Agreement with the water balance is agreement between two parts of the instrument, which share the same reanalysis weather. It is not evidence that either is right.",
      "A 10 m pixel mixes vines, inter-row soil and cover; management (mowing, tillage, hedging) moves the signal as much as stress does.",
      "The block's outline and land use come from OpenStreetMap and were not checked on the ground.",
    ],
  },
  run(load) {
    const data = load<AgriSeriesData>(AGRI_SERIES_PATH).data;
    const measured = data.scenes.filter((s) => s.ndvi && !s.excluded);
    const series = { ndvi: indexSeries(data.scenes, "ndvi"), ndmi: indexSeries(data.scenes, "ndmi") };
    const alerts = evaluateRules(series);
    const weather: DailyWeather[] = dailyWeather(data.weather);
    const years = [...new Set(measured.map((s) => Number(s.date.slice(0, 4))))].sort((a, b) => a - b);

    const rows = years.map((year) => {
      const rainfed = waterScenarios(weather, year, { ...waterInputs(), strategy: "rainfed" }).rainfed.central;
      const summer = series.ndvi.filter((o) => o.date.startsWith(String(year)) && SUMMER(o.date)).map((o) => o.median);
      const yearAlerts = alerts.filter((a) => a.start.startsWith(String(year)));
      const overlapping = yearAlerts.filter((a) => {
        const span = rainfed.days.filter((d) => d.date >= a.start && d.date <= a.end);
        return span.length > 0 && span.filter((d) => d.ks < 1).length / span.length >= 0.5;
      });
      return {
        year,
        scenes: measured.filter((s) => s.date.startsWith(String(year))).length,
        summerNdvi: median(summer),
        ndviAlerts: yearAlerts.filter((a) => a.index === "ndvi").length,
        ndmiAlerts: yearAlerts.filter((a) => a.index === "ndmi").length,
        overlapping: overlapping.length,
        spans: yearAlerts.map((a) => `${a.index.toUpperCase()} ${a.start.slice(5)}→${a.end.slice(5)}`).join("; "),
        shortDays: rainfed.stressDays,
        firstShort: rainfed.firstStressDate,
      };
    });
    const seasonsWithAlert = rows.filter((r) => r.ndviAlerts + r.ndmiAlerts > 0).length;
    const withSummer = rows.filter((r) => r.summerNdvi !== null);
    const rho = spearman(
      withSummer.map((r) => r.year),
      withSummer.map((r) => r.summerNdvi as number)
    );
    const overlapTotal = rows.reduce((s, r) => s + r.overlapping, 0);
    const first = withSummer[0];
    const last = withSummer[withSummer.length - 1];

    return {
      verdict: {
        status: "descriptive",
        statement: `The alert fired in ${seasonsWithAlert} of ${years.length} seasons (${alerts.length} alerts); ${overlapTotal} of them fall mostly in modelled rainfed water shortage. Summer NDVI tended upward (Spearman ρ ${round(rho, 2)} over ${withSummer.length} seasons, too few to call a trend), which would make early seasons look low against the field's own baseline. Without field records the alert cannot be scored.`,
      },
      findings: {
        seasons: years.length,
        seasonsWithAlert,
        alerts: alerts.length,
        ndviAlerts: alerts.filter((a) => a.index === "ndvi").length,
        ndmiAlerts: alerts.filter((a) => a.index === "ndmi").length,
        alertsOverlappingModelledShortage: overlapTotal,
        measuredScenes: measured.length,
        excludedScenes: data.scenes.filter((s) => s.excluded).length,
        summerNdviTrendSpearman: round(rho, 3),
        summerNdviFirstSeason: first ? round(first.summerNdvi as number, 3) : null,
        summerNdviLastSeason: last ? round(last.summerNdvi as number, 3) : null,
      },
      observations: [
        `An alert in ${seasonsWithAlert} of ${years.length} seasons is too frequent to send to a grower without calibration against their own records.`,
        `June–August median NDVI went from ${first ? round(first.summerNdvi as number, 2) : "–"} in ${first?.year ?? "–"} to ${last ? round(last.summerNdvi as number, 2) : "–"} in ${last?.year ?? "–"}. With ${withSummer.length} seasons a Spearman ρ of ${round(rho, 2)} is below the two-sided 5 % critical value (about 0.74 for n = 8), so this is a tendency, not an established trend. If real, a maturing vineyard or a change in inter-row management would both cause it, and a leave-one-year-out baseline would flag the early seasons; a trend-aware baseline is the obvious next experiment.`,
        `${overlapTotal} of ${alerts.length} alerts sit mostly in days the central rainfed water balance marks as short of easily available water. The rest coincide with a root zone the model considers adequately supplied, where management or other causes are at least as plausible. Both readings share the same reanalysis weather.`,
        `${data.scenes.filter((s) => s.excluded).length} scenes were set aside by the radiometry check; ${data.offsets.alreadyApplied} needed the Earth Search offset handled as already applied.`,
      ],
      tables: [
        {
          title: "Per season",
          columns: ["season", "clear scenes", "Jun–Aug median NDVI", "NDVI alerts", "NDMI alerts", "alert spans", "alerts in modelled shortage", "rainfed short days (central)", "first short day"],
          rows: rows.map((r) => [r.year, r.scenes, r.summerNdvi === null ? null : round(r.summerNdvi, 3), r.ndviAlerts, r.ndmiAlerts, r.spans || "–", r.overlapping, r.shortDays, r.firstShort ?? "–"]),
        },
      ],
    };
  },
};

/* ---------------------------------- A2 conventional change-detector baselines */

const DELTAS = [-0.12, -0.06];
const DETECTION_TARGET = 0.8;

export const changeDetectorBaselines: Experiment = {
  spec: {
    id: "agriculture/A2-change-detector-baselines",
    domain: "agriculture",
    title: "How well do conventional detectors find a known canopy decline at a matched false-alarm rate?",
    question:
      "On synthetic vineyard NDVI series with Sentinel-2-like revisits, cloud gaps and noise, how often do a lower CUSUM on seasonal residuals and a Pettitt test locate a persistent drop in seasonal amplitude, when both are held to the same false-alarm rate on independent stable series?",
    hypothesis: `At a ${DEFAULT_BENCHMARK.targetFalseAlarmRate * 100} % false-alarm rate set on independent stable series, the lower CUSUM detects at least ${DETECTION_TARGET * 100} % of ${Math.abs(DELTAS[0])} NDVI amplitude declines after they happen.`,
    tier: "synthetic-diagnostic",
    inputs: [],
    conditions: {
      seriesPerSet: DEFAULT_BENCHMARK.series,
      calibrationSeries: DEFAULT_BENCHMARK.calibrationSeries,
      targetFalseAlarmRate: DEFAULT_BENCHMARK.targetFalseAlarmRate,
      historyYears: DEFAULT_BENCHMARK.historyYears,
      changeAtDay: DEFAULT_BENCHMARK.changeAtDay,
      amplitudeDeltas: DELTAS.join(", "),
      cusumK: DEFAULT_BENCHMARK.cusumK,
      monitoredDoy: `${DEFAULT_BENCHMARK.season.fromDoy}–${DEFAULT_BENCHMARK.season.toDoy}`,
      revisitDays: DEFAULT_SYNTHETIC.revisitDays,
      noiseSd: DEFAULT_SYNTHETIC.noiseSd,
      interannualSd: DEFAULT_SYNTHETIC.interannualSd,
    },
    split: "Thresholds set on calibration seeds only; detection and false alarms counted on disjoint fresh seeds.",
    metrics: ["detection rate (alarm after the change, or located within tolerance)", "false-alarm rate on fresh stable series", "misplaced alarms", "median delay"],
    limitations: [
      "Synthetic series know nothing about real management events, phenology shifts or a baseline that drifts as a vineyard matures (see A1).",
      "Detection here means finding a persistent amplitude drop; it says nothing about what caused it.",
      "These numbers are the bar any new detector, DRR included, must clear on the same series at the same false-alarm rate before a performance claim. They are not a claim about real fields.",
      "Not preregistered: the 80 % target was written after an exploratory run of this same benchmark, so the verdict confirms a known result rather than testing a prediction.",
    ],
  },
  run() {
    const results = DELTAS.map((delta) => ({ delta, summary: runChangeBenchmark({ amplitudeDelta: delta }) }));
    const get = (delta: number, detector: "cusum" | "pettitt") => results.find((r) => r.delta === delta)!.summary.find((s) => s.detector === detector)!;
    const main = get(DELTAS[0], "cusum");
    const farOk = Math.abs(main.falseAlarmRate - DEFAULT_BENCHMARK.targetFalseAlarmRate) <= 0.05;
    const supported = main.detectionRate >= DETECTION_TARGET && farOk;
    return {
      verdict: {
        status: supported ? "supported" : "not-supported",
        statement: `At a ${round(main.falseAlarmRate * 100, 1)} % false-alarm rate, lower CUSUM found ${round(main.detectionRate * 100, 1)} % of ${Math.abs(DELTAS[0])} declines (median ${main.medianDelayDays ?? "–"} days late); halving the decline to ${Math.abs(DELTAS[1])} cut detection to ${round(get(DELTAS[1], "cusum").detectionRate * 100, 1)} %. This is the baseline a new detector must beat on synthetic data; it says nothing about real fields.`,
      },
      findings: {
        cusumDetection: round(main.detectionRate, 3),
        cusumFalseAlarm: round(main.falseAlarmRate, 3),
        cusumMedianDelayDays: main.medianDelayDays,
        cusumThresholdSigma: round(main.threshold, 2),
        pettittDetection: round(get(DELTAS[0], "pettitt").detectionRate, 3),
        pettittFalseAlarm: round(get(DELTAS[0], "pettitt").falseAlarmRate, 3),
        cusumDetectionHalfDecline: round(get(DELTAS[1], "cusum").detectionRate, 3),
        pettittDetectionHalfDecline: round(get(DELTAS[1], "pettitt").detectionRate, 3),
        cusumMedianDelayHalfDeclineDays: get(DELTAS[1], "cusum").medianDelayDays,
      },
      observations: [
        "Thresholds were set on stable series that never enter the evaluation, so the false-alarm rate is measured, not assumed.",
        `A small decline (${Math.abs(DELTAS[1])}) is found far less often and much later; a season of monitoring is often not enough.`,
        "Pettitt locates a single break after the fact; CUSUM alarms online. They answer different questions, so neither number replaces the other.",
      ],
      tables: [
        {
          title: "Detectors at a matched false-alarm rate",
          columns: ["amplitude change", "detector", "threshold", "detection", "false alarms", "misplaced", "median delay, days"],
          rows: results.flatMap(({ delta, summary }) =>
            summary.map((s) => [delta, s.detector, round(s.threshold, 2), round(s.detectionRate, 3), round(s.falseAlarmRate, 3), round(s.misplacedRate, 3), s.medianDelayDays])
          ),
        },
      ],
    };
  },
};

/* ------------------------------------- A3 irrigation estimate sensitivity */

type Factor = "root zone water" | "assumed rainfall" | "soil water at budbreak";

export const irrigationSensitivity: Experiment = {
  spec: {
    id: "agriculture/A3-irrigation-sensitivity",
    domain: "agriculture",
    title: "Which unknown moves the vineyard irrigation estimate most?",
    question:
      "For full-replacement irrigation on the Kakheti block, how far does the seasonal estimate swing when each unobserved input moves across its stated range with the others held central: root-zone water, illustrative rainfall, and soil water at budbreak?",
    hypothesis: null,
    tier: "internal-consistency",
    inputs: [AGRI_SERIES_PATH],
    conditions: {
      strategy: "full replacement (refill at RAW)",
      rootZoneWaterMm: `${CLAY_LOAM_TAW_MM_PER_M.low * VINE_ROOT_DEPTH_M.low}–${CLAY_LOAM_TAW_MM_PER_M.high * VINE_ROOT_DEPTH_M.high} (central ${CLAY_LOAM_TAW_MM_PER_M.central * VINE_ROOT_DEPTH_M.central})`,
      rainScale: "NASA POWER rainfall uncorrected as central; 0.75× and 1.25× are illustrative perturbations",
      initialDepletion: "0–30 % of TAW (central 15 %)",
      p: FAO56_WINE_GRAPE_DEPLETION_P,
      runoffCn: VINEYARD_RUNOFF_CN_HSG_C,
    },
    split: "None: a one-at-a-time sensitivity analysis of the model's own inputs.",
    metrics: ["swing (high − low input) in seasonal irrigation, mm, per factor and season", "median swing across seasons"],
    limitations: [
      "One-at-a-time swings miss interactions; the demonstration's scenarios move all inputs together.",
      "Rainfall perturbations are illustrative, not a measured reanalysis error or a probability range.",
      "The model ignores capillary rise, cover-crop water use and canopy size, any of which can matter as much as the factors tested.",
      "Says which unknown to measure first, not what the vines actually need.",
    ],
  },
  run(load) {
    const data = load<AgriSeriesData>(AGRI_SERIES_PATH).data;
    const weather = dailyWeather(data.weather);
    const tawC = CLAY_LOAM_TAW_MM_PER_M.central * VINE_ROOT_DEPTH_M.central;
    const tawLo = CLAY_LOAM_TAW_MM_PER_M.low * VINE_ROOT_DEPTH_M.low;
    const tawHi = CLAY_LOAM_TAW_MM_PER_M.high * VINE_ROOT_DEPTH_M.high;
    const { low: rainLow, central: rainC, high: rainHigh } = VINEYARD_RAIN_SCENARIO_MULTIPLIERS;
    const run = (year: number, taw: number, rainScale: number, initialShare: number) =>
      soilWaterBalance(weather, year, { tawMm: taw, p: FAO56_WINE_GRAPE_DEPLETION_P, initialDepletionMm: initialShare * taw }, { kind: "refill" }, { runoffCn: VINEYARD_RUNOFF_CN_HSG_C, rainScale })
        .irrigationMm;
    const seasons = [...new Set(weather.map((w) => Number(w.date.slice(0, 4))))]
      .filter((y) => soilWaterBalance(weather, y, { tawMm: tawC, p: FAO56_WINE_GRAPE_DEPLETION_P, initialDepletionMm: 0 }, { kind: "none" }).days.length === 210)
      .sort((a, b) => a - b);
    const rows = seasons.map((year) => {
      const central = run(year, tawC, rainC, 0.15);
      // Least irrigation at each factor's wet end, most at its dry end.
      const swing: Record<Factor, number> = {
        "root zone water": run(year, tawLo, rainC, 0.15) - run(year, tawHi, rainC, 0.15),
        "assumed rainfall": run(year, tawC, rainLow, 0.15) - run(year, tawC, rainHigh, 0.15),
        "soil water at budbreak": run(year, tawC, rainC, 0.3) - run(year, tawC, rainC, 0),
      };
      return { year, central, swing };
    });
    const factors: Factor[] = ["root zone water", "assumed rainfall", "soil water at budbreak"];
    // Magnitude of the swing: refilling at a threshold can make the response non-monotonic.
    const medianSwing = Object.fromEntries(factors.map((f) => [f, quantile(rows.map((r) => Math.abs(r.swing[f])), 0.5)])) as Record<Factor, number>;
    const ranked = [...factors].sort((a, b) => medianSwing[b] - medianSwing[a]);
    const [dominant, second] = ranked;
    const tied = medianSwing[second] >= 0.8 * medianSwing[dominant];
    const nonMonotonic = rows.filter((r) => factors.some((f) => r.swing[f] < 0)).length;
    const centralMedian = quantile(rows.map((r) => r.central), 0.5);
    const lead = tied
      ? `${dominant} and ${second} move full-replacement irrigation about equally (median swings ${round(medianSwing[dominant], 0)} and ${round(medianSwing[second], 0)} mm)`
      : `${dominant} moves full-replacement irrigation most (median swing ${round(medianSwing[dominant], 0)} mm)`;
    return {
      verdict: {
        status: "descriptive",
        statement: `Across ${rows.length} complete seasons, ${lead} against a central estimate of ${round(centralMedian, 0)} mm; soil water at budbreak barely matters (median swing ${round(medianSwing["soil water at budbreak"], 0)} mm). The model is not calibrated against local rainfall or soil-water measurements.`,
      },
      findings: {
        seasons: rows.length,
        centralIrrigationMedianMm: round(centralMedian, 0),
        swingRootZoneMm: round(medianSwing["root zone water"], 0),
        swingAssumedRainfallMm: round(medianSwing["assumed rainfall"], 0),
        swingInitialSoilWaterMm: round(medianSwing["soil water at budbreak"], 0),
        dominantFactor: dominant,
        dominantNearlyTied: tied,
        nonMonotonicSeasons: nonMonotonic,
      },
      observations: [
        `Root-zone water spans ${tawLo}–${tawHi} mm because neither rooting depth nor water holding is observed; a soil pit or probe readings would narrow it most cheaply.`,
        "Central rainfall is uncorrected NASA POWER reanalysis; the assumed 25% decrease/increase is a sensitivity exercise, not a local error estimate.",
        `In ${nonMonotonic} of ${rows.length} seasons at least one factor moved irrigation the "wrong" way (a negative swing in the table): refilling at a threshold makes the response step-like, so a deeper root zone can end the season with one large refill. Medians use the size of the swing.`,
        "Soil water at budbreak hardly matters here because April–May rain refills the profile in every season before demand rises; in a dry spring it would.",
      ],
      tables: [
        {
          title: "Full-replacement irrigation by season, mm",
          columns: ["season", "central", "swing: root zone water", "swing: assumed rainfall", "swing: soil water at budbreak"],
          rows: rows.map((r) => [r.year, round(r.central, 0), round(r.swing["root zone water"], 0), round(r.swing["assumed rainfall"], 0), round(r.swing["soil water at budbreak"], 0)]),
        },
      ],
    };
  },
};
