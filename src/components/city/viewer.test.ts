import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";
import viewer from "./viewer.html?raw";

it("gives a slow street time to load and lets Recenter cancel even a late arrival", async () => {
  vi.useFakeTimers();
  try {
    const doc = new DOMParser().parseFromString(viewer, "text/html");
    const button = (id: string) => doc.querySelector<HTMLButtonElement>(id)!;
    const status = doc.querySelector("#status")!;
    const events = new EventTarget();
    const parent = { postMessage: vi.fn() };
    let arrive!: (walker: { held: Set<string> }) => void;
    const city = {
      leave: vi.fn(), goTo: vi.fn(), time: vi.fn(), tour: vi.fn(),
      explore: () => new Promise((resolve) => { arrive = resolve; }),
    };
    const source = doc.querySelector("script")!.textContent!.replace(
      'import("https://opencities.dev/opencities.js")', "mockSDK",
    );
    runInNewContext(source, {
      document: doc, parent, setTimeout, clearTimeout,
      addEventListener: events.addEventListener.bind(events),
      mockSDK: { mountCity: (_map: unknown, options: { onReady: (view: typeof city) => void }) => options.onReady(city) },
    });
    const stop = { id: "first", at: [38.877, -77.01] };
    events.dispatchEvent(Object.assign(new Event("message"), {
      source: parent, data: { type: "start", stops: [stop], id: stop.id },
    }));
    await vi.advanceTimersByTimeAsync(0);
    const walk = button("#mode");
    expect(walk.disabled).toBe(false);
    walk.click();
    await vi.advanceTimersByTimeAsync(100_000);
    expect(walk.disabled).toBe(true);
    expect(status.textContent).toMatch(/Recenter to cancel/);
    arrive({ held: new Set() });
    await vi.advanceTimersByTimeAsync(0);
    expect(walk.textContent).toBe("Overhead");
    button("#home").click();
    walk.click();
    expect(walk.disabled).toBe(true);
    button("#home").click();
    arrive({ held: new Set() });
    await vi.advanceTimersByTimeAsync(100_000);
    expect(walk.textContent).toBe("Walk here");
    expect(walk.disabled).toBe(false);
    expect(status.textContent).toMatch(/Drag to pan/);
    expect(city.goTo).toHaveBeenLastCalledWith(stop.at, 245);
  } finally {
    vi.useRealTimers();
  }
});
