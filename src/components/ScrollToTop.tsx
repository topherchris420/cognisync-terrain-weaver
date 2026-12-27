import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Resets the scroll position when navigating to a new view.
 *
 * BrowserRouter keeps the previous page's scroll offset, so following a footer
 * link opened the next page scrolled to its bottom. A push on the same path is a
 * new view too: the outline and its brief are both /brief. Back/forward (POP) is left
 * alone -- the browser's native scroll restoration handles history traversal.
 */
export function ScrollToTop() {
  const { key, pathname } = useLocation();
  const navigationType = useNavigationType();

  const previous = useRef<string>();
  useEffect(() => {
    const samePath = previous.current === pathname;
    previous.current = pathname;
    // A slider may replace the query after a push. It is still the same view.
    if (navigationType === "PUSH" || (navigationType === "REPLACE" && !samePath)) window.scrollTo(0, 0);
  }, [key, pathname, navigationType]);

  return null;
}
