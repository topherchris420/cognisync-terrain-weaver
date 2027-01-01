import * as THREE from "three";
import type { FuturesScene } from "@/lib/futures/types";
import { ringArea } from "@/lib/futures/placement";

/** One scene unit is 100 metres. x is east, −z is north, y is up. */
export const M = 0.01;

const openRing = (ring: number[], unitM: number): THREE.Vector2[] => {
  const points: THREE.Vector2[] = [];
  const last = ring.length - 2;
  const closed = ring[0] === ring[last] && ring[1] === ring[last + 1];
  for (let i = 0; i < ring.length - (closed ? 2 : 0); i += 2) points.push(new THREE.Vector2(ring[i] * unitM * M, ring[i + 1] * unitM * M));
  if (ringArea(ring) < 0) points.reverse();
  return points;
};

/**
 * Every building as one mesh. `aBuilding` is its index, which the shader uses
 * to look up what this future does to it; `aWall` is the position on a wall
 * in metres, with a negative height marking a roof.
 */
export function buildingsGeometry(scene: FuturesScene): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const building: number[] = [];
  const wall: number[] = [];
  const index: number[] = [];
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, id: number, u: number, v: number) => {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    building.push(id);
    wall.push(u, v);
    return position.length / 3 - 1;
  };
  scene.buildings.forEach(([, , heightM, , ring], id) => {
    const points = openRing(ring, scene.unitM);
    if (points.length < 3) return;
    const top = heightM * M;
    let along = 0;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      const length = a.distanceTo(b);
      if (length === 0) return;
      const nx = (b.y - a.y) / length;
      const nz = (b.x - a.x) / length;
      const u0 = along / M;
      const u1 = (along + length) / M;
      const v0 = push(a.x, 0, -a.y, nx, 0, nz, id, u0, 0);
      push(b.x, 0, -b.y, nx, 0, nz, id, u1, 0);
      push(b.x, top, -b.y, nx, 0, nz, id, u1, heightM);
      push(a.x, top, -a.y, nx, 0, nz, id, u0, heightM);
      index.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
      along += length;
    });
    const roof = points.map((p) => push(p.x, top, -p.y, 0, 1, 0, id, 0, -1));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) index.push(roof[a], roof[b], roof[c]);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("aBuilding", new THREE.Float32BufferAttribute(building, 1));
  geometry.setAttribute("aWall", new THREE.Float32BufferAttribute(wall, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The land as a slab standing above the harbor: a flat top and its edge. */
export function landGeometry(scene: FuturesScene, depth: number): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const radius = scene.radiusM * M;
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    uv.push((x + radius) / (2 * radius), (radius - z) / (2 * radius));
    return position.length / 3 - 1;
  };
  for (const ring of scene.land) {
    const points = openRing(ring, scene.unitM);
    const top = points.map((p) => push(p.x, 0, -p.y, 0, 1, 0));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) index.push(top[a], top[b], top[c]);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      const length = a.distanceTo(b) || 1;
      const nx = (b.y - a.y) / length;
      const nz = (b.x - a.x) / length;
      const v = push(a.x, -depth, -a.y, nx, 0, nz);
      push(b.x, -depth, -b.y, nx, 0, nz);
      push(b.x, 0, -b.y, nx, 0, nz);
      push(a.x, 0, -a.y, nx, 0, nz);
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A standing ribbon along the waterfront lines, for the gate. Height is set by scaling. */
export function gateGeometry(scene: FuturesScene): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const line of scene.waterfront) {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, ay, bx, by] = [line[i], line[i + 1], line[i + 2], line[i + 3]].map((n) => n * scene.unitM * M);
      const v = position.length / 3;
      position.push(ax, 0, -ay, bx, 0, -by, bx, 1, -by, ax, 1, -ay);
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}
