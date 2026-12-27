import { transferableAbortController } from "node:util";
import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ScrollToTop } from "./ScrollToTop";

const scrollTo = vi.fn();
beforeEach(() => {
  // React Router uses Node's Request in jsdom. Give it the matching native
  // AbortController so Node 24 accepts the signal during real navigation.
  vi.stubGlobal("AbortController", transferableAbortController().constructor);
  scrollTo.mockClear();
  vi.stubGlobal("scrollTo", scrollTo);
});
afterEach(() => vi.unstubAllGlobals());

const start = () => {
  const router = createMemoryRouter([{ path: "*", element: <ScrollToTop /> }], { initialEntries: ["/brief"], future: { v7_relativeSplatPath: true } });
  render(<RouterProvider router={router} future={{ v7_startTransition: true }} />);
  scrollTo.mockClear();
  return router;
};

it("starts a new view at the top, on another path or the same one", async () => {
  const router = start();
  await act(() => router.navigate("/sites"));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  await act(() => router.navigate("/sites?view=next"));
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it("stays put while a slider rewrites the address, and leaves Back to the browser", async () => {
  const router = start();
  await act(() => router.navigate("/brief?outline=a"));
  scrollTo.mockClear();
  await act(() => router.navigate("/brief?outline=a&garden=9", { replace: true }));
  await act(() => router.navigate("/brief?outline=a&garden=10", { replace: true }));
  await act(() => router.navigate(-1));
  expect(scrollTo).not.toHaveBeenCalled();
});
