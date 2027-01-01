import { useEffect, useState, type ReactNode } from "react";
import type { Indicator } from "@/lib/futures/model";
import { moved, rangeText, valueText } from "@/lib/futures/wording";

const listed = (indicators: Indicator[]) => indicators.map((i) => i.short.charAt(0).toLowerCase() + i.short.slice(1)).join(", ");

/** One row: a link onward, and a button that copies this view. */
function CopyLink({ query, children }: { query: string; children: ReactNode }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => setCopied(null), [query]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}${query && `?${query}`}`);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };
  return (
    <div className="fl-copy">
      {children}
      <button type="button" className="fl-button" onClick={() => void copy()}>Copy link</button>
      <p role="status">{copied === "yes" ? "Link copied. It opens this same view." : copied === "no" ? "This browser did not allow copying. The link is in the address bar." : ""}</p>
    </div>
  );
}

/** What the future on the table moves from today. Every measure is here, in one fixed order, so nothing is ranked. */
export function Changes({ name, today, indicators, query }: { name: string; today: boolean; indicators: Indicator[]; query: string }) {
  const { changed, same, close } = moved(indicators);
  return (
    <section className="fl-changes" aria-labelledby="changes-title">
      <h2 id="changes-title">{today ? "Today" : `${name}, compared with today`}</h2>
      {today ? (
        <p>Nothing is changed yet. Put a future on the table, or make your own, and what moves is listed here.</p>
      ) : changed.length === 0 ? (
        <p>Nothing moves from today yet.</p>
      ) : (
        <ul>
          {changed.map((i) => (
            <li key={i.id}>
              <span>{i.short}</span>
              <span className="fl-moved">
                <span className="fl-from">{rangeText(i.today, i.unit).replace(" GWh", "")}<span className="sr-only"> today, </span></span>
                <span className="fl-to">{valueText(i)}<span className="sr-only"> in {name}</span></span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!today && changed.length > 0 && same.length > 0 && <p className="fl-unmoved">Same as today: {listed(same)}.</p>}
      {!today && changed.length > 0 && close.length > 0 && <p className="fl-unmoved">About the same: {listed(close)}.</p>}
      <CopyLink query={query}>
        <a href="#compare">{today ? "See every future" : "See why, side by side"}</a>
      </CopyLink>
    </section>
  );
}
