import { clamp, lerp, moveToward, radians, sample } from "../math";
import type { AirframeId } from "./airframes";
import { atmosphere } from "./atmosphere";
import { AIRBRAKE_TICKS } from "./config";

/** Sweep of each panel from its stowed position. Both directions are
 * rate limited, even when a gear switch or air load changes the stop. */
type Airbrake = {
  degrees: number;
  lowerDegrees?: number;
  openS: number;
  closeS?: number;
  retractAlphaRad?: number;
} & (
  | { model:"plate"; areaM2:number; aspectOne?:boolean; linear?:boolean }
  | { model:"installed"; fullCd:number }
  | { model:"blowback"; lowerDegrees:number }
);

// Stroke times are estimates except for the Hornet. The MiG manual gives
// an upper bound. Areas are the sum of like panels, before projection.
export const AIRBRAKES: Record<AirframeId, Airbrake> = {
  f16c:   { degrees:60, openS:2, closeS:6, model:"plate", areaM2:14.26 * .3048**2 },
  // T.O. 1F-15C-1 §3.10: retracts above 25 units of AOA and stays in until
  // the AOA is below it. 25 units taken as about 15°, an estimate.
  // https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-1%20BMS.pdf#page=19
  f15c:   { degrees:45, openS:1.5, model:"installed", fullCd:.0436, retractAlphaRad:radians(15) },
  fa18c:  { degrees:60, openS:2.5, model:"plate", linear:true, areaM2:13.9 * .3048**2 },
  su27s:  { degrees:54, openS:.85, model:"plate", areaM2:2.6 },
  mig29a: { degrees:56, lowerDegrees:60, openS:3, model:"blowback" },
  m2000c: { degrees:55, lowerDegrees:68, openS:.85, model:"plate", areaM2:.4, aspectOne:true },
  f5e:    { degrees:45, openS:1, model:"plate", areaM2:.70, aspectOne:true },
  // J-10A projected planform per pair, measured on the moving panels. Travel estimated.
  j10a:   { degrees:50, lowerDegrees:50, openS:1, closeS:1.2, model:"plate", areaM2:.518 },
  jas39c: { degrees:85, openS:.85, model:"plate", areaM2:1, aspectOne:true },
};

// NACA RM L57J23a fig. 12, reading along panel chord / boundary-layer
// thickness ≈ 6.5. Drag is referenced to *projected* panel area. Outside
// the measured Mach interval retain the outer curve, with q still varying.
// Columns at 0°, 15°, 30°, 45°, 60° and 90°.
const NARROW = [
  [0, .43, .74, .95, 1.12, 1.27],
  [0, .45, .77, 1.0, 1.18, 1.31],
  [0, .50, .89, 1.2, 1.38, 1.51],
  [0, .54, .92, 1.26,1.53, 1.67],
];
const SQUARE = [
  [0, .40, .64, .83, .98, 1.09],
  [0, .44, .68, .88, 1.02,1.14],
  [0, .54, .78, 1.06,1.24,1.38],
  [0, .65, .92, 1.20,1.42,1.59],
];
const MACH = [.2,.5,.9,1.3];
const ANGLE = [0,15,30,45,60,90];

function plate(degrees: number, mach: number, square: boolean) {
  const rows = square ? SQUARE : NARROW;
  const i = mach <= .5 ? 0 : mach <= .9 ? 1 : 2;
  const f = clamp((mach - MACH[i]!) / (MACH[i+1]! - MACH[i]!), 0, 1);
  return Math.sin(radians(degrees)) * lerp(
    sample(degrees, ANGLE, rows[i]!), sample(degrees, ANGLE, rows[i+1]!), f);
}

// Practical Aerodynamics of the MiG-29, fig. 2.9. The envelope gives
// full-open drag. Air loads then push both doors back toward the fuselage.
// Interpolate Mach at a given effectiveness first, so the narrow knee in
// each curve moves continuously with altitude.
const MIG_MACH = [.83, .90, 1, 1.08, 1.2, 1.4, 1.6, 2];
const MIG_CD = [.04, .0388, .037, .0359, .035, .0339, .0334, .0324];
const ALT_KM = [0, 1, 5, 8, 10, 11, 13];
const MIG_EFFECT = [1, .8, .6, .4, .25, .15];
const MIG_LIMIT = [
  [.774, .822, 1.063, 1.307, 1.523, 1.598, 1.836],
  [.793, .839, 1.082, 1.317, 1.538, 1.614, 1.857],
  [.806, .856, 1.101, 1.351, 1.568, 1.654, 1.909],
  [.837, .899, 1.133, 1.411, 1.629, 1.735, 2.020],
  [.897, .969, 1.201, 1.481, 1.708, 1.840, 2.123],
  [.994, 1.064, 1.278, 1.575, 1.804, 1.987, 2.258],
];

const PRESSURE_13KM = atmosphere(13000).pressurePa;
function migEffectiveness(mach: number, altitudeM: number) {
  // Above the last altitude, extrapolate at equal dynamic pressure.
  if (altitudeM > 13000) mach *= Math.sqrt(atmosphere(altitudeM).pressurePa / PRESSURE_13KM);
  let start = sample(altitudeM/1000, ALT_KM, MIG_LIMIT[0]!);
  if (mach <= start) return 1;
  for (let i = 1; i < MIG_LIMIT.length; i++) {
    const end = sample(altitudeM/1000, ALT_KM, MIG_LIMIT[i]!);
    if (mach <= end) return lerp(MIG_EFFECT[i-1]!, MIG_EFFECT[i]!, (mach-start)/(end-start));
    start = end;
  }
  // Tail of the measured curves, beyond the 15% contour.
  return .15 * (start/mach)**5;
}

// Approximate the partial-travel drag of the paired doors by sin² of
// their mean angle. Invert this same relationship to recover the stop.
// The chart already includes blowback, so never multiply drag by it again.
const MIG_ANGLE = radians((AIRBRAKES.mig29a.degrees + AIRBRAKES.mig29a.lowerDegrees!) / 2);
const MIG_PROJECTED = Math.sin(MIG_ANGLE);

export function advanceAirbrake(
  id: AirframeId, ticks: number, held: boolean, dt: number,
  mach: number, altitudeM: number, gearFraction = 0, noseCompressed = false, alphaRad = 0,
) {
  if (!held && !ticks) return 0;
  const spec = AIRBRAKES[id];
  let limit = 1;
  if (spec.retractAlphaRad !== undefined && alphaRad > spec.retractAlphaRad) limit = 0;
  if (id === "f16c" && gearFraction === 1 && !noseCompressed) limit = 43 / spec.degrees;
  if (spec.model === "blowback") {
    const effect = gearFraction > 0 ? 0 : migEffectiveness(mach,altitudeM);
    limit = Math.asin(MIG_PROJECTED * Math.sqrt(effect)) / MIG_ANGLE;
  }
  const target = held ? limit * AIRBRAKE_TICKS : 0;
  const duration = target < ticks ? spec.closeS ?? spec.openS : spec.openS;
  const next = moveToward(ticks, target, dt * AIRBRAKE_TICKS / duration);
  // Round-off after hundreds of fractional steps must not leave the HUD lit.
  return Math.abs(next - target) < 1e-10 ? target : next;
}

/** Equivalent drag area, m², along the relative wind. */
export function airbrakeArea(id: AirframeId, ticks: number, mach: number, wingAreaM2: number) {
  if (ticks === 0) return 0;
  const fraction = ticks / AIRBRAKE_TICKS;
  const spec = AIRBRAKES[id];
  if (spec.model === "blowback") {
    const projected = Math.sin(MIG_ANGLE * fraction) / MIG_PROJECTED;
    return wingAreaM2 * sample(mach,MIG_MACH,MIG_CD) * projected**2;
  }
  if (spec.model === "installed") {
    // McDonnell F-15B simulation ATAB27 gives .0436 at full travel.
    return wingAreaM2 * spec.fullCd * plate(spec.degrees * fraction,mach,false) / plate(spec.degrees,mach,false);
  }
  // NASA TM-107601 eq. 5.32 scales the Hornet increment with travel.
  if (spec.linear) return spec.areaM2 * plate(spec.degrees,mach,false) * fraction;
  const upper = plate(spec.degrees * fraction, mach, !!spec.aspectOne);
  const lower = spec.lowerDegrees ? plate(spec.lowerDegrees * fraction, mach, !!spec.aspectOne) : 0;
  return spec.areaM2 * (upper + lower);
}
