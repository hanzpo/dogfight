import { clamp } from "../math";
import { onRoad } from "./roads";
import { sampledElevation, terrainElevation, type GroundSlope } from "./terrain";

export const BASE = { x: -4100, z: 1800, height: 120, halfLength: 1450, halfWidth: 38 } as const;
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

// Grade only the solo map. Leave at least one terrain cell of flat ground on
// every side so all three vertices of every runway triangle are at field height.
export function fieldElevation(x: number, z: number) {
  const edge = Math.max(Math.abs(x - BASE.x) - PAD.halfWidth, Math.abs(z - BASE.z) - PAD.halfLength, 0);
  if (edge === 0) return BASE.height;
  if (edge >= PAD.blend) return terrainElevation(x, z);
  return BASE.height + (terrainElevation(x, z) - BASE.height) * smooth(edge / PAD.blend);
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

// Same pavement extents as the field material, including taxiways and shoulders.
export function paved(x: number, z: number) {
  const lateral = x - BASE.x;
  const along = Math.abs(z - BASE.z);
  return (Math.abs(lateral) <= BASE.halfWidth + 6 && along <= BASE.halfLength) ||
    (Math.abs(lateral - 162) <= 13 && along < 1480) ||
    (lateral >= 0 && lateral < 167 && Math.abs(along - 1300) < 13) ||
    exitFillet(lateral,along) ||
    (lateral > 115 && lateral < 260 && along < 520) ||
    (lateral > 180 && z < BASE.z-500 &&
      (inSlab(lateral,z-BASE.z,TOWER_PAD) || inSlab(lateral,z-BASE.z,SERVICE_LANE))) ||
    onRoad(x,z);
}

export function onRunway(x: number, z: number) {
  return Math.abs(x - BASE.x) <= BASE.halfWidth && Math.abs(z - BASE.z) <= BASE.halfLength;
}

export function runwayPoint(z: number) {
  return { x: BASE.x, y: BASE.height, z: BASE.z + (z <= BASE.z ? -TOUCHDOWN : TOUCHDOWN) };
}

