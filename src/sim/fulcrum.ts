import { clamp, lerp, radians } from "../math";

const rise = (x:number, low:number, high:number) => clamp((x-low)/(high-low),0,1);

// GAF T.O. 1F-MIG29-1, pp. 1-59 and 1-67. With the flaps up the LEF extend
// at 8.7° below M .8, earlier with pitch rate, and retract at 7° or above
// M .8. Flaps or gear down extend them. Practical Aerodynamics §2.1.3 gives
// the 20° deflection. The lead, the stroke time and the .02 Mach band of
// the fitted reference are estimates.
// https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=82
// https://djvu.online/jpg1/L/G/q/LGq5qgumvUncM/016.webp
export const FULCRUM_LEF = {
  downRad: radians(20), strokeS: 1, extendRad: radians(8.7), retractRad: radians(7), mach: .8, machBand: .02,
  pitchLeadS: .1,
} as const;

export function fulcrumExtended(
  previous: boolean | undefined, alphaRad: number, q: number, mach: number, forced: boolean,
) {
  if (forced) return true;
  if (mach >= FULCRUM_LEF.mach) return false;
  if (alphaRad + FULCRUM_LEF.pitchLeadS*Math.max(0,q) >= FULCRUM_LEF.extendRad) return true;
  if (alphaRad <= FULCRUM_LEF.retractRad) return false;
  return previous ?? false;
}

/** The fitted polars include the two-position schedule. Spread the step
 * over the hysteresis band and the Mach tolerance to keep them continuous. */
export function fulcrumReference(alphaRad: number, mach: number, flapFraction: number) {
  const low = FULCRUM_LEF.mach - FULCRUM_LEF.machBand;
  const scheduled = rise(alphaRad,FULCRUM_LEF.retractRad,FULCRUM_LEF.extendRad) * (1-rise(mach,low,FULCRUM_LEF.mach));
  return FULCRUM_LEF.downRad * lerp(scheduled,1,flapFraction);
}

// GAF T.O. 1F-MIG29-1, p. 1-67: maximum incidence 15° with the LEF in and
// 26° with them down, switched by the LEF down limit switches.
// https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=90
export function fulcrumAlphaLimit(leadingEdgeRad: number) {
  return radians(leadingEdgeRad >= FULCRUM_LEF.downRad - 1e-6 ? 26 : 15);
}

// GAF T.O. 1F-MIG29-1, p. 1-62, fig. 1-28. The ARU rod starts to retract
// at 215 KTAS and is fully in at 470, extends again from 650 to 810 KTAS
// and from M 1 at height. The retraction shrinks above 2,000 m and is
// zero above 30,000 ft. Fully in, the taileron travel falls from
// 35° up and 15° down to 17°45′ and 5°45′. Linear between is an estimate.
// https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=85
const KT = 1852/3600;
export function aruExtension(trueAirspeedMps: number, altitudeM: number, speedOfSoundMps: number) {
  const knots = trueAirspeedMps / KT;
  const floor = altitudeM >= 30_000*.3048 ? 1 : rise(altitudeM,2_000,9_000);
  const subsonic = 1 - rise(knots,215,470);
  const sonic = Math.min(650,speedOfSoundMps/KT);
  return Math.max(subsonic,Math.min(1,floor + Math.max(0,knots-sonic)/160),floor);
}

export function aruTravel(extension: number) {
  return {up:lerp(17.75/35,1,extension), down:lerp(5.75/15,1,extension)};
}
