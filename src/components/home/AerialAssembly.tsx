import { useEffect, useRef, type RefObject } from "react";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type ImageBox = { x: number; y: number; w: number; h: number };
type Layers = { field: HTMLCanvasElement; trace: HTMLCanvasElement; key: string };

/** Stable cells make scrolling reversible, with no random flicker or idle loop. */
function noise(index: number, salt: number) {
  const x = Math.sin((index + salt * 121) * 127.1 + 42.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Both glyph fields are rasterized only when the aperture or photo changes.
 * The trace uses the actual responsive photo's brightness and local contrast:
 * parked cars, asphalt, buildings and shadows become legible in the same
 * coordinates where the photograph will emerge. This is an editorial image
 * treatment, never inferred terrain, classified land cover or elevation.
 */
function makeLayers(img: HTMLImageElement, box: ImageBox, w: number, h: number, dpr: number, key: string): Layers | null {
  const cell = w < 640 ? 9 : 14;
  const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const sample = document.createElement("canvas");
  sample.width = cols;
  sample.height = rows;
  const s = sample.getContext("2d");
  if (!s) return null;
  let pixels: Uint8ClampedArray;
  try {
    s.drawImage(img, box.x / cell, box.y / cell, box.w / cell, box.h / cell);
    pixels = s.getImageData(0, 0, cols, rows).data;
  } catch {
    // Image sampling is decorative. Keep the ordinary photo if it fails.
    return null;
  }
  const layer = () => {
    const c = document.createElement("canvas");
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    return c;
  };
  const field = layer(), trace = layer();
  const f = field.getContext("2d"), t = trace.getContext("2d");
  if (!f || !t) return null;
  for (const ctx of [f, t]) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `500 ${cell * .93}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }

  const lum = (i: number) => (pixels[i * 4] * .2126 + pixels[i * 4 + 1] * .7152 + pixels[i * 4 + 2] * .0722) / 255;
  for (let i = 0; i < cols * rows; i++) {
    const cx = (i % cols + .5) * cell, cy = (Math.floor(i / cols) + .5) * cell;
    const digit = noise(i, 4) > .5 ? "1" : "0";
    const seed = noise(i, 2);
    f.fillStyle = seed > .78 ? "#effaf6" : "#c1d5d4";
    f.globalAlpha = .34 + .65 * noise(i, 3);
    f.fillText(digit, cx, cy);

    const a = pixels[i * 4 + 3] / 255;
    const l = lum(i);
    const right = i % cols < cols - 1 ? lum(i + 1) : l;
    const below = i < cols * (rows - 1) ? lum(i + cols) : l;
    const edge = Math.min(1, (Math.abs(l - right) + Math.abs(l - below)) * 2.3);
    const value = Math.pow(l, 1.3);
    // Shadow becomes negative space; bright car roofs and lot lines retain
    // dense luminous digits. A few dim cells keep texture in the asphalt.
    t.fillStyle = l > .52 ? "#f0f5ed" : "#86b8bb";
    t.globalAlpha = a * clamp(.025 + value * .96 + edge * .50);
    if (t.globalAlpha > .045) t.fillText(digit, cx, cy);
  }
  return { field, trace, key };
}

/** A scroll-scrubbed, full-aperture transition from binary to the real Queens
 * aerial. No third-party animation assets, simulated survey data or autoplay.
 */
export function AerialAssembly({ photo, first }: {
  photo: RefObject<HTMLImageElement>;
  first: RefObject<HTMLDivElement>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = ref.current, wrap = surface.current, img = photo.current, step = first.current;
    if (!canvas || !wrap || !img || !step) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let layers: Layers | null = null;
    let painted: { key: string; progress: number } | null = null;
    let failedKey: string | null = null;
    const hide = () => {
      wrap.style.opacity = "0";
      wrap.dataset.phase = "photo";
      wrap.parentElement?.style.removeProperty("--arrival-scrim");
      painted = null;
    };
    const draw = () => {
      frame = 0;
      const rect = step.getBoundingClientRect();
      const aperture = canvas.getBoundingClientRect();
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const raw = clamp((aperture.top - rect.top) / Math.max(1, rect.height - h * .55));
      // At the end the actual image, credit and mapped outline own the scene.
      if (reduce.matches || raw >= 1 || rect.bottom <= aperture.top || !w || !h || !img.complete || !img.naturalWidth) {
        hide();
        return;
      }
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      const actual = img.getBoundingClientRect();
      const box = { x: actual.left - aperture.left, y: actual.top - aperture.top, w: actual.width, h: actual.height };
      if (box.w <= 0 || box.h <= 0) { hide(); return; }
      const key = [w, h, dpr, img.currentSrc || img.src, img.naturalWidth, img.naturalHeight,
        ...Object.values(box).map(v => Math.round(v * 10) / 10)].join("|");
      if (failedKey === key) { hide(); return; }
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        painted = null;
      }
      if (layers?.key !== key) {
        layers = makeLayers(img, box, w, h, dpr, key);
        painted = null;
      }
      if (!layers) { failedKey = key; hide(); return; }
      // An unchanged frame (including duplicate scroll/resize notifications)
      // needs no pixel work. Unlike the old plateau, actual scroll advances
      // the composition from the start, and revisiting a position is exact.
      const p = Math.round(raw * 1000) / 1000;
      if (painted?.key === key && painted.progress === p) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#090d10";
      ctx.fillRect(0, 0, w, h);
      const resolve = ramp(p, .04, .53);
      const emerge = ramp(p, .43, .87);
      const disappear = ramp(p, .65, .99);
      // The shot gently settles to the original registered aerial. The
      // luminance trace and the photo share this exact transform, so car
      // rows never shift independently of their source.
      const camera = mix(1.095, 1, ramp(p, .18, .91));
      ctx.save();
      ctx.translate(w * .65, h * .53);
      ctx.scale(camera, camera);
      ctx.translate(-w * .65, -h * .53);
      ctx.globalAlpha = emerge;
      ctx.drawImage(img, box.x, box.y, box.w, box.h);
      ctx.globalAlpha = 1 - resolve;
      ctx.drawImage(layers.field, 0, 0, w, h);
      ctx.globalAlpha = resolve * (1 - disappear);
      ctx.drawImage(layers.trace, 0, 0, w, h);
      ctx.restore();
      ctx.globalAlpha = 1;
      wrap.dataset.phase = p < .20 ? "signal" : p < .53 ? "trace" : "reveal";
      // Blend into the live responsive photograph, rather than a cut.
      wrap.style.opacity = String(1 - ramp(p, .89, 1));
      // Once the introductory copy has moved out of the shot, open up the
      // whole image briefly; restore contrast before the next reading step.
      wrap.parentElement?.style.setProperty("--arrival-scrim", String(1 - .70 * ramp(p, .32, .62) * (1 - ramp(p, .79, 1))));
      painted = { key, progress: p };
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const invalidate = () => { layers = null; painted = null; failedKey = null; request(); };
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(request) : null;
    resize?.observe(wrap);
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request, { passive: true });
    img.addEventListener("load", invalidate);
    canvas.addEventListener("contextrestored", invalidate);
    reduce.addEventListener("change", request);
    request();
    return () => {
      cancelAnimationFrame(frame);
      wrap.parentElement?.style.removeProperty("--arrival-scrim");
      resize?.disconnect();
      removeEventListener("scroll", request);
      removeEventListener("resize", request);
      img.removeEventListener("load", invalidate);
      canvas.removeEventListener("contextrestored", invalidate);
      reduce.removeEventListener("change", request);
    };
  }, [first, photo]);

  return (
    <div className="story-survey story-assembly" ref={surface} aria-hidden="true">
      <canvas ref={ref} />
      <span className="story-survey-label">01 / SIGNAL TO SITE<br />FLUSHING, QUEENS</span>
    </div>
  );
}
