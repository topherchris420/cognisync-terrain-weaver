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
  const ctx = {
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
    fill: vi.fn(), stroke: vi.fn(), save: vi.fn(), restore: vi.fn(),
    clip: vi.fn(), transform: vi.fn(), drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(38 * 26 * 4).fill(150) })),
    setTransform: vi.fn(), clearRect: vi.fn(), fillText: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  let frame = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    callbacks.set(++frame, cb);
    return frame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
  const { container } = render(<Harness />);
  const step = container.querySelector("[data-testid=first-step]")!;
  const canvas = container.querySelector("canvas")!;
  const photo = container.querySelector("img")!;
  let top = 0, width = 600, source = "desktop";
  Object.defineProperties(canvas, {
    clientWidth: { get: () => width }, clientHeight: { get: () => 500 },
  });
  Object.defineProperties(photo, {
    complete: { get: () => true }, naturalWidth: { get: () => 1200 },
    naturalHeight: { get: () => 800 }, currentSrc: { get: () => source },
  });
  vi.spyOn(step, "getBoundingClientRect").mockImplementation(() => box(900, 800, top));
  vi.spyOn(photo, "getBoundingClientRect").mockImplementation(() => box(900, 600, top));
  vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(() => box(width, 500));
  const flush = (time: number) => act(() => {
    const pending = [...callbacks.values()];
    callbacks.clear();
    pending.forEach((cb) => cb(time));
  });
  const scroll = (y: number, time: number) => {
    top = -y;
    act(() => window.dispatchEvent(new Event("scroll")));
    flush(time);
  };
  flush(0);
  flush(1600);
  return { ctx, scroll, flush, photo, canvas, setWidth: (w: number) => { width = w; },
    setSource: (s: string) => { source = s; } };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("aerial assembly paint invalidation", () => {
  it("does not repaint the settled plate for scroll events that leave its projection unchanged", () => {
    const { ctx, scroll } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    expect(paints).toBeGreaterThan(0);
    const plate = ctx.fillText.mock.calls.slice(-988);
    const glyphs = ctx.fillText.mock.calls.length;
    // Twenty successive shallow-scroll frames exercise the actual effect.
    for (let n = 1; n <= 20; n++) scroll(n * 7.5, 1700 + n * 16);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints);
    expect(ctx.fillText).toHaveBeenCalledTimes(glyphs);
    scroll(380, 2100);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 1);
    scroll(150, 2200);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 2);
    expect(ctx.fillText.mock.calls.slice(-988)).toEqual(plate);
  });

  it("repaints after a responsive image swap or canvas resize, even at the same progress", () => {
    const { ctx, scroll, flush, photo, setWidth, setSource } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    setSource("phone");
    act(() => photo.dispatchEvent(new Event("load")));
    flush(1700);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 1);
    setWidth(450);
    act(() => window.dispatchEvent(new Event("resize")));
    flush(1800);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 2);
    scroll(100, 1900);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 2);
  });

  it("repaints a restored canvas context and respects the same progress afterwards", () => {
    const { ctx, canvas, flush, scroll } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    act(() => canvas.dispatchEvent(new Event("contextrestored")));
    flush(1700);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 1);
    scroll(100, 1800);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 1);
  });

  it("continues to repaint the final photo-registration phase", () => {
    const { ctx, scroll } = setup();
    const paints = ctx.clearRect.mock.calls.length;
    scroll(490, 1700);
    scroll(510, 1800);
    expect(ctx.clearRect).toHaveBeenCalledTimes(paints + 2);
  });
});
