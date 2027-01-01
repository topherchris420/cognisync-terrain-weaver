import * as THREE from "three";
import type { FuturesScene } from "@/lib/futures/types";
import type { Placement } from "@/lib/futures/placement";

type Ctx = CanvasRenderingContext2D;

function canvasFor(size: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) throw new Error("This browser cannot draw on a canvas.");
  return [canvas, ctx];
}

/** Draw in metres from the plate's centre, y north. */
function inMetres(ctx: Ctx, size: number, radiusM: number, draw: () => void) {
  ctx.save();
  const k = size / (2 * radiusM);
  ctx.setTransform(k, 0, 0, -k, size / 2, size / 2);
  draw();
  ctx.restore();
}

function trace(ctx: Ctx, line: number[], unitM: number) {
  ctx.moveTo(line[0] * unitM, line[1] * unitM);
  for (let i = 2; i < line.length; i += 2) ctx.lineTo(line[i] * unitM, line[i + 1] * unitM);
}

const fillRings = (ctx: Ctx, rings: number[][], unitM: number) => {
  ctx.beginPath();
  for (const ring of rings) trace(ctx, ring, unitM);
  ctx.fill();
};

/** What is on record today: land, parks, streets and the neighborhood's edge. */
export function groundCanvas(scene: FuturesScene, size: number): HTMLCanvasElement {
  const [canvas, ctx] = canvasFor(size);
  const { unitM, radiusM } = scene;
  ctx.fillStyle = "#3a2c20";
  ctx.fillRect(0, 0, size, size);
  inMetres(ctx, size, radiusM, () => {
    ctx.fillStyle = "#6b5138";
    fillRings(ctx, scene.boundary, unitM);
    ctx.fillStyle = "#6d6a3a";
    for (const park of scene.parks) fillRings(ctx, [park], unitM);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [inside, widthM, , , line] of scene.streets) {
      ctx.strokeStyle = inside ? "#2a1f17" : "#281d15";
      ctx.lineWidth = Math.max(5, widthM || 9);
      ctx.beginPath();
      trace(ctx, line, unitM);
      ctx.stroke();
    }
    ctx.strokeStyle = "#e3a84f";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (const ring of scene.boundary) trace(ctx, ring, unitM);
    ctx.stroke();
  });
  return canvas;
}

/** What a future changes at street level. Drawn on black and added as light. */
export function paintChanges(ctx: Ctx, scene: FuturesScene, placed: Placement) {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  inMetres(ctx, size, scene.radiusM, () => {
    const stroke = (indexes: number[], style: string, width: number, dash: number[]) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const i of indexes) trace(ctx, scene.streets[i][4], scene.unitM);
      ctx.stroke();
    };
    ctx.lineCap = "butt";
    stroke(placed.walk, "#8a6fc0", 7, [5, 5]);
    stroke(placed.rain, "#a27cf0", 6, []);
  });
}

/** Red: land. Green: the same, blurred, for the glow along the shore. Blue: inside the neighborhood. */
export function maskTexture(scene: FuturesScene, size: number): THREE.CanvasTexture {
  const layer = (rings: number[][]) => {
    const [canvas, ctx] = canvasFor(size);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);
    inMetres(ctx, size, scene.radiusM, () => {
      ctx.fillStyle = "#fff";
      fillRings(ctx, rings, scene.unitM);
    });
    return canvas;
  };
  const land = layer(scene.land);
  const inside = layer(scene.boundary);
  const [small, smallCtx] = canvasFor(Math.round(size / 24));
  smallCtx.imageSmoothingQuality = "high";
  smallCtx.drawImage(land, 0, 0, small.width, small.height);

  const [out, ctx] = canvasFor(size);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  const add = (source: HTMLCanvasElement, tint: string) => {
    const [tinted, t] = canvasFor(size);
    t.imageSmoothingQuality = "high";
    t.drawImage(source, 0, 0, size, size);
    t.globalCompositeOperation = "multiply";
    t.fillStyle = tint;
    t.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(tinted, 0, 0);
  };
  add(land, "#f00");
  add(small, "#0f0");
  add(inside, "#00f");
  const texture = new THREE.CanvasTexture(out);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Ground height in metres, one texel for each cell corner. */
export function heightTexture(scene: FuturesScene): THREE.DataTexture {
  const { size, decimetres } = scene.ground;
  const data = new Uint16Array(size * size);
  // Rows run from the north; texture rows run from the south.
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) data[(size - 1 - r) * size + c] = THREE.DataUtils.toHalfFloat(decimetres[r * size + c] / 10);
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function letterTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = canvasFor(128);
  ctx.font = "600 92px Overpass, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(text, 64, 70);
  return new THREE.CanvasTexture(canvas);
}
