import { useEffect, useReducer, useRef, type Dispatch } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import { readView, writeView } from "@/lib/futures/link";
import { openSession, reduce, type LabAction, type LabSession } from "@/lib/futures/session";
import type { FuturesBaseline } from "@/lib/futures/types";

/** Some browsers refuse an address that is rewritten at every step of a drag. */
const WRITE_EVERY_MS = 300;

/** The page holds the view, and the address follows it. Going back, or opening a link, leads the other way. */
export function useLabSession(baseline: FuturesBaseline): [LabSession, Dispatch<LabAction>] {
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  const arrivedBy = useNavigationType();
  const [session, dispatch] = useReducer(reduce, null, () => openSession(readView(params, baseline)));

  const wanted = writeView(session.view).toString();
  /** The view the address stands for, and the address as it was last read or written. */
  const standsFor = useRef(wanted);
  const address = useRef(params.toString());
  const writtenAt = useRef(0);

  useEffect(() => {
    const now = params.toString();
    // This page only ever replaces its address, so anything else came from outside.
    if (arrivedBy === "REPLACE" || now === address.current) return;
    const view = readView(params, baseline);
    address.current = now;
    standsFor.current = writeView(view).toString();
    dispatch({ type: "open", view });
  }, [key, arrivedBy, params, baseline]);

  useEffect(() => {
    if (wanted === standsFor.current) return;
    const write = () => {
      writtenAt.current = Date.now();
      standsFor.current = wanted;
      address.current = wanted;
      setParams(new URLSearchParams(wanted), { replace: true, preventScrollReset: true });
    };
    const wait = writtenAt.current + WRITE_EVERY_MS - Date.now();
    if (wait <= 0) return write();
    const timer = window.setTimeout(write, wait);
    return () => window.clearTimeout(timer);
  }, [wanted, setParams]);

  return [session, dispatch];
}
