import { clamp } from "../math";
import { landform } from "./landforms";
import { onRoad } from "./roads";
import { sampledElevation, terrainElevation, type GroundSlope } from "./terrain";
import { AIRBASES, BASE, MAIN_BASE, toLocal, toWorld, type Airbase } from "./world";

export { BASE };
export const PAD = { halfWidth: 550, halfLength: BASE.halfLength + 340, blend: 720 } as const;
export const TOUCHDOWN = BASE.halfLength - 280;
// Indices run north to south, relative to bay 4 at midfield.
export const HANGAR = { x:228, pitch:133, open:[-2,1] as number[] } as const;
// The south-facing stand outside hangar 6 has a matching stand at bay 2.
export const RAMP = { x:186, z:HANGAR.pitch*2, straight:16, turn:76 } as const;
export const TOWER = { x:201, z:-620 } as const;
export const TOWER_PAD = { x:211, z:-617, w:44, d:40 } as const;
export const SERVICE_LANE = { x:228, z:-560, w:8, d:84 } as const;

export { roadX } from "./roads";

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

const reach = AIRBASES.map(b => Math.hypot(Math.max(b.pad.left, b.pad.right), b.pad.length) + b.pad.blend);

/** Distance outside the flat part of a pad, in metres. */
export function padEdge(base: Airbase, u: number, v: number) {
  const p = base.pad;
  if (p.round) {
    const e = Math.hypot(u / Math.max(p.left, p.right), v / p.length);
    return e <= 1 ? 0 : Math.hypot(u, v) * (1 - 1 / e);
  }
  return Math.max(u > 0 ? u - p.right : -u - p.left, Math.abs(v) - p.length, 0);
}

// Grade only the solo map. Leave at least one terrain cell of flat ground on
// every side so all three vertices of every runway triangle are at field height.
export function fieldElevation(x: number, z: number) {
  let h = landform(terrainElevation(x, z), x, z);
  for (let i = 0; i < AIRBASES.length; i++) {
    const base = AIRBASES[i]!, r = reach[i]!;
    if (Math.abs(x - base.x) > r || Math.abs(z - base.z) > r) continue;
    const dx = x - base.x, dz = z - base.z;
    const edge = padEdge(base, dx * base.cos - dz * base.sin, dx * base.sin + dz * base.cos);
    if (edge === 0) return base.height;
    if (edge >= base.pad.blend) continue;
    h = base.height + (h - base.height) * smooth(edge / base.pad.blend);
  }
  return h;
}

export function groundAt(x: number, z: number, slope?: GroundSlope) {
  const height = sampledElevation(x, z, fieldElevation, slope);
  if (height <= 0 && slope) slope.dx = slope.dz = 0;
  return Math.max(0, height);
}

function inSlab(x:number,z:number,slab:{x:number,z:number,w:number,d:number}) {
  return Math.abs(x-slab.x) < slab.w/2 && Math.abs(z-slab.z) < slab.d/2;
}

// Inside the two-way turns, leave a 16 m radius on the grass corners.
// Identical arcs on the four approaches are reflected around each exit.
function exitFillet(x:number,z:number) {
  const d = Math.abs(z-1300);
  if (d>=29 || x<44 || x>149) return false;
  const dx = x-clamp(x,60,133);
  return dx*dx+(29-d)*(29-d) >= 16*16;
}

function mainPaved(x: number, z: number) {
  const lateral = x - BASE.x;
  const along = Math.abs(z - BASE.z);
  return (Math.abs(lateral) <= BASE.halfWidth + 6 && along <= BASE.halfLength) ||
    (Math.abs(lateral - 162) <= 13 && along < 1480) ||
    (lateral >= 0 && lateral < 167 && Math.abs(along - 1300) < 13) ||
    exitFillet(lateral,along) ||
    (lateral > 115 && lateral < 260 && along < 520) ||
    (lateral > 180 && z < BASE.z-500 &&
      (inSlab(lateral,z-BASE.z,TOWER_PAD) || inSlab(lateral,z-BASE.z,SERVICE_LANE)));
}

export const TAXI_HALF_WIDTH = 11.5;
export const SHOULDER = 4;

/** Taxiway links between the runway and the parallel taxiway or apron, as `v`. */
export function links(base: Airbase): number[] {
  const l = base.halfLength;
  if (base.taxiway) return [-(l - 45), 0, l - 45];
  return [(base.apron.v0 + base.apron.v1) / 2];
}

/** The same pavement the terrain shader draws for a parameter-driven base. */
export function basePaved(base: Airbase, u: number, v: number) {
  const {halfWidth: w, halfLength: l, taxiway: t, apron} = base;
  if (base.kind === "lakebed" && padEdge(base, u, v) === 0) return true;
  if (Math.abs(u) <= w + SHOULDER && Math.abs(v) <= l) return true;
  if (base.road && Math.abs(u) <= 6.5 && Math.abs(v) <= l + base.road) return true;
  if (u >= apron.u0 && u <= apron.u1 && v >= apron.v0 && v <= apron.v1) return true;
  if (t && Math.abs(u - t) <= TAXI_HALF_WIDTH && Math.abs(v) <= l - 45 + TAXI_HALF_WIDTH) return true;
  const end = t || apron.u0;
  if (u >= 0 && u <= end + 1) for (const c of links(base)) if (Math.abs(v - c) <= TAXI_HALF_WIDTH) return true;
  return false;
}

// Same pavement extents as the field material, including taxiways and shoulders.
export function paved(x: number, z: number) {
  if (mainPaved(x, z) || onRoad(x, z)) return true;
  for (let i = 1; i < AIRBASES.length; i++) {
    const base = AIRBASES[i]!;
    if (Math.abs(x - base.x) > reach[i]! || Math.abs(z - base.z) > reach[i]!) continue;
    const {u, v} = toLocal(base, x, z);
    if (basePaved(base, u, v)) return true;
  }
  return false;
}

/** The base whose runway is under this point. */
export function runwayAt(x: number, z: number): Airbase | undefined {
  for (const base of AIRBASES) {
    const dx = x - base.x, dz = z - base.z;
    if (Math.abs(dx) > base.halfLength + 50 || Math.abs(dz) > base.halfLength + 50) continue;
    const u = dx * base.cos - dz * base.sin, v = dx * base.sin + dz * base.cos;
    if (Math.abs(u) <= base.halfWidth && Math.abs(v) <= base.halfLength) return base;
  }
}

export function onRunway(x: number, z: number) {
  return runwayAt(x, z) !== undefined;
}

/** The base whose apron is under this point. */
export function apronAt(x: number, z: number): Airbase | undefined {
  for (const base of AIRBASES) {
    if (Math.hypot(x - base.x, z - base.z) > base.halfLength + 800) continue;
    const {u, v} = toLocal(base, x, z);
    const a = base.apron;
    if (u >= a.u0 && u <= a.u1 && v >= a.v0 && v <= a.v1) return base;
  }
}

export function nearestBase(x: number, z: number): Airbase {
  let best = MAIN_BASE, distance = Infinity;
  for (const base of AIRBASES) {
    const d = Math.hypot(x - base.x, z - base.z);
    if (d < distance) {
      distance = d;
      best = base;
    }
  }
  return best;
}

/** Distance from the threshold to the aim point. */
export function touchdownDistance(base: Airbase) {
  return Math.min(280, base.halfLength * .35);
}

/** The aim point at the end nearer to `from`, as seen by an arriving pilot. */
export function touchdownPoint(base: Airbase, from: {x: number; z: number}) {
  const {v} = toLocal(base, from.x, from.z);
  const aim = base.halfLength - touchdownDistance(base);
  const p = toWorld(base, 0, v <= 0 ? -aim : aim);
  return { x: p.x, y: base.height, z: p.z };
}

export function runwayPoint(z: number) {
  return { x: BASE.x, y: BASE.height, z: BASE.z + (z <= BASE.z ? -TOUCHDOWN : TOUCHDOWN) };
}
