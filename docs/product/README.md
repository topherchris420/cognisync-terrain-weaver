# Mannahatta as a product: discovery, design and plan

Status: working notes for Christopher's review, December 2026. Nothing here has
been decided, priced, launched or shown to customers.

These documents cover what was built on branch `claude/mannahatta-product` and
why: three guided demonstrations, an exploratory agricultural module with a
real Kakheti vineyard, agriculture experiments in the validation harness, and
the product and commercial thinking behind them.

## How to read the claims

Every statement in these documents is one of four kinds, and says which:

| Mark | Meaning |
|---|---|
| **Evidence** | Checked in this repository, a cited public source, or a reproducible run. Links or commands are given. |
| **Hypothesis** | A belief about users, markets or prices that has **not** been tested. No customer interviews have been held. |
| **Assumption** | A modelling or planning choice made by the authors, with its basis stated. |
| **Decision needed** | Something only Christopher can approve (pricing, licensing, deployment, merging). |

## Documents

| Document | What it answers |
|---|---|
| [discovery.md](discovery.md) | What exists today, who else does this, which users and problems look most promising, and in what order |
| [demonstrations.md](demonstrations.md) | The three one-minute demonstrations: question, inputs, model, uncertainty, decision supported |
| [drainage.md](drainage.md) | How to size drainage, predict ponding at a low point, check selected rules and compare field tests with an external guarantee |
| [agriculture.md](agriculture.md) | Mannahatta Agriculture: data feasibility, methods, the Kakheti vineyard, scientific limits, validation plan |
| [sibling-technologies.md](sibling-technologies.md) | Whether DRR, AgriBioSecure, Anna and R.A.I.N. ATLAS should be integrated, and on what evidence |
| [commercial.md](commercial.md) | Personas, jobs to be done, positioning, pricing hypotheses, pilot recruitment, interview guide, 90-day roadmap, investor narrative |
| [design.md](design.md) | The design system for the demonstrations and the evidence grammar |

## The short version

- **Evidence.** The urban workstation is honest and reproducible, but takes several
  minutes and some patience to give a first result. Its own experiments show
  routed hotspots did not beat a low-ground baseline
  ([R5](../../experiments/routing/R5-311-association-holdout/REPORT.md)).
- **Built.** A `/demos` hub with three guided cases that show a result in under
  a minute with no account: a Queens parking lot, a Kakheti vineyard and an
  illustrative degraded hillslope. Every number carries an evidence stamp, and
  each case ends with "how reliable is this?" and "what decision does this support?".
- **Built.** A [field brief](demonstrations.md#field-brief) for any U.S. parking
  lot, now the front page of the app: outline, compare two retrofits, print one
  page, with the mapped soil and slope, a scaled aerial to mark up and the
  calculation as a spreadsheet. Saved lots go to [Sites](demonstrations.md#sites), which
  tracks what the visit found and who signed off a change. [How to test it with practitioners](field-brief-pilot.md). Nobody
  outside the project has used it yet.
- **Built.** A tested science library (`src/lib/agri/`) and three agriculture
  experiments (`npm run validate:agriculture`). On the real vineyard the alert
  fired in 4 of 8 seasons, which is too often to send to a grower uncalibrated.
  That finding is shown in the product, not hidden.
- **Hypothesis.** The most promising first paying users are small and mid-sized
  wine estates that already irrigate, plus municipal green-infrastructure teams
  screening many sites. Both need validation through interviews before any
  pricing is set.
- **Decision needed.** Merge, deployment, any pricing or paid tier, and any
  licence change all wait for Christopher.
