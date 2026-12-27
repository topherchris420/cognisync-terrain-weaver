# Brief Flow UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make outlining a lot and opening its brief work on a phone without losing the visitor's place or their corners.

**Architecture:** `SiteBriefPage` keeps owning the outline. A small module reads and writes the tab's draft. The phone bar is the existing state block, moved out of the form and pinned with CSS.

**Tech Stack:** React 18, React Router 6, MapLibre, Vitest, plain CSS.

**Spec:** docs/superpowers/specs/2026-12-27-brief-flow-ux-design.md

## Global Constraints

- No new dependencies. No change to any calculated number or to the printed sheet.
- Phone layout applies at 860 px and under; desktop layout stays as it is.
- Touch targets are at least 44 px tall.
- One status region announces the outline's state, not one per layout.

## Review Focus

- Storage blocked or holding damaged data: outlining still works, with no draft.
- A new address while a draft for another lot exists: no old corners, right name.
- Moving a slider on the brief: must not scroll the page.
- Parking count unreadable while its field is off screen: the bar says why Compare is off.
- A 320 px screen: the bar does not overflow.

### Task 1: Draft storage

**Files:** Create `src/lib/agri/outlineDraft.ts`; test `src/lib/agri/outlineDraft.test.ts`.

**Produces:** `interface OutlineDraft { from: string; corners: LngLat[]; name: string; named: boolean; spaces: string }`, `saveDraft(draft: OutlineDraft): void`, `readDraft(from: string): OutlineDraft | null`, `clearDraft(): void`. `from` is `""` for a plain start, `find:<address>`, `madison`, or `edit:<outline>`.

- [x] Tests: round trip; plain start returns a `find:` draft but not an `edit:` one; a different address returns null; damaged JSON, out-of-range corners and a throwing `sessionStorage` return null.
- [x] Implement, run `npx vitest run src/lib/agri/outlineDraft.test.ts`.

### Task 2: Outline page

**Files:** Modify `src/pages/SiteBriefPage.tsx`, `src/components/brief/OutlineMap.tsx`, `src/styles/site-brief.css`; test `src/pages/SiteBriefPage.test.tsx`.

- [x] Tests: corners return after unmount and reopen, without a second geocode; a finished outline leaves no draft; a new address starts clean; Start over then "Undo start over" restores; the auto-filled name follows the next search but a typed one stays; the bar explains an unreadable parking count.
- [x] Implement. The bar's Compare submits the form through `form="outline-form"`; CSS shows one Compare per layout.

### Task 3: Scroll position and studio icons

**Files:** Modify `src/components/ScrollToTop.tsx`, `src/index.css`; create `src/components/ScrollToTop.test.tsx`.

- [x] Tests: a push on the same path scrolls to the top; a replace on the same path and a Back do not.
- [x] Implement. Invert MapLibre's dark icons on dark controls, except the coloured locate states and the white outline map.

### Task 4: Verify

- [x] Tests, typecheck, lint, `npm run validate`, build, `node --test tests/open-cities-preview.check.mjs`.
- [x] Drive the flow at 1440, 390 and 320 px: address, corners, reload, compare, Back.
