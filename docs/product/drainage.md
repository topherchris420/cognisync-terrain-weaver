# Drainage study

Use `/drainage` to ask how deep water could get at one low point on a parking lot, when it might spill and what change could help. Bring a survey, a drainage plan, soil reports and the applicable rules when you move from an example to a real project.

**For an active flood, follow [National Weather Service warnings](https://www.weather.gov/) and local emergency instructions.** The calculation cannot establish safe access, predict where spilled water goes or rule out flooding.

[Worked example (PDF)](half-street-drainage.pdf) · [Provider worksheet (PDF)](half-street-provider-worksheet.pdf) · [Field brief](demonstrations.md#field-brief) · [Half Street map and sources](../../src/lib/city/README.md#half-street-sw-field-study)

## Try Half Street in five minutes

1. Open **Try a drainage study** on the home page. The default uses the [Half Street SW parking outline](https://www.openstreetmap.org/way/48110941) in Washington, DC. Its area is about 49,872 ft². The grade, outlet, storm timing and low point are examples.
2. Under **Flood prediction**, leave 4 inches over 120 minutes with a burst in the middle. Move **Inspect minute** along the chart. The proposal starts ponding at minute 65, peaks at about 2.31 inches at minute 72 and clears the surface at minute 140. The all-asphalt comparison reaches the 6-inch spill elevation and sends about 1,071 ft³ beyond it.
3. Change **Storage initially free** from 100% to 50%. The same proposal now spills about 319 ft³. Restore 100%, then try a blocked inlet. The comparison table varies one assumption per row.
4. Under **Drainage design**, follow the 6,869 ft³ of treatment overflow to the low point. The 2 ft³/s inlet loses 25% to blockage. A larger pipe alone cannot overcome that 1.5 ft³/s inlet or the 2 ft³/s downstream limit. Try a suggested footprint or storage depth. Check the new overflow, peak and water remaining after recovery.
5. Open **Code checks** and **Infiltration**. The example has no project credit schedule, reviewed native-soil tests, approval or provider agreement. The default therefore leaves compliance open and gives zero soil credit. The 9,130 ft³ still in the treatments after 72 dry hours illustrates why a surface that clears can still be vulnerable to the next storm.
6. Return to the starting conditions. Under **Drainage design**, choose **Test underdrain rates**. The garden drains at 0.019 ft³/s and paving at 0.035 ft³/s. They empty 47 hours 22 minutes and 46 hours 45 minutes after rain ends, respectively. Peak ponding drops to about 2.13 inches. All 15,999 ft³ leave through the outlet. None infiltrates. Check that this discharge is permitted and physically possible.

On a small screen, **Jump to results** moves past the inputs. Download the examples above from **Half Street sample files** at the bottom of the page. Use **Print report** for your current study and **Save study** before leaving the page.

## Start with your site

- If you have a survey or plan, open **Enter a measured area**. Give one paved catchment a short, non-sensitive label and enter 1,000–435,600 ft² without commas. **Start measured study** opens the site with an illustrative one-inch storm and rain garden. Replace the assumptions. The address bar includes the label and area. The site has no coordinates, so supply local rainfall and select the rule yourself.
- Go to `/brief`, trace a single paved drainage area, choose a storm and follow **Study rain garden** or **Study permeable paving**. The outline, chosen footprint, assigned asphalt and storm depth travel together. The two brief options are independent. The combined example assigns separate areas to each practice.
- The same links are available in saved Sites, the Queens brief and the DC comparison. The Half Street field study also carries its initial free storage and shallow or central storage choice. Sites review records stay separate.
- A traced site starts with no selected jurisdiction. The DC and Queens examples select their city, but still require the preparer to check applicability. A rainfall reference or mapped soil cannot establish a code requirement or design credit.
- Replace **every assumed condition** with project information. The map supports 93–40,469 m², approximately 1,000 ft² to 10 acres. Split larger or hydraulically separate sites. A connected network, a surcharged outlet or significant outside runoff needs a more detailed model.

### Site visit and design checklist

| Bring or check | Where it matters |
|---|---|
| Boundary and topographic survey, contributing areas, high points, inlets, utility and access constraints | Assign each square foot of the lot once as treatment, connected asphalt or bypass. All percentages use the whole lot. The ponding area is part of the remaining asphalt. |
| Low-point level, flood-sensitive thresholds, standing water, spill elevation and a surveyed storage curve | Enter heights above the same low point. Use the area at spill as a percentage of the lot. The bottom area is a percentage of that full pool. Check a safe flow path beyond the spill point and allow freeboard. |
| Inlet rating, debris, pipe inside diameter, slope, roughness, inverts, tailwater and allowable downstream flow | Enter capacities in ft³/s. Slope is a percent. A zero downstream limit tests closure. Check entrance losses and downstream impacts before considering a pipe change. |
| Surface depressions, drainable pore volume, effective base, underdrain ratings and water already present | Effective storage depth equals usable water volume divided by footprint. Use zero underdrain capacity unless a working discharge path is established. |
| Local design hyetographs, observed rain, water marks, time-stamped ponding and outlet measurements | Compare observed and modeled depths and timing over several independent storms. Investigate bypass, unmodeled inflows and variable submerged outlets. The examples have no surveyed calibration. |
| Project classification and credit schedule, field tests, inspection records, signed instruments and maintenance plan | Enter these on the evidence tabs. Only the issuing authority can confirm an approval. Only a provider can make a binding performance commitment. |

## Reading the flood prediction

The manual storm accepts 0–20 inches in 5–1,440 whole minutes. Steady rain spreads the depth evenly. The burst places half the depth in the middle fifth, rounded to whole minutes. The other half falls evenly outside the burst. A gauge day arrives as a 24-hour total with hypothetical timing. A daily total alone cannot resolve a short intense storm. Use the local authority’s design rainfall and check [NOAA precipitation-frequency estimates](https://hdsc.nws.noaa.gov/pfds/).

**Use 24-hour NWS forecast** sends only the lot center rounded to four decimal places to the [NWS points service](https://www.weather.gov/documentation/services-web-api), then asks for the corresponding grid. The forecast is for precipitation in a grid cell. Mannahatta calculates the subsequent ponding. NWS does not issue the site prediction.

The window starts at the next whole UTC hour, or the current hour at its exact start. NWS quantitative precipitation totals in millimetres are apportioned by interval overlap, then spread evenly within each hour. This can understate short peaks. The model treats all precipitation as liquid. Avoid using it for snow, ice or frozen ground. An unavailable, missing, overlapping, out-of-range or stale series leaves the current storm in place. An issue time more than 12 hours old, more than five minutes ahead of the device clock or a window already an hour underway triggers a stale warning. A saved forecast always reopens as a replay. Check the issue and start times and refresh as appropriate.

The line chart covers rain and the first half-storm duration of recovery. The table and CSV track up to 72 hours after rain ends. **≥** means the assumed spillway limits the depth the model can represent. **+** means the threshold is still reached at the end. Time above the line counts one-minute endpoints at or above it. Each sensitivity case changes only one of available storage, downstream capacity, rain amount or infiltration. None of these cases supplies a flood probability.

### Replay a design storm or field record

Expand **Use a local storm CSV**, download the template and replace its illustrative numbers. The first line must match one of the two supported headers. For a rain-only series omit the last column and its heading. A short example with hypothetical observations follows.

```csv
minute,rain_in,observed_depth_in
10,0.25,0
20,0.75,
40,1.20,1.5
60,0,0.1
```

Each row ends an interval. The first starts at minute zero. In this example 0.75 inches fell between minute 10 and minute 20. Blank depth means no reading at that minute. A zero means an observed dry surface. Do not enter cumulative rainfall or intensities. End times must strictly increase in whole minutes. Use 5–1,440 minutes total, up to 20 inches of rain and a file up to 64 KB. Keep explicit zero-rain intervals between bursts. The file stays local.

Reported depths are plotted at the end of each interval. The comparison reports the mean absolute difference and signed mean error (proposed model minus observed) for the listed times. From the first modeled spill or reported depth at or above the crest onward, the model cannot represent excess depth. These readings stay visible but are excluded from error statistics. The minute CSV includes the original readings and eligible differences. Check that the site, installed layout and starting water match the observations. Use new storms to test a model after changing parameters.

## Calculations

The implementation is in [design.ts](../../src/lib/drainage/design.ts), [route.ts](../../src/lib/drainage/route.ts) and [sizing.ts](../../src/lib/drainage/sizing.ts). US customary units are used in the study. One inch is 25.4 mm. One inch on 12 ft² is 1 ft³.

1. **Asphalt.** Apply USDA SCS *Urban Hydrology for Small Watersheds* (TR-55, 1986, Eq. 2-3 and Table 2-2a) to cumulative rain `P` in inches with CN 98. Set `S = 1000/98 − 10`. Runoff depth is zero through `0.2 S`, then `Q = (P − 0.2 S)² / (P + 0.8 S)`. Difference consecutive cumulative depths for each minute. TR-55 flags reduced accuracy below 0.5 inch of runoff. Converting this event relation to instantaneous inflow assumes immediate travel and is an approximation.
2. **Separate cells.** A garden or paving cell receives direct rain over its footprint and the captured fraction of runoff from its assigned asphalt. Unassigned and missed runoff bypass the cells. Starting water equals capacity times the occupied fraction. Remove reviewed native infiltration, then underdrain release, then overflow over capacity. No release can exceed available water.
3. **Shared pipe.** For a full circular gravity pipe, use Manning’s equation `Q = (1.486/n) A (D/4)^(2/3) √s` with diameter `D` in feet, section `A = πD²/4` and gradient `s = slope percent / 100`. Capacity is the smaller of this estimate and the downstream limit. Underdrains draw first, in proportion to demand. Surface flow gets the remaining capacity up to the unblocked inlet rating. These are constant upper limits. There is no pressure, backwater, travel-time or variable-head calculation.
4. **Low point.** Add bypass and overflow to any water already present. In the [pool model](../../src/lib/drainage/pool.ts), surface area increases linearly from bottom area `B` to full area `A` at spill height `H`. For depth `h` in inches and areas in ft², `V(h) = [B h + (A − B) h² / (2 H)] / 12` ft³. At 100% bottom area this becomes a constant-area pool. Subtract available surface discharge, cap at the spill volume and record excess leaving the site model. A second unlimited pool with the same incoming and outgoing capacities estimates additional detention above the concern or spill limit before freeboard. The candidate pipe is the first tested diameter able to carry the peak combined demand at this grade. Verify local size rules, head and receiving capacity independently.
5. **Treatment sizing.** For a fixed catchment `A`, footprint `F`, delivered asphalt depth `q`, rain depth `P` and free water depth `h`, no release during the storm requires `F h ≥ F P + (A − F) q`. Area options convert assigned asphalt to treatment, account for its direct rain and preserve the other footprint and pool area. Depth options keep area fixed. Check loading even after a depth change. The [brief assumptions](../../src/lib/agri/gi.ts) use at most 15 parts asphalt per part garden and 2 per part paving. These are planning guidelines.
6. **Recovery trial.** Divide each treatment’s full water capacity in ft³ by its planning goal in seconds and round up to 0.001 ft³/s. This estimates a constant flow without soil credit or further rain. A trial is offered only if the shared outlet can carry both rates together. It replaces the underdrain ratings, clears the layout confirmations and reruns the entire event. **Empty after rain** shows time since the end of rain in the current run. Real flow can decline with head. Check orifices, inverts, tailwater, clogging and discharge permission.
7. **Mass balance.** Initial water plus treatment rain and asphalt runoff must equal pipe discharge (including underdrains), soil infiltration, spill and remaining water. The solver checks the residual before returning results. Initial water is never counted as new inflow. Values are rounded separately for display.

The calculation omits river and coastal flooding, upslope inflow, sewer backup, groundwater mounding, spatial flow paths, changing clogging and loss of infiltration during saturation. The [terrain-routing holdout](../../experiments/routing/R5-311-association-holdout/REPORT.md) found no improvement over simple elevation at locating street reports. Its output and the mapped FEMA area fraction do not feed this calculation.

## Code-compliance determination

Use the current common-plan boundaries, legal project class and documented eligible credits. Enter zero for a known absence of credit. Leave a missing quantity blank. Detention capacity, simulated infiltration and a short-term forecast supply no regulatory credits. **Selected checks met** applies only to the listed criteria. **Below this trigger** leaves other project types and permits open. **Shortfall found** identifies a missed limit. **Review needed** covers missing evidence and unsupported cases. Decisions use unrounded inputs.

### Washington, DC

The standard pathway follows [21 DCMR Chapter 5, published October 31, 2025](https://doee.dc.gov/sites/default/files/dc/sites/doee/documents/21%20DCMR%20Chapter%205_published%2010_31_2025.pdf), §§ 517, 520 and 599. Check [DOEE’s current regulations](https://doee.dc.gov/swregs) before use. This calculation covers one contiguous project outside the existing public right-of-way, without relief, waivers or alternate compliance.

- A major land-disturbing activity disturbs at least 5,000 ft² and either had some prior natural cover or has at least 2,500 ft² of post-project impervious cover. Check common plans, nonadjacent sites, substantial improvements and repaving exclusions separately.
- The statutory retention event is 1.2 inches in 24 hours after 72 dry hours. With mutually exclusive post-project cover areas in ft², `SWRv = 1.2 × (0.25 × compacted + 0.95 × (impervious + BMP)) × 7.48 / 12` gallons. Natural cover has a zero coefficient. The on-site minimum is half the entire site obligation. Eligible on-site plus off-site volume must cover the total.
- Example arithmetic for an eligible project with 2,500 ft² impervious, 1,000 ft² compacted and 500 ft² of stormwater practice cover gives 2,318.8 gallons total and 1,159.4 on site. Enough off-site volume cannot make up a shortfall against the on-site minimum.
- Optionally check §520.2 using independent 24-hour design storm peak rates in ft³/s. Compare the proposed 2-year peak against pre-development conditions and the 15-year peak against pre-project conditions. Check exceptions to the 2-year requirement first. The 100-year pre-project limit applies when the special flood hazard area increases or when the site does not discharge to the sewer system and the proposed 100-year peak would flood a building. Unknown applicability prevents a complete pass.
- Check §520.5 for transfers between drainage areas, treatment of parking areas and credit limits. Confirm off-site eligibility, floodplain, discharge, waterfront and project-specific requirements with the reviewer.

### New York City

The calculation follows the [NYC Stormwater Manual, February 1, 2024](https://www.nyc.gov/assets/dep/downloads/pdf/water/stormwater/unified-stormwater-rule/uswr_nyc_stormwater_manual.pdf), §§ 2.1–2.3, Tables 2.1, 2.2 and 2.5, and Eqs. 2.1–2.2. Confirm the latest DEP requirements, sewer service and exemptions. In particular, some environmental enhancements, including certain stormwater retrofits, need only erosion and sediment controls under Table 2.2. Leave scope unconfirmed in that case.

- The two construction permit area triggers are 20,000 ft² of soil disturbance or 5,000 ft² of new impervious area. Use the least impervious cover during the preceding five years as the baseline for new cover.
- For one contributing area, including tributary areas, `WQv = (1.5 / 12) × area × (0.05 + 0.009 × impervious percent)` ft³. Enter areas in ft². Percent varies from 0 to 100.
- For one hydrologic soil group, minimum `RRv = (1.5 / 12) × 0.95 × new impervious area × S` ft³. Factors A, B, C and D are 0.55, 0.40, 0.30 and 0.20 respectively. Check site-specific reduction, the practice hierarchy, sewer operations, erosion control, no-net-increase and state requirements separately.
- For example, 24,000 ft² contributing, 12,000 ft² impervious, 5,000 ft² new and group C yield 1,500 ft³ of water quality volume and 178.125 ft³ of minimum reduction.

### Other rules and agency decisions

**Other documented local rule** compares one minimum in ft³ with eligible volume. Enter the jurisdiction, edition and clause as well as the project calculation reference. The preparer supplies both the applicable minimum and evidence.

Use **Record an authority decision** to transcribe a separate approval, conditional approval or denial. Record the office, document, date, expiry if present and any conditions. Confirm that it matches this version of the work. Check the original even if all calculations pass. A transcribed decision cannot override an adverse calculation, and a calculation cannot issue a permit.

## Infiltration and provider guarantee

For each active base, collect stabilized native-soil tests at the proposed bottom using the method and number of locations required by the reviewer. Record all readings in inches per hour, separated by commas. Include the method, tester, report, test date, review expiry, infiltrating bottom area as a percent of the footprint and a justified safety factor. A professional must resolve groundwater, bedrock, liners, contamination, setbacks and test coverage. If infiltration is unsuitable, leave the review unchecked and model zero native infiltration.

The credited bottom rate is the slowest test divided by the safety factor, limited to 5 in/h for this calculation. Multiplying by the infiltrating fraction gives the equivalent footprint rate. Zero, incomplete, future, expired or unreviewed tests supply no infiltration. Full-storage drawdown by native soil alone is storage depth divided by that footprint rate. The 5 in/h cap, initial factor of 2 and 48-hour planning goal are model assumptions. Check the governing specification.

The proposed acceptance floor is `storage depth × safety factor / (goal hours × infiltrating fraction)`, rounded upward to 0.001 in/h. A 12-inch effective depth, factor of two and 50% infiltrating base need at least 1 in/h measured to meet the 48-hour goal. A smaller contractual minimum might be met while the modeled drawdown still misses its target.

**To obtain an infiltration guarantee**, choose **Print provider worksheet** under Infiltration. It prints only the site, layout reference, planning assumptions and test targets with space for the parties to complete. It leaves out the private field reports, agency decision and previously entered provider terms. Check the layout reference against the study report. The identifier covers the site and physical layout, excluding the storm and starting conditions.

Agree on a test method, locations, minimum rate, term, maintenance obligations, retesting and remedy with a qualified provider. Attach the agreed schedule to the signed instrument and retain it. The report’s last sheet provides a record of the terms. The app cannot create a warranty, authenticate a signature or guarantee future soil behavior.

Enter the signed document reference and confirm coverage of all installed treatments. The app compares the reported floor with the slowest as-built result on each base during the term. A below-floor test flags the remedy. An expired term or missing current as-built evidence cannot support a positive result. The guarantee never affects water flow. Recheck after construction, compaction, sediment, clogging, repairs or any layout change.

## Files and privacy

- **Save study** downloads a `mannahatta-drainage-v1` JSON file with the starting site link, inputs, optional rain series, field records and reported decisions and terms. Protect it and the printed report as private project records. The address bar contains the starting lot and scenario, which can identify the site. Changing inputs does not publish a new URL.
- **Open file** rebuilds the starting lot, checks the outline, format, size and checksum and asks before replacing the current work. It recalculates with today’s local date. A checksum can detect accidental edits. Anyone able to rewrite the file can also recompute it. Verify every source document.
- Editing the physical layout clears scope, field review, as-built, decision and agreement confirmations. Editing test details or provider terms clears their corresponding confirmations. Storm sensitivity changes keep the same evidence.
- **Download minute-by-minute CSV** provides the proposed run starting at minute zero. It includes cumulative rain in inches, average incoming surface, shared pipe and spill rates in ft³/s, low-point depth in inches and combined treatment water in ft³. It omits the site and free-text entries.
- **Print report** uses US Letter. Longer records may require additional pages. Turn off browser headers and footers if they would print a private address.
- Reference links open in a separate tab. The study warns about edits before following an in-app link or reloading in supported browsers. Save and confirm the download before leaving, including when using Back. Unsaved edits stay in memory and can be lost.

## Verification

Run `npm test -- src/lib/drainage src/pages/DrainagePage.test.tsx`. Tests compare event volumes against the existing brief, check a closed pool analytically, vary storm timing, test continuity and sizing, exercise the regulatory examples above and check missing evidence, expiry, corrupted files and weather failures. These checks establish calculation behavior. Independent site observations are still needed to establish prediction accuracy.
