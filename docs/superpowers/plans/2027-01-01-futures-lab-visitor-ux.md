# Futures Lab Visitor UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A visitor can change the city, see what moved and keep their plan, on a desktop and a phone.

**Architecture:** A pure reducer (`session.ts`) owns the view and its undo steps; `useLabSession` ties it to the address. `FuturesPage` lays title, model, picker, sliders, changes and weather out as one grid that CSS rearranges by width. Deeper sections become `<details>`.

**Tech Stack:** React 18, React Router 6, three.js, Vitest, plain CSS.

**Spec:** docs/superpowers/specs/2027-01-01-futures-lab-visitor-ux-design.md

## Global Constraints

- No new dependencies. No change to a number, range, evidence note, decision or file in `public/data/futures/`.
- No composite score, ranking, count of changes or "best" future.
- WCAG 2.2 AA; targets at least 44 px; native inputs; nothing moves under reduced motion.
- The lab is complete without WebGL. Old links (`future`, `plan`, `sea`, `rain`) still open the same view.

## Review Focus

- Back to an older view, or a pasted link: the page follows the address and never reverts a drag in progress.
- A link to a claim whose section is folded, or that was closed again: it opens every time.
- The clipboard is blocked: say where the link is instead.
- A short or sideways phone: the model must not pin itself over the controls.
- Long values ("0, or 298 to 332 if the gates fail") at 320 px: no sideways scroll.

### Task 1: The session

**Files:** Create `src/lib/futures/session.ts`, `src/lib/futures/session.test.ts`, `src/hooks/use-lab-session.ts`.

**Produces:** `openSession(view: LabView): LabSession`, `reduce(s: LabSession, a: LabAction): LabSession` with actions `open | choose | stress | plan | rest | undo | startOver`, where `LabSession = { view; base; past; moving; replaced }`; `useLabSession(baseline): [LabSession, Dispatch<LabAction>]`.

- [ ] Tests: several steps of one slider undo together; `rest` starts a new step; moving a slider on Sponge while a plan exists sets `replaced` and one undo restores the plan; undoing the first change removes Yours; Start over returns to `base` and can be undone.
- [ ] Implement, run `npx vitest run src/lib/futures/session.test.ts`.

### Task 2: What moved

**Files:** Modify `src/lib/futures/model.ts` (add `short` to each indicator), `src/lib/futures/wording.ts`; create `src/components/futures/Changes.tsx`, `src/lib/futures/wording.test.ts`.

**Produces:** `moved(indicators: Indicator[]): { changed: Indicator[]; same: Indicator[] }`, `fromTo(i: Indicator): [string, string]`, `<Changes name plan results view />`.

- [ ] Tests: Sponge lists eight measures in model order and leaves two the same; the gate row says what happens if the gates fail; energy carries its unit once.
- [ ] Implement.

### Task 3: The stage

**Files:** Modify `src/pages/FuturesPage.tsx`, `src/components/futures/{Compare,ModelTable,TestControls}.tsx`, `table/cityTable.ts`, `src/styles/futures.css`; create `src/components/futures/PlanPanel.tsx`; test `src/pages/FuturesPage.test.tsx`.

- [ ] Tests: the list beside the model follows the chosen future; sliders open from "Make your own"; replacing a plan says so and Undo restores it; Copy link copies the view, and says so when it cannot; Back follows the address.
- [ ] Implement. CSS decides where the model sits through custom properties the drawing reads.

### Task 4: Folded sections

**Files:** Create `src/components/futures/Fold.tsx`, `src/components/futures/use-hash-target.ts`; modify `FuturesPage.tsx`, `Ledger.tsx`.

- [ ] Tests: the four sections start folded and the limits do not; a claim link opens its section and its claim, and again after both are closed; `/futures#review` opens on load.
- [ ] Implement.

### Task 5: Verify

- [ ] Tests, typecheck, lint, `npm run validate`, build, `node --test tests/open-cities-preview.check.mjs`.
- [ ] Drive it at 1440, 1280, 820, 390 and 320 px and sideways; axe; reduced motion; no WebGL.
- [ ] Update `docs/futures-lab.md` and the verify skill.
