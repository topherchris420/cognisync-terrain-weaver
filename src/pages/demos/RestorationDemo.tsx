import { useMemo, useState } from "react";
import { usePageTitle } from "@/hooks/use-page-title";
import { CaseShell, Choice, Evidence, EvidenceKey, Figure, Question, Slider, Sources, Step } from "@/components/demos/DemoKit";
import { RangeBars, TableView } from "@/components/demos/DemoCharts";
import { HillslopeSketch } from "@/components/demos/HillslopeSketch";
import { compareStrategies, ILLUSTRATIVE_HILLSLOPE, RESTORATION_STRATEGIES, type Hillslope, type StrategyId } from "@/lib/agri/restoration";
import type { HydrologicSoilGroup } from "@/lib/agri/soil";
import { formatSig } from "@/lib/agri/format";

const COST_WORDS = { none: "No up-front cost", low: "Low", medium: "Medium", high: "High" } as const;

const RestorationDemo = () => {
  usePageTitle("Demonstration: restoring a degraded hillslope");
  const [rainMm, setRainMm] = useState(50);
  const [selected, setSelected] = useState<StrategyId>("rest-seed");
  const [slope, setSlope] = useState<Hillslope>(ILLUSTRATIVE_HILLSLOPE);

  const outcomes = useMemo(() => compareStrategies(rainMm, slope), [rainMm, slope]);
  const strategy = RESTORATION_STRATEGIES.find((s) => s.id === selected)!;
  const outcome = outcomes.find((o) => o.strategy === selected)!;
  const baseline = outcomes[0];

  const plate = (
    <HillslopeSketch
      coverPct={strategy.groundCoverPct.central}
      shrubs={strategy.id === "shrub-tree"}
      contour={strategy.contour}
      runoffShare={rainMm > 0 ? outcome.runoffMm.central / rainMm : 0}
      soilLossRatio={outcome.soilLossRatio.central}
      label={`Sketch of an overgrazed hillslope under “${strategy.label}”: ground cover about ${strategy.groundCoverPct.central} %, with arrows for runoff and sediment.`}
    />
  );

  return (
    <CaseShell
      place="An illustrative hillslope"
      title="Which way of restoring this slope holds the most soil and water?"
      lede={
        <p>
          A {slope.areaHa} ha slope stripped of cover by years of heavy grazing. Compare five ways to bring it back, from doing nothing to planting shrubs and building contour bunds. The slope is invented so the
          method can be seen clearly; nothing here describes a real place.
        </p>
      }
      plate={plate}
    >
      <Step n={1} name="Understand">
        <Question ask="What’s the problem?">
          <p>
            With a quarter of the ground covered, rain hits bare soil, seals it and runs off, carrying soil with it. Every option costs money or grazing income, and they take very different times to work. The
            question is which to try first.
          </p>
          <dl className="demo-figures">
            <Figure label="Ground cover today" value={`about ${RESTORATION_STRATEGIES[0].groundCoverPct.central} %`} detail="assumed for the illustration" kind="illustrative" />
            <Figure label="Runoff from this storm today" value={`${formatSig(baseline.runoffMm.central, 2)} mm`} detail={`of ${rainMm} mm rain`} kind="model" />
          </dl>
        </Question>
      </Step>

      <Step n={2} name="Transform">
        <Question ask="What can you change?">
          <Choice<StrategyId>
            name="strategy"
            legend="Strategy to inspect"
            value={selected}
            onChange={setSelected}
            options={RESTORATION_STRATEGIES.map((s) => ({ id: s.id, label: s.label, detail: s.action }))}
          />
          <Slider id="rain" label="Storm" value={rainMm} min={10} max={120} step={5} format={(v) => `${v} mm in a day`} onChange={setRainMm} />
          <details className="demo-advanced">
            <summary>Change the hillslope</summary>
            <Slider
              id="slope"
              label="Slope"
              value={slope.slopePercent}
              min={2}
              max={25}
              step={1}
              format={(v) => `${v} %`}
              onChange={(v) => setSlope((s) => ({ ...s, slopePercent: v }))}
              hint="Contour structures help less on steep slopes (USDA Handbook 537)."
            />
            <Choice<HydrologicSoilGroup>
              name="soil"
              legend="Soil drainage (hydrologic soil group)"
              value={slope.soilGroup}
              onChange={(g) => setSlope((s) => ({ ...s, soilGroup: g }))}
              options={[
                { id: "A", label: "A", detail: "sandy, drains fast" },
                { id: "B", label: "B", detail: "loamy" },
                { id: "C", label: "C", detail: "clay loam" },
                { id: "D", label: "D", detail: "clay, drains slowly" },
              ]}
            />
          </details>
        </Question>
      </Step>

      <Step n={3} name="Compare">
        <Question ask="What does the model estimate?">
          <h4 className="demo-subhead">Soil loss once established, compared with continued grazing</h4>
          <RangeBars
            label="Soil loss for each strategy relative to continued grazing"
            axisLabel="relative soil loss"
            reference={{ value: 1, label: "continued grazing = 1" }}
            max={Math.max(1.4, ...outcomes.map((o) => o.soilLossRatio.high))}
            rows={outcomes.map((o) => ({
              id: o.strategy,
              label: RESTORATION_STRATEGIES.find((s) => s.id === o.strategy)!.label,
              low: o.soilLossRatio.low,
              central: o.soilLossRatio.central,
              high: o.soilLossRatio.high,
              valueLabel: `${formatSig(o.soilLossRatio.central * 100, 2)} %`,
              emphasis: o.strategy === selected,
            }))}
          />
          <p className="demo-note">
            Shrubs and trees score behind seeding because only the ground cover under and between them is counted, not the canopy above, and they take longest to establish.
          </p>
          <h4 className="demo-subhead">Runoff from a {rainMm} mm storm once established</h4>
          <RangeBars
            label={`Runoff depth from a ${rainMm} millimetre storm for each strategy`}
            axisLabel="mm of runoff"
            max={rainMm}
            rows={outcomes.map((o) => ({
              id: o.strategy,
              label: RESTORATION_STRATEGIES.find((s) => s.id === o.strategy)!.label,
              low: o.runoffMm.low,
              central: o.runoffMm.central,
              high: o.runoffMm.high,
              valueLabel: `${formatSig(o.runoffMm.central, 2)} mm`,
              emphasis: o.strategy === selected,
            }))}
          />
          <p className="demo-note">
            Curve numbers describe the cover, not earthworks, so contour structures show the same runoff as seeding alone. Real bunds and swales hold some water back until they fill; how much depends on their
            spacing and size, which this illustration does not set.
          </p>
          <dl className="demo-figures">
            <Figure label="Time to work" value={strategy.establishYears[1] === 0 ? "now" : `${strategy.establishYears[0]}–${strategy.establishYears[1]} years`} detail="assumed range" kind="assumption" />
            <Figure label="Cost" value={COST_WORDS[strategy.cost]} detail={strategy.costDrivers} kind="assumption" />
          </dl>
          <div className="demo-risks">
            <h5>What can go wrong</h5>
            <ul>
              {strategy.risks.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <Evidence kind="assumption" />
          </div>
          <TableView
            caption={`Strategies compared for a ${rainMm} mm storm on a ${slope.slopePercent} % slope, soil group ${slope.soilGroup}`}
            head={["Strategy", "Cover %", "Curve number", "Runoff mm", "Soil loss vs grazing", "Years to work", "Cost"]}
            rows={outcomes.map((o) => {
              const s = RESTORATION_STRATEGIES.find((x) => x.id === o.strategy)!;
              return [
                s.label,
                `${s.groundCoverPct.low}–${s.groundCoverPct.high}`,
                o.cn,
                `${formatSig(o.runoffMm.low, 2)}–${formatSig(o.runoffMm.high, 2)}`,
                `${formatSig(o.soilLossRatio.low * 100, 2)}–${formatSig(o.soilLossRatio.high * 100, 2)} %`,
                s.establishYears[1] === 0 ? "–" : `${s.establishYears[0]}–${s.establishYears[1]}`,
                COST_WORDS[s.cost],
              ];
            })}
          />
        </Question>

        <Question ask="How reliable is this?">
          <ul className="demo-reliability">
            <li>
              <Evidence kind="illustrative" /> The slope is invented. Its cover, slope and soil stand in for a real site so the method can be explained.
            </li>
            <li>
              <Evidence kind="model" /> Soil loss uses the cover factors of USDA Handbook 537 (Table 10) for pasture and range by ground cover; only the ratio is shown because rainfall, soil and slope cancel out.
            </li>
            <li>
              <Evidence kind="model" /> Runoff uses TR-55 curve numbers for pasture and brush. The range comes from two published ways of setting initial losses. The method is least reliable for small storms.
            </li>
            <li>
              <Evidence kind="assumption" /> Cover after recovery, years to work and cost classes are broad assumptions. Climate, seed bank and grazing pressure change them a great deal.
            </li>
            <li>Gullies, landslides and wind erosion are not modelled.</li>
          </ul>
        </Question>

        <Question ask="What decision does this support?">
          <p>
            Which two or three strategies deserve a field trial or a costed plan, and what to measure to tell them apart: ground cover each spring, and sediment caught behind a silt fence. For a real slope, start
            from measured cover and local seeding success.
          </p>
        </Question>
      </Step>

      <EvidenceKey kinds={["illustrative", "model", "assumption"]} />
      <Sources
        extra={
          <ul>
            <li>Wischmeier, W.H. &amp; Smith, D.D. (1978). Predicting rainfall erosion losses. USDA Agriculture Handbook 537. Table 10 (C for pasture, range and idle land) and Table 14 (contouring P).</li>
            <li>USDA NRCS (1986). Urban Hydrology for Small Watersheds, TR-55. Curve numbers for pasture (poor, fair, good) and brush.</li>
            <li>Hawkins, R.H. et al. (2002); Woodward, D.E. et al. (2003). Runoff curve number with initial abstraction 0.05S.</li>
          </ul>
        }
      />
    </CaseShell>
  );
};

export default RestorationDemo;
