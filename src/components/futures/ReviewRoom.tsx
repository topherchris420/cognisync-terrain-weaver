import { useEffect, useId, useMemo, useRef, useState } from "react";
import { draftReadings, READINGS, tally, tellingApart, type Question, type Reading } from "@/lib/futures/hypotheses";
import { emptyReview, isEmpty, loadReview, MAX_NOTE, parseReview, REVIEW_KEY, saveReview, serializeReview, setNote, setReading, unopenedReview, type Review } from "@/lib/futures/review";
import { Sources } from "./sources";

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const ORDER: Reading[] = ["fits", "nothing", "against"];

function saveFile(text: string, name = "futures-lab-review.json") {
  const href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}

/** Competing answers against the same findings. People read; the page only counts. */
export function ReviewRoom({ questions, baselineHash }: { questions: Question[]; baselineHash: string }) {
  const ids = useId();
  const [review, setReview] = useState<Review>(() => loadReview(questions, baselineHash, store()) ?? emptyReview(baselineHash));
  const [earlier] = useState(() => unopenedReview(questions, baselineHash, store()));
  const [openId, setOpenId] = useState(questions[0].id);
  const [drafts, setDrafts] = useState(false);
  const [notice, setNotice] = useState("");
  const [kept, setKept] = useState(true);
  const [clearing, setClearing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const touched = useRef(false);

  useEffect(() => {
    if (!touched.current) return;
    setKept(saveReview(review, store()));
  }, [review]);

  const change = (next: Review) => {
    touched.current = true;
    setNotice("");
    setReview(next);
  };

  const question = questions.find((q) => q.id === openId) ?? questions[0];
  const mine = review.readings[question.id] ?? {};
  const suggested = useMemo(() => draftReadings(question), [question]);
  const apart = tellingApart(question, mine);
  const blank = isEmpty(review);

  const open = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.size > 200_000) return setNotice("That file is too large to be a review saved here. Your readings are unchanged.");
    const parsed = parseReview(await chosen.text(), questions, baselineHash);
    if (parsed.ok === false) return setNotice(`${parsed.reason} Your readings are unchanged.`);
    change({ ...parsed.review, baselineHash });
    setNotice(parsed.olderData ? "Review opened. It was made with an earlier version of the data, so check it again." : "Review opened.");
  };

  const clear = () => {
    try {
      store()?.removeItem(REVIEW_KEY);
    } catch {
      /* A store that cannot be reached holds nothing to remove. */
    }
    touched.current = false;
    setReview(emptyReview(baselineHash));
    setClearing(false);
    setNotice("Your readings and notes are cleared.");
  };

  return (
    <div className="fl-book">
      {earlier && (
        <div className="fl-earlier">
          <p>This browser holds readings made with a different version of this page, and they cannot be opened here. Your next change will replace them, so save them first if you want them.</p>
          <button type="button" className="fl-button" onClick={() => saveFile(earlier, "futures-lab-review-earlier.json")}>Save the earlier readings as a file</button>
        </div>
      )}
      <fieldset className="fl-filter fl-questions">
        <legend>Question</legend>
        {questions.map((q) => (
          <label key={q.id}>
            <input type="radio" name="question" checked={q.id === question.id} onChange={() => setOpenId(q.id)} />
            <span>{q.title}</span>
          </label>
        ))}
      </fieldset>

      <h3>{question.title}</h3>
      <ul className="fl-answers">
        {question.hypotheses.map((h) => (
          <li key={h.id}><strong>{h.name}.</strong> If so: {h.expect.charAt(0).toLowerCase() + h.expect.slice(1)}</li>
        ))}
      </ul>

      <label className="fl-check">
        <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />
        Show a drafted reading beside mine. It was written with AI assistance and nobody has reviewed it.
      </label>

      <div className="fl-scroll" tabIndex={0} role="region" aria-label={`Findings for: ${question.title}`}>
        <table className="fl-matrix">
          <thead>
            <tr>
              <th scope="col">Finding</th>
              {question.hypotheses.map((h) => <th key={h.id} scope="col">{h.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {question.evidence.map((item) => (
              <tr key={item.id} data-apart={apart.includes(item.id) || undefined}>
                <th scope="row">{item.text} <Sources ids={item.sources} /></th>
                {question.hypotheses.map((h) => {
                  const id = `${ids}${question.id}-${item.id}-${h.id}`;
                  const reading = mine[item.id]?.[h.id];
                  return (
                    <td key={h.id} data-reading={reading} data-label={h.name}>
                      <select
                        id={id}
                        aria-label={`How does this finding bear on “${h.name}”? ${item.text}`}
                        value={reading ?? ""}
                        onChange={(e) => change(setReading(review, question.id, item.id, h.id, (e.target.value || null) as Reading | null))}
                      >
                        <option value="">Not read yet</option>
                        {ORDER.map((r) => <option key={r} value={r}>{READINGS[r].mark} {READINGS[r].label}</option>)}
                      </select>
                      {drafts && <span className="fl-draft">Draft: {READINGS[suggested[item.id][h.id]].label.toLowerCase()}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Your count, not a score</th>
              {question.hypotheses.map((h) => {
                const n = tally(question, mine, h.id);
                return <td key={h.id} data-label={h.name}>{n.fits} fit, {n.against} against{n.unread > 0 && <>, {n.unread} unread</>}</td>;
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="fl-reading">
        <p>
          <strong>
            {apart.length === 0
              ? "So far none of your readings tells the answers apart."
              : `${apart.length} of ${question.evidence.length} findings, as you read them, tell the answers apart.`}
          </strong>{" "}
          A finding that fits every answer equally is no help in choosing between them.
        </p>
        <p><strong>What would help most:</strong> {question.wouldSettle}</p>
      </div>

      <label className="fl-note" htmlFor={`${ids}note`}>Your notes on this question</label>
      <textarea id={`${ids}note`} rows={4} maxLength={MAX_NOTE} value={review.notes[question.id] ?? ""} onChange={(e) => change(setNote(review, question.id, e.target.value))} />

      <div className="fl-book-actions">
        <button type="button" className="fl-button" disabled={blank} onClick={() => saveFile(serializeReview(review))}>Save review as a file</button>
        <button type="button" className="fl-button" onClick={() => file.current?.click()}>Open a saved review</button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Choose a saved review" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
        {clearing ? (
          <span role="group" aria-label="Clear your readings?">
            <button type="button" className="fl-button" onClick={clear}>Clear every question</button>
            <button type="button" className="fl-button" autoFocus onClick={() => setClearing(false)}>Keep them</button>
          </span>
        ) : (
          <button type="button" className="fl-button" disabled={blank} onClick={() => setClearing(true)}>Clear</button>
        )}
      </div>
      <p className="fl-book-note" role="status">{notice || (kept ? "Your readings stay in this browser. Nothing is sent anywhere." : "This browser will not keep your readings. Save them as a file before you leave.")}</p>
    </div>
  );
}
