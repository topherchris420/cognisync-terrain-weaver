import { useEffect, useRef, useState } from "react";
import { loadFixture, type Fixture } from "@/lib/agri/fixtures";

/** Width of a container, tracked with ResizeObserver so SVG charts stay crisp. */
export function useWidth<T extends HTMLElement>(fallback = 520) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export type FixtureState<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; fixture: Fixture<T> };

export function useFixture<T>(url: string): FixtureState<T> {
  const [state, setState] = useState<FixtureState<T>>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    loadFixture<T>(url, controller.signal)
      .then((fixture) => setState({ status: "ready", fixture }))
      .catch((error: Error) => {
        if (!controller.signal.aborted) setState({ status: "error", message: error.message });
      });
    return () => controller.abort();
  }, [url]);
  return state;
}

