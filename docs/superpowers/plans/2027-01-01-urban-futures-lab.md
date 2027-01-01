# Urban futures lab: plan

Spec: `docs/superpowers/specs/2027-01-01-urban-futures-lab-design.md`.
Executed inline in one session on `james/peaceful-darwin-3uc4za`. Christopher
asked for build, test and a playable preview before any publish or merge, so
the preview is the review gate.

## Constraints

- Existing routes, datasets and experiments unchanged. Main navigation unchanged.
- `three` loads on `/futures` only.
- No identifiers, names or addresses in `public/data/futures/`.
- No composite score or ranking.
- All checks in `.github/workflows/ci.yml` pass.

## Tasks

1. **Data.** `scripts/fetch-futures-sources.ts` (live, opt-in) and
   `scripts/futures.ts compile|check`; compiler in `src/lib/futures/compile.ts`.
   Tests: no identifiers published; groups of ten or more; check is byte-exact.
2. **Model.** `src/lib/futures/model.ts`: `normalizePlan`, `evaluate(baseline,
   plan, stress)`. Tests: today's plan changes nothing; shared space never
   exceeds 100%; low ≤ high; green plans never change harbor exposure; a gate
   lower than the water changes nothing.
3. **Patterns.** `src/lib/futures/patterns.ts`. Tests: parity with the DRR
   engine fixture; planted delay found; empty control quiet; fold finds a known
   period and not a wrong one.
4. **Evidence and review.** `evidence.ts`, `hypotheses.ts`, `review.ts`,
   `decisions.json`. Tests: every indicator has a claim; every claim has a
   source and an assumption or says why not; verdict rule; review file round
   trip; an edited file is refused.
5. **Page.** `src/pages/FuturesPage.tsx`, `src/components/futures/*`,
   `src/styles/futures.css`. Tests: usable without WebGL; keyboard; reduced motion.
6. **Verify.** Full CI set, axe at two widths, offline run, other routes unchanged.

## Most likely to bite

- No WebGL or a lost context: the page must stay complete.
- A shared link with nonsense values: fall back, never crash.
- `localStorage` blocked or holding an old review: start empty and say so.
- A phone: the scene must not trap scrolling.
- The data file fails to load: say what happened and offer a retry.
