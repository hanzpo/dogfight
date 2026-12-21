import { BASE } from "../sim/airfield";
import { ROAD_GRID, roadNetwork } from "../sim/roads";
import { AIRBASES } from "../sim/world";
import { MAIN_PAVEMENT, PAVE_PART, baseReach } from "./wgsl/pavement";

const MARGIN_M = 40;

/** Which paint can reach into this box of ground: 0 for roads, more with the bits of `PAVE_PART`, or -1 for none. */
export function pavedArea(x0: number, z0: number, x1: number, z1: number): number {
  const overlaps = (left: number, top: number, right: number, bottom: number) =>
    x1 > left - MARGIN_M && x0 < right + MARGIN_M && z1 > top - MARGIN_M && z0 < bottom + MARGIN_M;
  let parts = 0;
  if (overlaps(BASE.x + MAIN_PAVEMENT.left, BASE.z - MAIN_PAVEMENT.along, BASE.x + MAIN_PAVEMENT.right, BASE.z + MAIN_PAVEMENT.along)) parts |= PAVE_PART.main;
  for (const base of AIRBASES) {
    if (base.kind === "main") continue;
    const reach = baseReach(base);
    if (overlaps(base.x - reach, base.z - reach, base.x + reach, base.z + reach)) parts |= PAVE_PART.bases;
  }
  if (parts) return parts;
  const { x, z, spacing, side } = ROAD_GRID;
  const cells = roadNetwork().cells;
  const first = (v: number, origin: number) => Math.max(0, Math.floor((v - MARGIN_M - origin) / spacing));
  const last = (v: number, origin: number) => Math.min(side - 1, Math.floor((v + MARGIN_M - origin) / spacing));
  for (let j = first(z0, z); j <= last(z1, z); j++) {
    for (let k = first(x0, x); k <= last(x1, x); k++) if (cells[j * side + k]) return 0;
  }
  return -1;
}
