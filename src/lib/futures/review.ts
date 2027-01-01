/** A visitor's own readings. They live in this browser and in files the visitor saves, nowhere else. */
import { READINGS, type Question, type QuestionReadings, type Reading } from "./hypotheses";

export const REVIEW_SCHEMA = "futures-review/1";
export const REVIEW_KEY = "mannahatta.futures.review";
const MAX_BYTES = 200_000;
export const MAX_NOTE = 2000;

export interface Review {
  schemaVersion: typeof REVIEW_SCHEMA;
  /** The data the review was made against. */
  baselineHash: string;
  readings: Record<string, QuestionReadings>;
  notes: Record<string, string>;
}

export const emptyReview = (baselineHash: string): Review => ({ schemaVersion: REVIEW_SCHEMA, baselineHash, readings: {}, notes: {} });

export const isEmpty = (review: Review) =>
  Object.values(review.notes).every((n) => !n.trim()) && Object.values(review.readings).every((q) => Object.values(q).every((row) => Object.keys(row).length === 0));

export function setReading(review: Review, questionId: string, evidenceId: string, hypothesisId: string, reading: Reading | null): Review {
  const question = review.readings[questionId] ?? {};
  const row = { ...(question[evidenceId] ?? {}) };
  if (reading) row[hypothesisId] = reading;
  else delete row[hypothesisId];
  return { ...review, readings: { ...review.readings, [questionId]: { ...question, [evidenceId]: row } } };
}

export const setNote = (review: Review, questionId: string, note: string): Review => ({ ...review, notes: { ...review.notes, [questionId]: note.slice(0, MAX_NOTE) } });

export type ParsedReview = { ok: true; review: Review; olderData: boolean } | { ok: false; reason: string };

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Accepts only what this lab writes. Anything unknown is refused whole, never half loaded. */
export function parseReview(text: string, questions: Question[], baselineHash: string): ParsedReview {
  const refuse = (reason: string): ParsedReview => ({ ok: false, reason });
  if (text.length > MAX_BYTES) return refuse("That file is too large to be a review saved here.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse("That file could not be read. Choose a review file saved from this page.");
  }
  if (!record(body) || body.schemaVersion !== REVIEW_SCHEMA || typeof body.baselineHash !== "string" || !record(body.readings) || !record(body.notes)) {
    return refuse("That is not a review saved from this page.");
  }
  const review = emptyReview(body.baselineHash);
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const [questionId, rows] of Object.entries(body.readings)) {
    const question = byId.get(questionId);
    if (!question || !record(rows)) return refuse("That review answers questions this page does not ask.");
    const evidence = new Set(question.evidence.map((e) => e.id));
    const hypotheses = new Set(question.hypotheses.map((h) => h.id));
    const out: QuestionReadings = {};
    for (const [evidenceId, row] of Object.entries(rows)) {
      if (!evidence.has(evidenceId) || !record(row)) return refuse("That review refers to findings this page does not have.");
      const marks: Record<string, Reading> = {};
      for (const [hypothesisId, reading] of Object.entries(row)) {
        if (!hypotheses.has(hypothesisId) || typeof reading !== "string" || !Object.keys(READINGS).includes(reading)) return refuse("That review contains a reading this page does not know.");
        marks[hypothesisId] = reading as Reading;
      }
      out[evidenceId] = marks;
    }
    review.readings[questionId] = out;
  }
  for (const [questionId, note] of Object.entries(body.notes)) {
    if (!byId.has(questionId) || typeof note !== "string" || note.length > MAX_NOTE) return refuse("That review contains a note this page cannot show.");
    review.notes[questionId] = note;
  }
  return { ok: true, review, olderData: body.baselineHash !== baselineHash };
}

export const serializeReview = (review: Review) => `${JSON.stringify(review, null, 2)}\n`;

/** Saved work from an earlier visit, or null. A blocked or damaged store is the same as an empty one. */
export function loadReview(questions: Question[], baselineHash: string, store: Pick<Storage, "getItem"> | null): Review | null {
  try {
    const text = store?.getItem(REVIEW_KEY);
    if (!text) return null;
    const parsed = parseReview(text, questions, baselineHash);
    return parsed.ok ? parsed.review : null;
  } catch {
    return null;
  }
}

/** Saved work this page cannot open, as it was saved, so that it can be handed back before anything replaces it. */
export function unopenedReview(questions: Question[], baselineHash: string, store: Pick<Storage, "getItem"> | null): string | null {
  try {
    const text = store?.getItem(REVIEW_KEY) ?? null;
    return text && !parseReview(text, questions, baselineHash).ok ? text : null;
  } catch {
    return null;
  }
}

/** False when the browser would not keep it. */
export function saveReview(review: Review, store: Pick<Storage, "setItem"> | null): boolean {
  try {
    if (!store) return false;
    store.setItem(REVIEW_KEY, serializeReview(review));
    return true;
  } catch {
    return false;
  }
}
