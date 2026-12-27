import { useEffect } from "react";

/** Project records stay in memory. Warn before a page reload or an in-app
 * link would discard an edited study. Let the browser handle new tabs and
 * leave downloads, keyboard shortcuts and in-page navigation alone. */
export function useStudyChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(".dr-page a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      if (link.origin !== location.origin || (link.pathname === location.pathname && link.search === location.search)) return;
      if (!discard()) event.preventDefault();
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
    };
  }, [dirty]);
  return () => !dirty || discard();
}

function discard() {
  return window.confirm("Leave this study and discard unsaved changes? To keep them, cancel and choose Save study.");
}
