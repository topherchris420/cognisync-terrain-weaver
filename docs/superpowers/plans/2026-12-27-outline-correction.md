# Outline Correction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a visitor fix one corner of an outline without losing the rest.

**Architecture:** The edits are pure functions in one new module. `OutlineStep` holds the resulting state; `OutlineMap` only reports taps, drags and keys.

**Tech Stack:** React 18, MapLibre GL 5, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-27-outline-correction-design.md`

## Global Constraints

- No calculated number and no printed sheet changes. No new dependency.
- Phone rules apply at 860 px and under for the outline page.
- Corners stay snapped with `snapCorner` and capped at `MAX_CORNERS`.

## Review Focus

- A small jog beside the last corner must extend the outline, not split a side (Task 1).
- Arrow keys held on a corner are one change, not dozens (Task 1).
- Undo after a reload must not delete a corner (Task 2).
- Start over, then Undo, brings the lot back as before (Task 2, existing test).
- Selecting a corner, then undoing, must not leave a removed corner selected (Task 1).

### Task 1: Edits as pure functions

**Files:** create `src/lib/agri/outlineEdits.ts` and `src/lib/agri/outlineEdits.test.ts`

**Produces:**
- `interface Outline { corners: LngLat[]; past: LngLat[][]; run: string | null; selected: number | null }`
- `startOutline(corners: LngLat[]): Outline`
- `editOutline(o: Outline, next: LngLat[], run?: string): Outline`: edits sharing a `run` are one change
- `undoOutline(o: Outline): Outline`
- `addCorner(corners: LngLat[], at: LngLat, project: (c: LngLat) => { x: number; y: number }): LngLat[]`

- [x] Write tests: a tap on a side, just inside it and just outside it goes between that side's corners; a tap in the open, or beside the last corner, is appended; two corners always append; one `run` is one undo; undo clears the selection.
- [x] Run `npx vitest run src/lib/agri/outlineEdits.test.ts`; expect failure. Implement; expect a pass.

### Task 2: Undo, select and remove on the outline page

**Files:** modify `src/pages/SiteBriefPage.tsx`, `src/components/brief/OutlineMap.tsx`, `src/styles/site-brief.css`; test `src/pages/SiteBriefPage.test.tsx`

**Consumes:** Task 1. **Produces:** `OutlineMap` props `onChange(corners, run?)`, `selected: number | null`, `onSelect(index: number)`.

- [x] Write tests: Undo after a two-step drag restores the dragged corner and keeps four; "Remove corner" appears on selection, removes that corner and can be undone; Undo is disabled when an unfinished outline comes back.
- [x] Run the page tests; expect failure. Implement; expect a pass.

### Task 3: "See the brief" on a stacked page

**Files:** modify `src/components/brief/BriefWorkbench.tsx`, `src/styles/parking-field-brief.css`; test `src/pages/SiteBriefPage.test.tsx`

- [x] Write a test: the link "See the brief" moves focus to the sheet without changing the address. Expect failure, implement, expect a pass.

### Task 4: Check and ship

- [x] Lint, typecheck, tests, the OpenCities check, `npm run validate` and the build.
- [x] Drive the flow in a browser at 1440, 390 and 320 px: tap a side, drag, undo, remove, compare, print to one page.
- [x] Update `docs/product/demonstrations.md`, commit, push, open a draft pull request.
