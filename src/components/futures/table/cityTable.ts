import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { waterLevelFt, type FuturePlan, type Stress } from "@/lib/futures/model";
import { alongLine, type Placement } from "@/lib/futures/placement";
import type { FuturesScene } from "@/lib/futures/types";
import { buildingsGeometry, gateGeometry, landGeometry, M } from "./geometry";
import {
  BUILDING_FRAGMENT_COLOR, BUILDING_FRAGMENT_EMISSIVE, BUILDING_FRAGMENT_HEAD, BUILDING_VERTEX_HEAD, BUILDING_VERTEX_MAIN,
  FLOOD_FRAGMENT, HALL_FRAGMENT, HALL_VERTEX, HARBOR_FRAGMENT, SHAFT_FRAGMENT, SHAFT_VERTEX, WATER_VERTEX,
} from "./shaders";
import { groundCanvas, heightTexture, letterTexture, maskTexture, paintChanges } from "./textures";

const FT = 0.3048;
/** A gate at its real height would vanish beside towers, so it is drawn taller. The page says so. */
export const GATE_EXAGGERATION = 5;
const HARBOR_DEPTH = 0.07;
const STATE_WIDTH = 64;
const TREE_SPACING_M = 10;
const MAX_NEW_TREES = 5200;

const GOLD = new THREE.Color("#e3a84f");
const VIOLET = new THREE.Color("#a27cf0");
const DUST = new THREE.Color("#57463a");

interface View {
  turn: number;
  tilt: number;
  zoom: number;
}
/** Where the light comes in: the direction of the hall's tall opening. */
const SUN = new THREE.Vector3(15, 12.5, -24);
const HOME: View = { turn: -0.5, tilt: 0.43, zoom: 1 };
const TILT: [number, number] = [0.2, 1.45];
const ZOOM: [number, number] = [0.42, 1.25];

export interface CityTableOptions {
  /** Still water, no opening move, changes appear at once. */
  still: boolean;
  /** Start on the lighter settings (phones, small screens). */
  light: boolean;
  onLost: () => void;
}

const clamp = (v: number, [low, high]: [number, number]) => Math.min(high, Math.max(low, v));
const ease = (t: number) => 1 - (1 - t) ** 3;

export class CityTable {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 1, 220);
  private composer: EffectComposer | null = null;
  private disposables: Array<{ dispose: () => void }> = [];
  private observers: Array<{ disconnect: () => void }> = [];
  private cleanups: Array<() => void> = [];

  private levels = { uLow: { value: 0.69 }, uHigh: { value: 0.69 }, uNow: { value: 0.69 }, uGate: { value: -100 }, uShow: { value: 1 } };
  private time = { value: 0 };
  private hallLight = { value: 1 };

  private buildingState: THREE.DataTexture;
  private stateFrom: Uint8Array;
  private stateTo: Uint8Array;
  private changesCtx: CanvasRenderingContext2D;
  private changesTexture: THREE.CanvasTexture;
  private changesMaterial: THREE.MeshStandardMaterial;
  private newTrees: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  private pins: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private gate: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  private view: View = { ...HOME };
  private goal: View = { ...HOME };
  private rest: View = { ...HOME };
  private target = { low: 0.69, high: 0.69, gate: 0 };
  private from = { low: 0.69, high: 0.69, gate: 0 };
  private far = 1;
  private changeStart = -1;
  private introStart = -1;
  private frame = 0;
  private last = 0;
  private visible = true;
  private paused: boolean;
  private slowFrames = 0;
  private tier: 0 | 1 | 2;
  private dead = false;

  constructor(private canvas: HTMLCanvasElement, private data: FuturesScene, private options: CityTableOptions) {
    this.paused = options.still;
    this.tier = options.light ? 1 : 2;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const radius = data.radiusM * M;
    const size = options.light ? 1024 : 2048;
    const keep = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };

    /* The hall, and the light it gives to metal. */
    const hallMaterial = keep(new THREE.ShaderMaterial({ vertexShader: HALL_VERTEX, fragmentShader: HALL_FRAGMENT, uniforms: { uLight: this.hallLight }, side: THREE.BackSide, depthWrite: false }));
    const hallGeometry = keep(new THREE.SphereGeometry(100, 48, 32));
    const hall = new THREE.Mesh(hallGeometry, hallMaterial);
    const reflections = new THREE.Scene();
    reflections.add(new THREE.Mesh(hallGeometry, hallMaterial));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const environment = keep(pmrem.fromScene(reflections, 0.03, 1, 200));
    pmrem.dispose();
    this.scene.add(hall);
    this.scene.environment = environment.texture;
    this.scene.environmentIntensity = 0.9;
    this.scene.fog = new THREE.Fog("#1c110a", 42, 130);

    const sun = new THREE.DirectionalLight("#ffc08a", 2.3);
    sun.position.copy(SUN);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(options.light ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 5, far: 70 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, new THREE.HemisphereLight("#a07a58", "#1b4a58", 1.15));
    const fill = new THREE.DirectionalLight("#6fb3c8", 1.1);
    fill.position.set(-20, 9, 18);
    this.scene.add(fill);

    /* Dusty light falling from the opening onto the table. */
    const shaft = keep(new THREE.ShaderMaterial({ vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT, uniforms: { uTime: this.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const sheet = keep(new THREE.PlaneGeometry(1, 1, 1, 1));
    sheet.translate(0, 0.5, 0);
    for (let i = 0; i < 4; i += 1) {
      const beam = new THREE.Mesh(sheet, shaft);
      beam.scale.set(13 + i * 3, 62, 1);
      beam.position.set(-3 + i * 2.2, -1, 3 - i * 1.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN.clone().normalize());
      beam.rotateY(-0.5 + i * 0.5);
      beam.renderOrder = 3;
      this.scene.add(beam);
    }

    /* The table and its brass plate. */
    const tableMaterial = keep(new THREE.MeshStandardMaterial({ color: "#150e0a", roughness: 0.9, metalness: 0, envMapIntensity: 0.2 }));
    const tableTop = new THREE.Mesh(keep(new THREE.CircleGeometry(27, 96)), tableMaterial);
    tableTop.rotation.x = -Math.PI / 2;
    tableTop.position.y = -0.72;
    tableTop.receiveShadow = true;
    const brass = keep(new THREE.MeshStandardMaterial({ color: "#8f6330", roughness: 0.48, metalness: 0.9 }));
    const profile = [[0, -0.7], [1.55, -0.7], [1.5, -0.5], [1.1, -0.36], [1.02, -0.12], [0.92, -0.04], [0.34, -0.04], [0.26, 0.05], [0.04, 0.05], [0, -0.1]].map(([x, y]) => new THREE.Vector2(radius + x, y));
    const rim = new THREE.Mesh(keep(new THREE.LatheGeometry(profile, 180)), brass);
    rim.castShadow = true;
    rim.receiveShadow = true;
    this.scene.add(tableTop, rim);

    const ticks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.035, 0.02, 1)), keep(new THREE.MeshStandardMaterial({ color: "#1d120a", roughness: 0.8 })), 72);
    const place = new THREE.Object3D();
    for (let i = 0; i < 72; i += 1) {
      const angle = (i / 72) * Math.PI * 2;
      const length = i % 18 === 0 ? 0 : i % 6 === 0 ? 0.42 : 0.2;
      const r = radius + 0.86 - length / 2;
      place.position.set(Math.sin(angle) * r, -0.035, -Math.cos(angle) * r);
      place.rotation.set(0, -angle, 0);
      place.scale.set(1, 1, Math.max(length, 0.001));
      place.updateMatrix();
      ticks.setMatrixAt(i, place.matrix);
    }
    this.scene.add(ticks);
    for (const [i, letter] of ["N", "E", "S", "W"].entries()) {
      const texture = keep(letterTexture(letter));
      const mark = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.66, 0.66)), keep(new THREE.MeshBasicMaterial({ map: texture, transparent: true, color: "#1d120a", depthWrite: false })));
      const angle = (i * Math.PI) / 2;
      mark.position.set(Math.sin(angle) * (radius + 0.63), -0.03, -Math.cos(angle) * (radius + 0.63));
      mark.rotation.set(-Math.PI / 2, 0, -angle);
      this.scene.add(mark);
    }

    /* Harbor, land and the water that may cover it. */
    const mask = keep(maskTexture(data, options.light ? 1024 : 2048));
    const ground = keep(heightTexture(data));
    const water = { uMask: { value: mask }, uGround: { value: ground }, uRadius: { value: radius }, uTime: this.time };
    const disc = keep(new THREE.CircleGeometry(radius + 0.03, 128));
    const harbor = new THREE.Mesh(disc, keep(new THREE.ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: HARBOR_FRAGMENT, uniforms: water })));
    harbor.rotation.x = -Math.PI / 2;
    harbor.position.y = -HARBOR_DEPTH;

    const groundMap = keep(new THREE.CanvasTexture(groundCanvas(data, size)));
    groundMap.colorSpace = THREE.SRGBColorSpace;
    groundMap.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const changes = document.createElement("canvas");
    changes.width = size;
    changes.height = size;
    this.changesCtx = changes.getContext("2d") as CanvasRenderingContext2D;
    this.changesTexture = keep(new THREE.CanvasTexture(changes));
    this.changesTexture.colorSpace = THREE.SRGBColorSpace;
    this.changesTexture.anisotropy = groundMap.anisotropy;
    this.changesMaterial = keep(new THREE.MeshStandardMaterial({ map: groundMap, emissiveMap: this.changesTexture, emissive: "#ffffff", emissiveIntensity: 1.1, roughness: 0.72, metalness: 0.35 }));
    this.changesMaterial.onBeforeCompile = (shader) => {
      // Land runs past the plate; the brass rim is where the record stops.
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlate;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlate = position.xz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlate;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nif (length(vPlate) > ${radius.toFixed(3)}) discard;`);
    };
    const land = new THREE.Mesh(keep(landGeometry(data, HARBOR_DEPTH)), this.changesMaterial);
    land.receiveShadow = true;
    const flood = new THREE.Mesh(disc, keep(new THREE.ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: FLOOD_FRAGMENT, uniforms: { ...water, ...this.levels }, transparent: true, depthWrite: false })));
    flood.rotation.x = -Math.PI / 2;
    flood.position.y = 0.014;
    flood.renderOrder = 1;
    this.scene.add(harbor, land, flood);

    /* Buildings: one mesh, with one texel of state for each. */
    const rows = Math.ceil(data.buildings.length / STATE_WIDTH);
    const fixed = new Uint8Array(STATE_WIDTH * rows * 4);
    data.buildings.forEach(([flags, groundFt], i) => fixed.set([flags & 1 ? 255 : 0, flags & 2 ? 255 : 0, Math.min(255, Math.max(0, groundFt + 10)), 255], i * 4));
    this.stateFrom = new Uint8Array(fixed.length);
    this.stateTo = new Uint8Array(fixed.length);
    const texel = (array: Uint8Array) => {
      const texture = keep(new THREE.DataTexture(array, STATE_WIDTH, rows, THREE.RGBAFormat, THREE.UnsignedByteType));
      texture.needsUpdate = true;
      return texture;
    };
    this.buildingState = texel(new Uint8Array(fixed.length));
    const fixedTexture = texel(fixed);
    const bronze = keep(new THREE.MeshStandardMaterial({ color: "#7d5a3b", roughness: 0.66, metalness: 0.35 }));
    bronze.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uState: { value: this.buildingState }, uFixed: { value: fixedTexture } }, this.levels);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${BUILDING_VERTEX_HEAD}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${BUILDING_VERTEX_MAIN}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${BUILDING_FRAGMENT_HEAD}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${BUILDING_FRAGMENT_COLOR}`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${BUILDING_FRAGMENT_EMISSIVE}`);
    };
    const city = new THREE.Mesh(keep(buildingsGeometry(data)), bronze);
    city.castShadow = true;
    city.receiveShadow = true;
    this.scene.add(city);

    /* Trees on record, and trees a future would add. */
    const crown = keep(new THREE.IcosahedronGeometry(0.055, 0));
    const trees = new THREE.InstancedMesh(crown, keep(new THREE.MeshStandardMaterial({ color: "#9a8f3f", roughness: 0.9 })), data.trees.length / 2);
    const at = (x: number, y: number, h: number, s: number) => {
      place.position.set(x * data.unitM * M, h, -y * data.unitM * M);
      place.rotation.set(0, 0, 0);
      place.scale.setScalar(s);
      place.updateMatrix();
      return place.matrix;
    };
    for (let i = 0; i < data.trees.length / 2; i += 1) trees.setMatrixAt(i, at(data.trees[i * 2], data.trees[i * 2 + 1], 0.07, 1));
    this.newTrees = new THREE.InstancedMesh(crown, keep(new THREE.MeshStandardMaterial({ color: VIOLET, emissive: VIOLET, emissiveIntensity: 0.28, roughness: 0.8 })), MAX_NEW_TREES);
    this.newTrees.count = 0;
    this.newTrees.frustumCulled = false;

    /* Corners, and stations as pins that stand clear of the roofs. */
    const flat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    keep(flat);
    const dot = keep(new THREE.CircleGeometry(0.1, 14));
    dot.rotateX(-Math.PI / 2);
    this.corners = new THREE.InstancedMesh(dot, flat, data.corners.length / 3);
    for (let i = 0; i < data.corners.length / 3; i += 1) this.corners.setMatrixAt(i, at(data.corners[i * 3], data.corners[i * 3 + 1], 0.022, 1));
    const pin = keep(new THREE.CylinderGeometry(0.022, 0.022, 1, 8));
    pin.translate(0, 0.5, 0);
    this.pins = new THREE.InstancedMesh(pin, flat, data.stations.length);
    this.heads = new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(0.2, 0)), flat, data.stations.length);
    data.stations.forEach(({ x, y }, i) => {
      const matrix = at(x, y, 0, 1).clone();
      this.pins.setMatrixAt(i, matrix.multiply(new THREE.Matrix4().makeScale(1, 3.6, 1)));
      this.heads.setMatrixAt(i, at(x, y, 3.7, 1));
    });
    this.scene.add(trees, this.newTrees, this.corners, this.pins, this.heads);

    this.gate = new THREE.Mesh(
      keep(gateGeometry(data)),
      keep(new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uColor: { value: VIOLET } },
        vertexShader: "varying float vUp; void main() { vUp = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform vec3 uColor; varying float vUp; void main() { float top = smoothstep(0.86, 0.95, vUp); gl_FragColor = vec4(uColor * (0.75 + 1.1 * top), mix(0.42, 1.0, top));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
      })),
    );
    this.gate.visible = false;
    this.gate.renderOrder = 2;
    this.scene.add(this.gate);

    this.composer = this.tier === 2 ? this.makeComposer() : null;
    this.renderer.shadowMap.needsUpdate = true;
    // A narrow picture has room to look down on the table.
    const box = canvas.parentElement ?? canvas;
    if (box.clientWidth < box.clientHeight * 1.6) this.rest = { ...HOME, tilt: 0.74 };
    this.goal = { ...this.rest };
    this.view = { ...this.rest };
    this.listen();
    this.resize();
    if (!options.still) {
      this.introStart = performance.now();
      this.view = { turn: this.rest.turn - 0.7, tilt: this.rest.tilt - 0.15, zoom: 1.14 };
    }
    this.wake();
  }

  private makeComposer(): EffectComposer {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.2, 0.5, 1));
    composer.addPass(new OutputPass());
    return composer;
  }

  /** Put a future on the table. */
  show(placed: Placement, plan: FuturePlan, stress: Stress) {
    const [low, high] = waterLevelFt(stress.sea);
    const gateShut = plan.gateFt > 0 && stress.sea !== "ordinary";
    this.from = { low: this.levels.uLow.value, high: this.levels.uHigh.value, gate: this.gate.scale.y };
    this.target = { low: low * FT, high: high * FT, gate: plan.gateFt * FT * M * GATE_EXAGGERATION * (gateShut ? 1 : 0.16) };
    this.levels.uGate.value = gateShut ? plan.gateFt * FT : -100;

    this.stateFrom.set(this.buildingState.image.data as Uint8Array);
    const next = this.stateTo;
    next.fill(0);
    const quiet = new Set(placed.quiet);
    this.data.buildings.forEach(([flags], i) => {
      next[i * 4 + 2] = flags & 2 ? (flags & 1 ? (quiet.has(i) ? 14 : 255) : 60) : 0;
      next[i * 4 + 3] = 255;
    });
    for (const i of placed.planted) next[i * 4] = 255;
    for (const i of placed.white) next[i * 4 + 1] = 255;

    paintChanges(this.changesCtx, this.data, placed);
    this.changesTexture.needsUpdate = true;

    const { unitM } = this.data;
    const spot = new THREE.Matrix4();
    let n = 0;
    for (const i of placed.rain) {
      const [, widthM, lanes, , line] = this.data.streets[i];
      for (const side of lanes > 1 ? [1, -1] : [1]) {
        for (const [x, y] of alongLine(line, TREE_SPACING_M / unitM, (side * Math.max(3, (widthM || 9) / 2)) / unitM)) {
          if (n >= MAX_NEW_TREES) break;
          this.newTrees.setMatrixAt(n, spot.makeTranslation(x * unitM * M, 0.07, -y * unitM * M));
          n += 1;
        }
      }
    }
    this.newTrees.count = n;
    this.newTrees.instanceMatrix.needsUpdate = true;

    const { corners, stations } = this.data;
    for (let i = 0; i < corners.length / 3; i += 1) {
      const servedAt = corners[i * 3 + 2];
      this.corners.setColorAt(i, servedAt === 0 ? GOLD : servedAt > 0 && servedAt <= plan.stations ? VIOLET : DUST);
    }
    const rebuilt = new Set(placed.stations);
    stations.forEach(({ order }, i) => {
      const color = order === null ? GOLD : rebuilt.has(i) ? VIOLET : DUST;
      this.pins.setColorAt(i, color);
      this.heads.setColorAt(i, color);
    });
    for (const mesh of [this.corners, this.pins, this.heads]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    this.changeStart = this.options.still ? -Infinity : performance.now();
    this.wake();
  }

  turnBy(delta: number) { this.moveTo({ turn: this.goal.turn + delta }); }
  tiltBy(delta: number) { this.moveTo({ tilt: clamp(this.goal.tilt + delta, TILT) }); }
  zoomBy(factor: number) { this.moveTo({ zoom: clamp(this.goal.zoom * factor, ZOOM) }); }
  home() {
    const turns = Math.round((this.goal.turn - this.rest.turn) / (2 * Math.PI));
    this.moveTo({ ...this.rest, turn: this.rest.turn + turns * 2 * Math.PI });
  }

  private moveTo(change: Partial<View>) {
    this.introStart = -1;
    this.goal = { ...this.goal, ...change };
    if (this.options.still) this.view = { ...this.goal };
    this.wake();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.wake();
  }

  private listen() {
    const { canvas } = this;
    let held: { id: number; x: number; y: number } | null = null;
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void) => {
      canvas.addEventListener(type, handler);
      this.cleanups.push(() => canvas.removeEventListener(type, handler));
    };
    on("pointerdown", (e) => {
      if (e.button !== 0) return;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    on("pointermove", (e) => {
      if (!held || held.id !== e.pointerId) return;
      // A finger moving up or down scrolls the page (touch-action: pan-y), so only a mouse or pen tilts.
      const tilt = e.pointerType === "touch" ? 0 : (e.clientY - held.y) * 0.004;
      this.moveTo({ turn: this.goal.turn - (e.clientX - held.x) * 0.005, tilt: clamp(this.goal.tilt + tilt, TILT) });
      held = { id: held.id, x: e.clientX, y: e.clientY };
    });
    const release = () => { held = null; };
    on("pointerup", release);
    on("pointercancel", release);
    const lost = (e: Event) => {
      e.preventDefault();
      this.dispose();
      this.options.onLost();
    };
    canvas.addEventListener("webglcontextlost", lost);
    this.cleanups.push(() => canvas.removeEventListener("webglcontextlost", lost));

    const shown = () => this.wake();
    document.addEventListener("visibilitychange", shown);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", shown));

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(canvas.parentElement ?? canvas);
    const seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.wake();
    });
    seen.observe(canvas);
    this.observers.push(resize, seen);
  }

  private resize() {
    const box = this.canvas.parentElement ?? this.canvas;
    const width = Math.max(1, box.clientWidth);
    const height = Math.max(1, box.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, this.tier === 2 ? 2 : this.tier === 1 ? 1.5 : 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
    this.camera.aspect = width / height;
    // The page's layout says what covers the picture, so it also says where the table should sit:
    // shares of the width and height to move it right and up, and how much farther away to stand.
    const style = getComputedStyle(box);
    const share = (name: string, otherwise: number) => {
      const value = Number.parseFloat(style.getPropertyValue(name));
      return Number.isFinite(value) ? value : otherwise;
    };
    this.camera.setViewOffset(width, height, -width * share("--fl-right", 0), height * share("--fl-up", 0), width, height);
    this.far = share("--fl-far", 1);
    this.camera.updateProjectionMatrix();
    // A new size clears the canvas, so draw at once instead of leaving it blank until the next frame.
    if (this.canvas.dataset.drawn) this.draw();
    this.wake();
  }

  private wake() {
    if (!this.dead && !this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (this.dead || !this.visible || document.hidden) {
      this.last = 0;
      return;
    }
    const gap = this.last ? now - this.last : 16;
    const dt = Math.min(0.05, gap / 1000);
    this.last = now;

    if (this.introStart >= 0) {
      const t = Math.min(1, (now - this.introStart) / 3200);
      const k = ease(t);
      this.view.turn = this.rest.turn - 0.7 * (1 - k);
      this.view.tilt = this.rest.tilt - 0.15 * (1 - k);
      this.view.zoom = this.rest.zoom + 0.14 * (1 - k);
      if (t === 1) this.introStart = -1;
    } else if (!this.options.still) {
      const k = 1 - Math.exp(-dt * 9);
      for (const key of ["turn", "tilt", "zoom"] as const) this.view[key] += (this.goal[key] - this.view[key]) * k;
    }

    const t = this.changeStart === -Infinity ? 1 : this.changeStart < 0 ? 1 : Math.min(1, (now - this.changeStart) / 1400);
    if (this.changeStart !== -1) {
      const k = ease(t);
      this.levels.uLow.value = this.from.low + (this.target.low - this.from.low) * k;
      this.levels.uHigh.value = this.from.high + (this.target.high - this.from.high) * k;
      const gate = this.from.gate + (this.target.gate - this.from.gate) * k;
      this.gate.scale.y = Math.max(0.0001, gate);
      this.gate.visible = gate > 0.004;
      const state = this.buildingState.image.data as Uint8Array;
      for (let i = 0; i < state.length; i += 1) state[i] = this.stateFrom[i] + (this.stateTo[i] - this.stateFrom[i]) * k;
      this.buildingState.needsUpdate = true;
      if (t === 1) this.changeStart = -1;
    }

    const moving = !this.paused;
    if (moving) this.time.value += dt;
    const { uLow, uHigh, uNow } = this.levels;
    uNow.value = moving ? uLow.value + (uHigh.value - uLow.value) * (0.5 - 0.5 * Math.cos(this.time.value * 0.7)) : uHigh.value;

    this.draw();
    this.canvas.dataset.drawn = String(Number(this.canvas.dataset.drawn ?? 0) + 1);

    const settling = Math.abs(this.goal.turn - this.view.turn) + Math.abs(this.goal.tilt - this.view.tilt) + Math.abs(this.goal.zoom - this.view.zoom) > 0.0008;
    if (moving || settling || this.introStart >= 0 || this.changeStart !== -1) {
      this.watchSpeed(gap);
      this.wake();
    } else this.last = 0;
  };

  /** Give up effects, then sharpness, when a device cannot keep up. */
  private watchSpeed(gap: number) {
    this.slowFrames = gap > 42 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
    if (this.slowFrames < 24 || this.tier === 0) return;
    this.slowFrames = 0;
    this.tier = (this.tier - 1) as 0 | 1;
    this.composer?.dispose();
    this.composer = null;
    this.resize();
  }

  private draw() {
    this.aim();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private aim() {
    const { camera, view } = this;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const fit = (this.data.radiusM * M * 1.16) / (half * Math.min(camera.aspect, 1.66));
    const distance = Math.min(70, fit * this.far) * view.zoom;
    const flat = Math.cos(view.tilt) * distance;
    camera.position.set(Math.sin(view.turn) * flat, Math.sin(view.tilt) * distance + 0.6, Math.cos(view.turn) * flat);
    camera.lookAt(0, 3.1 * view.zoom, 0);
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.frame);
    for (const clean of this.cleanups) clean();
    for (const observer of this.observers) observer.disconnect();
    this.composer?.dispose();
    for (const item of this.disposables) item.dispose();
    for (const mesh of [this.newTrees, this.corners, this.pins, this.heads]) mesh.dispose();
    this.renderer.dispose();
  }
}
