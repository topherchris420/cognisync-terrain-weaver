import { useEffect, useRef, type RefObject } from "react";

type Point = { x: number; y: number };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function drawFace(ctx: CanvasRenderingContext2D, points: Point[], fill: string, stroke?: string) {
  ctx.beginPath();
  points.forEach(({ x, y }, i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

/** Paint an image rectangle onto a rotated floor. The two triangles are perspective approximations. */
function paintImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, corners: Point[]) {
  const [a, b, c, d] = corners;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const tri = (p: Point, q: Point, r: Point, second: boolean) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.clip();
    if (!second) ctx.transform((q.x - p.x) / w, (q.y - p.y) / w, (r.x - p.x) / h, (r.y - p.y) / h, p.x, p.y);
    else ctx.transform((p.x - q.x) / w, (p.y - q.y) / w, (p.x - r.x) / h, (p.y - r.y) / h, q.x + r.x - p.x, q.y + r.y - p.y);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  };
  tri(a, b, d, false);
  tri(c, d, b, true);
}

/** An editorial 3D study of photo pixels, not survey data, LiDAR, or estimated elevations. */
export function AerialAssembly({ photo, first }: {
  photo: RefObject<HTMLImageElement>;
  first: RefObject<HTMLDivElement>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const wrap = surface.current;
    const img = photo.current;
    const step = first.current;
    if (!canvas || !wrap || !img || !step) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const cols = 38;
    const rows = 26;
    const bits = Array.from({ length: cols * rows }, (_, i) => {
      const hash = (n: number) => {
        const x = Math.sin((i + n * 121) * 127.1 + 42.7) * 43758.5453;
        return x - Math.floor(x);
      };
      return { u: (i % cols + 0.5) / cols, v: (Math.floor(i / cols) + 0.5) / rows,
        x: hash(1), y: hash(2), z: hash(3), bit: hash(4) > 0.5 ? "1" : "0" };
    });
    let frame = 0;
    let start: number | null = null;
    let mounted = true;
    let pixels: Uint8ClampedArray | null = null;
    let imageKey = "";
    // Once the opening has settled, shallow scrolling holds the same projection.
    // Retain that exact painted bitmap until progress, dimensions or imagery change.
    // Do not cache the later photo-registration phase: it follows live DOM geometry.
    let heldPlate: { w: number; h: number; dpr: number; imageKey: string } | null = null;
    const draw = (now: number) => {
      frame = 0;
      if (reduce.matches || !mounted) {
        wrap.style.opacity = "0";
        return;
      }
      const rect = step.getBoundingClientRect();
      const nav = Math.max(0, step.offsetTop + (step.parentElement?.parentElement?.offsetTop ?? 0));
      const scroll = clamp(Math.max(0, nav - rect.top) / Math.max(1, rect.height * .78));
      if (scroll >= 1 || rect.bottom < 0) {
        wrap.style.opacity = "0";
        return;
      }
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        heldPlate = null;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      if (start === null) start = now;
      const age = now - start;
      const p = Math.max(ramp(age, 180, 1550) * .48, scroll);
      wrap.style.opacity = String(1 - ramp(p, .91, 1));
      if (img.complete && img.naturalWidth && imageKey !== img.currentSrc) {
        imageKey = img.currentSrc;
        const sampler = document.createElement("canvas");
        sampler.width = cols;
        sampler.height = rows;
        const sample = sampler.getContext("2d");
        if (sample) {
          sample.drawImage(img, 0, 0, cols, rows);
          pixels = sample.getImageData(0, 0, cols, rows).data;
        }
      }

      if (p === .48 && heldPlate?.w === w && heldPlate.h === h && heldPlate.dpr === dpr && heldPlate.imageKey === imageKey) return;
      heldPlate = null;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const group = ramp(p, .03, .48);
      const flatten = ramp(p, .46, .78);
      // Register the projected texture to the real responsive image, including CSS
      // zoom, translation and the narrower art-directed phone crop.
      const registration = ramp(p, .65, .91);
      const actual = img.getBoundingClientRect();
      const aperture = canvas.getBoundingClientRect();
      const elevation = Math.sin(Math.PI * ramp(p, .12, .9));
      const scale = Math.min(w * .89, h * 1.08);
      const tilt = mix(.59, 1.45, flatten);
      const yaw = mix(-.24, 0, flatten);
      const project = (u: number, v: number, z = 0): Point => {
        const x = (u - .5) * scale;
        const y = (v - .5) * scale * .72;
        const rx = x * Math.cos(yaw) - y * Math.sin(yaw);
        const ry = x * Math.sin(yaw) + y * Math.cos(yaw);
        const depth = ry * Math.cos(tilt) + z * Math.sin(tilt);
        const lens = 1 / (1 - depth / (scale * 2.3));
        return {
          x: mix(w * .52 + rx * lens, actual.left - aperture.left + u * actual.width, registration),
          y: mix(h * .54 + (ry * Math.sin(tilt) - z * Math.cos(tilt)) * lens,
            actual.top - aperture.top + v * actual.height, registration),
        };
      };
      if (p > .18) {
        const corners = [project(0, 0), project(1, 0), project(1, 1), project(0, 1)];
        const thickness = scale * .025 * (1 - flatten);
        drawFace(ctx, [corners[2], corners[3], project(0, 1, -thickness), project(1, 1, -thickness)], "#15434a", "#559ca5");
        drawFace(ctx, corners, "#102226", "#77d5d5");
        if (pixels) {
          ctx.globalAlpha = mix(.16, 1, ramp(p, .29, .77));
          ctx.filter = p > .88 ? getComputedStyle(img).filter : "none";
          paintImage(ctx, img, corners);
          ctx.filter = "none";
          ctx.globalAlpha = 1;
        }
      }

      // Back-to-front on the depth axis; brighter photo pixels lift into taller, purely illustrative blocks.
      bits.forEach((b, i) => {
        const j = i * 4;
        const lum = pixels ? (pixels[j] + pixels[j + 1] * 2 + pixels[j + 2]) / 4 : 80 + b.z * 110;
        const du = .8 / cols, dv = .8 / rows;
        const z = elevation * scale * (.019 + lum / 255 * .105) * ramp(p, .20, .48);
        const q = project(b.u, b.v, z);
        if (i % 3 === 0 && lum > 73 && z > 2) {
          const a = project(b.u - du, b.v - dv, z), c = project(b.u + du, b.v + dv, z);
          const left = project(b.u - du, b.v + dv, z), right = project(b.u + du, b.v - dv, z);
          const lowLeft = project(b.u - du, b.v + dv), lowRight = project(b.u + du, b.v + dv);
          ctx.globalAlpha = elevation * ramp(p, .20, .43) * .84;
          drawFace(ctx, [left, c, lowRight, lowLeft], "#164653");
          drawFace(ctx, [right, c, lowRight, project(b.u + du, b.v - dv)], "#1b5963");
          drawFace(ctx, [a, right, c, left], `rgb(${48+lum*.3} ${94+lum*.4} ${104+lum*.4})`);
        }
        const gather = ramp(group, b.z * .27, .72 + b.z * .28);
        const x = mix((b.u + (b.x - .5) * .020) * w, q.x, gather);
        const y = mix((b.v + (b.y - .5) * .024) * h, q.y, gather);
        ctx.globalAlpha = (.26 + b.z * .71) * (1 - ramp(p, .52, .91));
        ctx.fillStyle = b.bit === "1" ? "#c8ffff" : "#6eaeb8";
        ctx.font = `${Math.max(8, Math.min(15, w / 56))}px ui-monospace, monospace`;
        ctx.fillText(b.bit, x, y);
      });
      ctx.globalAlpha = 1;
      if (p === .48) heldPlate = { w, h, dpr, imageKey };
      if (age < 1580 && scroll < .48) frame = requestAnimationFrame(draw);
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(request) : null;
    resize?.observe(wrap);
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request, { passive: true });
    const invalidatePlate = () => {
      heldPlate = null;
      request();
    };
    img.addEventListener("load", invalidatePlate);
    canvas.addEventListener("contextrestored", invalidatePlate);
    reduce.addEventListener("change", request);
    request();
    return () => {
      mounted = false;
      cancelAnimationFrame(frame);
      resize?.disconnect();
      removeEventListener("scroll", request);
      removeEventListener("resize", request);
      img.removeEventListener("load", invalidatePlate);
      canvas.removeEventListener("contextrestored", invalidatePlate);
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
