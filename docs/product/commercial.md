# Commercial foundation (hypotheses to test)

**Nothing in this document has been tested with customers.** No interviews
have been held, nobody has been quoted a price and no pilot has been agreed.
Every persona below is a composite built from public information and the
competitor research in [discovery.md](discovery.md), not a real person.

**No paywall, payment processing or licence change is proposed for
implementation.** Pricing appears here only as hypotheses for interviews.
Any decision on them is **Christopher's**.

## 1. Personas (composite hypotheses)

| Persona | Context | What they want | What they distrust |
|---|---|---|---|
| **Estate manager, family winery** (10–60 ha, Kakheti or another Mediterranean-climate region) | Runs vineyard and cellar with a small crew. Irrigates some blocks, rainfed elsewhere. Uses a phone more than a laptop. | Know which block to walk this week; avoid unneeded irrigation; protect slopes | Dashboards that cry wolf; anything that says "disease" without seeing a leaf |
| **Viticulture consultant** | Advises 10–30 estates; visits are the bottleneck | Triage clients before visits; defensible notes to send | Black-box scores they cannot explain to a client |
| **Municipal green-infrastructure planner** | Many candidate sites, small study budget, accountable to council | A shortlist with costs and honest uncertainty, before paying engineers | Glossy tools whose numbers collapse at the feasibility stage |
| **Restoration programme officer** (NGO or land trust) | Funders ask "why this approach?" | A defensible comparison of options before committing money | Tools that monitor but do not help choose |
| **Researcher or educator** | Teaching or citing land-surface methods | Transparent, replayable methods | Unpublished validation |

## 2. Jobs to be done

- *When* the canopy season starts, *I want to* know which blocks are behaving
  unusually for themselves, *so I can* spend scarce walking time where it matters.
- *When* deciding whether to irrigate a block, *I want* a first estimate of how
  much water the season needs and when, *so I can* plan pumping and labour
  before I check with a probe.
- *When* a client asks why I recommended something, *I want to* show the
  evidence and its limits, *so I can* keep their trust.
- *When* choosing which sites to send to a feasibility study, *I want* a
  comparable screen across sites, *so I can* spend the study budget on the best few.
- *When* a funder asks why we chose a restoration approach, *I want* a
  transparent comparison, *so I can* justify it and know what to monitor.

## 3. Positioning (draft)

> For small and mid-sized vineyard estates and the advisers who serve them,
> Mannahatta is an open, map-first field notebook. It shows where a block is
> behaving unusually for itself, what that could and could not mean, and what
> to check next, with every number traceable to its source. Unlike index-map
> apps, it publishes its own error rates and never presents a satellite signal
> as a diagnosis.

**Differentiators, if buyers value them (to test):**

1. Openly published validation, including failures (A1 shows the alert fires too often).
2. Each block's history compared with itself, not a regional average.
3. Explicit uncertainty ranges and a reason for each.
4. Open source: auditable, self-hostable, no lock-in.

**Not claimed:** disease detection, yield prediction, flood prediction,
irrigation prescriptions.

## 4. Pricing hypotheses (not for implementation)

**Price anchors (evidence, December 2026):** an AWS Marketplace listing for
EOSDA Crop Monitoring shows $0.68–0.89 per hectare per year at 10,000–30,000 ha.
OneSoil gives a single NDVI image per field free. The EPA National Stormwater
Calculator is free.

**Implication (hypothesis).** At commodity per-hectare rates, a 40 ha estate
is worth about $30 a year, too little to support any service. Value has to
come from interpretation, reports and support, priced per estate or per
adviser, or from a public or grant-funded model.

| Model to test | Shape | What would confirm it |
|---|---|---|
| **Open core + hosted service** | All code stays open. A hosted season service (onboarding, weekly notes, season report) is priced per estate per season. | Estates say they would pay for the time saved, and reuse the report with buyers or certifiers |
| **Adviser seat** | One consultant, many client blocks, white-label reports | Consultants already pay for tools and would replace a manual step |
| **Screening report** (municipal) | Fixed fee per site batch, with methods appendix | Planners have a line item for pre-feasibility screening |
| **Grant-funded public good** | Free to growers, funded by programmes that support smallholder resilience | A funder wants open, auditable monitoring for many small farms |

Interviews should use open questions first and, only at the end, the four
van Westendorp questions (too cheap / cheap / expensive / too expensive) about
a described service, never about software alone.

**Decision needed (Christopher):** whether any paid tier is pursued at all,
and under what licence terms. The current licence is unchanged.

## 5. Pilot recruitment (plan; nobody contacted yet)

**Timing insight.** Kakheti's canopy season runs roughly April to October.
December to March is dormancy, the right window for interviews, boundary
onboarding and building each block's 2019–2026 history before budbreak.

**Target cohort (proposed):** 5–8 vineyard estates (most in Kakheti, 1–2 in
another region), 2–3 viticulture consultants, and 1–2 municipal
green-infrastructure teams for the urban screen.

**Channels to try:** regional winemaker associations and wine-tourism networks;
agricultural universities and extension services; viticulture consultants (each
reaches many estates); the Vers3Dynamics network. Georgia's National Wine Agency
has run a vineyard cadastre programme since 2014 (secondary source), so it is
worth asking whether block boundaries could be shared with a grower's consent.

**Offer (proposed):** free during the pilot. The grower's data stays theirs and
private. Only aggregate, anonymised results are published, and only with
consent. Time asked: one onboarding hour, a light scouting log (photo plus a note
when they walk a block), and a monthly 20-minute call.

**Selection criteria:** blocks of 2 ha or more; willingness to keep a scouting log; at
least one block with irrigation records or a soil-moisture probe (for validation);
a mix of irrigated and rainfed, slopes and flats.

**Ethics and privacy:** written consent; no personal data in the public
repository; growers can withdraw and have their data deleted; no claims about
any named estate without permission.

## 6. Interview guide

Thirty minutes, recorded only with permission. Ask about the past, not the
future. Never pitch before the last section.

**Opening (2 min).** Role, size of operation, crops and blocks, who decides what.

**Current workflow (10 min).**

1. Walk me through the last time you decided to irrigate a block. What told you it was time?
2. How do you decide which blocks to walk in a given week?
3. Tell me about the last problem in a block you wish you had caught earlier. What happened? How did you find out?
4. What tools, apps or advisers do you use now? What do you pay for them? What do you ignore, and why?
5. How do you record what you see in the field today?

**Pain and stakes (8 min).**

6. What did that late catch cost you, in time, money or quality?
7. Where does erosion or runoff show up on your land? What have you tried?
8. When an app or adviser told you something that turned out wrong, what happened next?

**Trust (5 min).**

9. What would you need to see before acting on a satellite-based alert?
10. Who else sees your vineyard data now (buyers, certifiers, banks)? Do they ask for evidence?

**Reaction (5 min, only now).** Show the vineyard demonstration and ask:

11. What, if anything, here would you use? What would you ignore?
12. What would have to be true for you to change a decision because of it?
13. *(Pricing, last.)* For a service that did X for your blocks for a season,
    at what price would it be too cheap to trust, a bargain, getting expensive,
    or too expensive to consider?

**Close.** Who else should I talk to? May I follow up?

Record notes in a structured sheet (segment, current tool, pain with
evidence, trust conditions, reaction, price points). **Never** paraphrase an
interviewee into the repository without consent.

## 7. 90-day roadmap (December 2026 to March 2027)

Gates are decisions, not dates. If a gate fails, the next phase changes.

| Weeks | Product and engineering | Science | Commercial | Gate |
|---|---|---|---|---|
| 1–2 | Review this branch; decide on merge and preview deployment (**Christopher**) | Freeze the A1 rule as the comparison baseline | Finalise the interview guide; list 30 contacts | Approved to proceed |
| 3–6 | Generalise the fixture pipeline to any user-drawn block (server-side fetch, cached and frozen per block); add an "open this block" link from the map | Preregister a trend-aware baseline (A4) and a multi-block alert-rate study | **15+ interviews** across estates, consultants and planners | ≥ 5 interviewees describe the walking or irrigation problem unprompted, and ≥ 3 agree to a pilot |
| 7–10 | Pilot onboarding: boundaries, 2019–2026 history, private scouting log | Run A4 on pilot blocks (history only) | Pilot agreements and consent | ≥ 5 blocks onboarded with history |
| 11–13 | Season-start report (PDF) from the same evidence stamps; time-to-first-insight measured on real users | Decide which validation (alerts, timing, irrigation) each pilot can support | Synthesise the research; first pricing signal | Go or no-go for an in-season pilot from April |

**Success measures (proposed):** median time to first insight in the demos
under 60 s (measured in usability sessions); interviewees who name the
problem unprompted; pilot blocks onboarded; by the end of the first season, scored
alert precision and recall on logged events.

## 8. Investor narrative (draft, honest version)

**Problem.** Millions of hectares are managed by small operators who cannot
afford agronomy staff or proprietary sensing. Free satellite data exists, but
free apps stop at a coloured map. Paid platforms rarely say how often they
are wrong.

**Insight.** Trust is the bottleneck, not data access. A grower acts on an
alert they can check, from a tool that admits when it is unsure.

**Product.** An open, map-first field notebook. It compares each block with its
own history, separates observations from estimates from what-ifs, and ends
every result with "how reliable is this?" and "what decision does this support?"

**Why now.** Sentinel-2 is open and cloud-native (STAC, COGs). Open soil and
weather data are global. Buyers and certifiers increasingly ask for
environmental evidence.

**Evidence so far (and its limits).**

- Working demonstrations on real public data, reproducible from frozen fixtures.
- 18 frozen experiments in CI, including published negative results.
- **Not yet shown:** that anyone will pay, that alerts are right in the
  field, or that the approach scales beyond one block.

**Next milestones.** 15+ interviews, 5+ pilot blocks onboarded before
budbreak, then a scored season.

**Risks.** Commodity competition from free index apps. Pixel mixing in narrow-row
vineyards. Weather bias. Founder bandwidth across urban, agricultural and
restoration directions; this plan focuses on vineyards first for that reason.

**Market size:** not yet estimated with sources. Do not quote a TAM until it
is. For context, Georgia alone reports about 55,000–60,000 ha of vineyards,
roughly three-quarters of it in Kakheti (secondary sources, e.g. [FreshPlaza
on Statistics Office data](https://www.freshplaza.com/asia/article/9852442/georgia-s-vineyard-area-up-81-over-ten-years/)).
