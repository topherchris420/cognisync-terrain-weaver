import { useEffect, useRef } from "react";

/** Calls back with the id a link inside the page points at: on arrival, when it changes, and when the same link is followed again. */
export function useHashTarget(reveal: (id: string) => void) {
  const latest = useRef(reveal);
  latest.current = reveal;
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.slice(1);
      if (id) latest.current(id);
    };
    // Following a link that is already in the address changes nothing, so no hashchange comes.
    const again = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (link && link.getAttribute("href") === window.location.hash) go();
    };
    go();
    window.addEventListener("hashchange", go);
    document.addEventListener("click", again);
    return () => {
      window.removeEventListener("hashchange", go);
      document.removeEventListener("click", again);
    };
  }, []);
}
