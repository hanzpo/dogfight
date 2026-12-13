import { clamp, lerp, radians } from "../math";
import { calibratedAirspeedFromMach } from "./atmosphere";
import type { FlcsSpec } from "./config";
import type { StationStore } from "./weapons/inventory";
import { STORES } from "./weapons/catalog";

// Mirage 2000C Manuel Pilote, §2.1.4, p. 50: the slats start out at 4°
// and reach full travel at 10°, retract with the gear down, and travel
// full stroke in 2.6 s. Travel also varies with speed and Mach, with no
// values given, so that part is not modelled.
// https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=50
export const SLATS = { startRad: radians(4), fullRad: radians(10), strokeS: 2.6 } as const;

export function mirageSlats(alphaRad: number, gear: number) {
  return gear > 0 ? 0 : clamp((alphaRad-SLATS.startRad)/(SLATS.fullRad-SLATS.startRad),0,1);
}

// §2.1.4, p. 51. AIR/AIR: about 8.5 g at the elastic stop, 27° at 100 kt
// and 29° elsewhere, 290°/s. CHARGES: about 5.5 g and 150°/s. The pilot
// sets the switch for the stores carried. The 30 kt blend above 100 kt
// and the 0.5 g past the elastic stop in CHARGES are estimates.
// https://letsflyvfr.com/wp-content/uploads/2024/11/mirage-2000c-flight-manual-2-pdf-free.pdf#page=51
export const CHARGES = { loadFactor: 5.5, overLoadFactor: 6, rollRateRadS: radians(150) } as const;
export const SLOW_ALPHA = { alphaRad: radians(27), fromKnots: 100, toKnots: 130 } as const;

export function heavyStores(inventory: readonly StationStore[] | undefined) {
  return !!inventory?.some(entry => !entry.jettisoned && entry.remaining > 0
    && (STORES[entry.store].kind === "bomb" || STORES[entry.store].kind === "rockets"));
}

/** The law for this tick. Other aircraft keep their own object. */
export function mirageLaw(flcs: FlcsSpec, charges: boolean, mach: number, pressurePa: number): FlcsSpec {
  if (!flcs.elasticStop) return flcs;
  const knots = calibratedAirspeedFromMach(mach,pressurePa) * 3600/1852;
  const slow = clamp((knots-SLOW_ALPHA.fromKnots)/(SLOW_ALPHA.toKnots-SLOW_ALPHA.fromKnots),0,1);
  const alphaLimitRad = lerp(SLOW_ALPHA.alphaRad,flcs.alphaLimitRad,slow);
  if (!charges) return {...flcs, alphaLimitRad};
  return {
    ...flcs, alphaLimitRad, maxLoadFactor:CHARGES.overLoadFactor, maxRollRateRadS:CHARGES.rollRateRadS,
    elasticStop:{...flcs.elasticStop, loadFactor:CHARGES.loadFactor},
  };
}
