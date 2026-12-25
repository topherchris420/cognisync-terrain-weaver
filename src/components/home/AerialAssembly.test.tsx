import { render, act } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AerialAssembly } from "./AerialAssembly";

const box = (width: number, height: number, top = 0) =>
  ({ x: 0, y: top, left: 0, top, right: width, bottom: top + height, width, height, toJSON: () => ({}) }) as DOMRect;

function Harness() {
  const photo = useRef<HTMLImageElement>(null);
  const first = useRef<HTMLDivElement>(null);
  return <div><div><div ref={first} data-testid="first-step" /></div><img ref={photo} alt="" /><AerialAssembly photo={photo} first={first} /></div>;
}

function setup() {
  const context = () => ({
    fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    drawImage: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), fillText: vi.fn(),
    getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(w * h * 4);
      // A synthetic alternating dark / bright signal, not a real lot.
      for (let i = 0; i < w * h; i++) {
        data.set(i % 2 ? [240, 240, 240, 255] : [0, 0, 0, 255], i * 4);
      }
      return { data };
    }),
  });
  const contexts = new Map<HTMLCanvasElement, ReturnType<typeof context>>();
  const get = (c: HTMLCanvasElement) => {
    if (!contexts.has(c)) contexts.set(c, context());
    return contexts.get(c)!;
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return get(this) as unknown as CanvasRenderingContext2D;
  });
  let frame = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    callbacks.set(++frame, cb);
    return frame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
  let reduced = false;
  const mediaEvents = new Set<() => void>();
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return reduced; },
    addEventListener: (_: string, fn: () => void) => mediaEvents.add(fn),
    removeEventListener: (_: string, fn: () => void) => mediaEvents.delete(fn),
  }));
  const rendered = render(<Harness />);
  const step = rendered.container.querySelector("[data-testid=first-step]")!;
  const canvas = rendered.container.querySelector("canvas")!;
  const photo = rendered.container.querySelector("img")!;
  const wrap = canvas.parentElement!;
  let top = 0, width = 600, source = "desktop", ready = true;
  Object.defineProperties(canvas, {
    clientWidth: { get: () => width }, clientHeight: { get: () => 500 },
  });
  Object.defineProperties(photo, {
    complete: { get: () => ready }, naturalWidth: { get: () => ready ? 1200 : 0 },
    naturalHeight: { get: () => 800 }, currentSrc: { get: () => source },
  });
  vi.spyOn(step, "getBoundingClientRect").mockImplementation(() => box(900, 800, top));
  vi.spyOn(photo, "getBoundingClientRect").mockImplementation(() => box(900, 600, 0));
  vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(() => box(width, 500));
  const flush = (time = 0) => act(() => {
    const pending = [...callbacks.values()];
    callbacks.clear();
    pending.forEach((cb) => cb(time));
  });
  const scroll = (y: number) => {
    top = -y;
    act(() => window.dispatchEvent(new Event("scroll")));
    flush();
  };
  flush();
  const ctx = get(canvas);
  const layerContexts = () => Array.from(contexts.entries()).filter(([c]) => c !== canvas).map(([, val]) => val);
  return { ctx, scroll, flush, photo, canvas, wrap, callbacks, layerContexts, rendered,
    setWidth: (w: number) => { width = w; }, setSource: (s: string) => { source = s; },
    setReady: (r: boolean) => { ready = r; },
    setReduced: (r: boolean) => { reduced = r; act(() => mediaEvents.forEach(fn => fn())); flush(); } };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("aerial assembly from signal to site", () => {
  it("starts with the field and advances on small, successive scrolls instead of autoplay", () => {
    const { ctx, scroll, flush, wrap, callbacks, layerContexts } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    expect(paints).toBe(1);
    expect(wrap.dataset.phase).toBe("signal");
    expect(callbacks.size).toBe(0);
    flush(10_000);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints);
    const cachedGlyphCalls = layerContexts().map(c => c.fillText.mock.calls.length);
    expect(cachedGlyphCalls.filter(n => n > 0)).toHaveLength(2);
    for (let i = 1; i <= 20; i++) scroll(i * 7.5);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 20);
    // The high-resolution glyph layers were not regenerated on any scroll.
    expect(layerContexts().map(c => c.fillText.mock.calls.length)).toEqual(cachedGlyphCalls);
    for (let i = 0; i < 20; i++) scroll(150);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 20);
  });

  it("draws all three phases reversibly and relinquishes the photo at the end", () => {
    const { ctx, scroll, wrap, photo } = setup();
    scroll(180);
    expect(wrap.dataset.phase).toBe("trace");
    const trace = ctx.drawImage.mock.calls.slice(-3);
    scroll(380);
    expect(wrap.dataset.phase).toBe("reveal");
    expect(ctx.drawImage.mock.calls.slice(-3)[0][0]).toBe(photo);
    scroll(530);
    expect(wrap.dataset.phase).toBe("photo");
    expect(wrap.style.opacity).toBe("0");
    scroll(180);
    expect(wrap.dataset.phase).toBe("trace");
    expect(ctx.drawImage.mock.calls.slice(-3)).toEqual(trace);
    expect(wrap.style.opacity).toBe("1");
  });

  it("rasterizes new layers on responsive image swaps, resize and context restoration", () => {
    const { ctx, scroll, flush, photo, canvas, setWidth, setSource, layerContexts } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    const original = layerContexts().length;
    setSource("phone");
    act(() => photo.dispatchEvent(new Event("load")));
    flush();
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 1);
    expect(layerContexts().length).toBe(original + 3);
    setWidth(450);
    act(() => window.dispatchEvent(new Event("resize")));
    flush();
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 2);
    act(() => canvas.dispatchEvent(new Event("contextrestored")));
    flush();
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 3);
    scroll(0);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 3);
  });

  it("returns immediately to the real aerial when reduced motion is selected and restores the scroll scene when deselected", () => {
    const { scroll, wrap, setReduced, callbacks } = setup();
    scroll(180);
    setReduced(true);
    expect(wrap.style.opacity).toBe("0");
    expect(callbacks.size).toBe(0);
    setReduced(false);
    expect(wrap.style.opacity).toBe("1");
    expect(wrap.dataset.phase).toBe("trace");
  });

  it("leaves the actual photo visible if the image is unavailable; a load can rebuild the scene", () => {
    const { scroll, wrap, setReady, flush, photo } = setup();
    setReady(false);
    scroll(100);
    expect(wrap.style.opacity).toBe("0");
    setReady(true);
    act(() => photo.dispatchEvent(new Event("load")));
    flush();
    expect(wrap.style.opacity).toBe("1");
  });

  it("cancels queued frames on unmount", () => {
    const { rendered, callbacks } = setup();
    act(() => window.dispatchEvent(new Event("scroll")));
    expect(callbacks.size).toBe(1);
    rendered.unmount();
    expect(callbacks.size).toBe(0);
  });
});
