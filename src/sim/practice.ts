import { BASE, groundAt } from "./airfield";
import { AIRFRAME_IDS, type AirframeId } from "./airframes";

// The whole flying area fits inside the high-detail terrain. Leave room for
// the outermost ring and for turning back after passing a marker.
export const FLIGHT_RADIUS = 33_000;
export const PLACEMENT_RADIUS = FLIGHT_RADIUS - 1_000;
export const MAX_MARKERS = 32;
export const RING_RADIUS = 100;
export const MIN_HEIGHT = 200;
export const MAX_HEIGHT = 4000;
export const PRACTICE_KINDS = ["Bullseye", "Balloon", "Ring", "Opponent"] as const;
export type PracticeKind = (typeof PRACTICE_KINDS)[number];
/** What sits on the map as an object to shoot or fly through; an opponent is an aircraft instead. */
export type TargetKind = Exclude<PracticeKind, "Opponent">;

export interface MapPoint {
  x: number;
  z: number;
}

// Persist a layout, never the position of an aircraft or progress on a run.
// Height is relative to the terrain at the marker, including after a move.
export interface Placement extends MapPoint {
  id: number;
  kind: PracticeKind;
  height: number;
  /** The aircraft an opponent flies. */
  airframe?: AirframeId;
}

export interface PracticeObject extends Placement {
  kind: TargetKind;
  y: number;
  yaw: number;
  startZ: number;
  cleared?: number;
}

export interface FreeFlight {
  home: boolean;
  hits: number;
  rings: number;
}

export function inRange({x, z}: MapPoint) {
  return Math.hypot(x - BASE.x, z - BASE.z) <= PLACEMENT_RADIUS;
}

export function readLayout(raw: unknown): Placement[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<number>();
  const result: Placement[] = [];
  for (const value of raw.slice(0, MAX_MARKERS)) {
    if (!value || typeof value !== "object") continue;
    const { id, kind, height, x, z, airframe } = value;
    if (!Number.isSafeInteger(id) || id < 1 || ids.has(id) || !PRACTICE_KINDS.includes(kind)) continue;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !inRange({x,z})) continue;
    if (kind !== "Bullseye" && (!Number.isFinite(height) || height < MIN_HEIGHT || height > MAX_HEIGHT)) continue;
    const flown = kind === "Opponent" ? { airframe: AIRFRAME_IDS.includes(airframe) ? airframe as AirframeId : undefined } : {};
    result.push({id, kind, x, z, height: kind === "Bullseye" ? 0 : height, ...(flown.airframe ? flown : {})});
    ids.add(id);
  }
  return result;
}

export function samePlacement(a: Placement, b: Placement) {
  return a.id === b.id && a.kind === b.kind && a.x === b.x && a.z === b.z && a.height === b.height && a.airframe === b.airframe;
}

export function isTarget(point: Placement): point is Placement & { kind: TargetKind } {
  return point.kind !== "Opponent";
}

// A ring faces the previous ring (or the field for the first one). The editor,
// rendered hoop and crossing test share this orientation.
export function ringYaw(previous: MapPoint, current: MapPoint) {
  const dx = current.x - previous.x, dz = current.z - previous.z;
  return dx || dz ? Math.atan2(dx, dz) : 0;
}

export function placeObjects(layout: readonly Placement[], existing: readonly PracticeObject[] = []): PracticeObject[] {
  let previous: MapPoint = BASE;
  return readLayout(layout).filter(isTarget).map(point => {
    const before = existing.find(other => samePlacement(point, other));
    const yaw = point.kind === "Ring" ? ringYaw(previous, point) : 0;
    if (point.kind === "Ring") previous = point;
    const y = groundAt(point.x, point.z) + point.height;
    return { ...point, y, startZ: point.z, yaw, cleared: before?.cleared };
  });
}

// Test the complete swept segment so a crossing between two ticks counts.
// Flying alongside a hoop, touching its rim or starting in its plane does not.
export function crossedRing(
  from: MapPoint & {y: number}, to: MapPoint & {y: number}, ring: PracticeObject,
) {
  const nx = Math.sin(ring.yaw), nz = Math.cos(ring.yaw);
  const a = (from.x-ring.x)*nx + (from.z-ring.z)*nz;
  const b = (to.x-ring.x)*nx + (to.z-ring.z)*nz;
  if (!((a < 0 && b >= 0) || (a > 0 && b <= 0))) return false;
  const t = a / (a-b);
  const x = from.x-ring.x + t*(to.x-from.x);
  const y = from.y-ring.y + t*(to.y-from.y);
  const z = from.z-ring.z + t*(to.z-from.z);
  return x*x + y*y + z*z < RING_RADIUS * RING_RADIUS;
}
