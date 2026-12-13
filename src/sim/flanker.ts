import { clamp, lerp, radians, sample } from "../math";

const rise = (x:number, low:number, high:number) => clamp((x-low)/(high-low),0,1);

// Su-27SK РЛЭ book 2, §9. In AUTO the leading edge sits at 23° in
// TAKEOFF-LANDING and follows 0–30° over 1–15° of incidence in FLIGHT. It
// retracts at 860 km/h or M 1.05 and tracks again below 790 km/h or M .98.
// The 18°/s rate is the F/A-18 value from NASA TM-107601, table 8.7.
// https://studfile.net/preview/6713501/page:9/
// https://ntrs.nasa.gov/api/citations/19920024293/downloads/19920024293.pdf#page=87
export const FLANKER_LE = {
  downRad: radians(30), landingRad: radians(23), alphaRad: [radians(1),radians(15)] as const,
  retractKmh: 860, retractMach: 1.05, resumeKmh: 790, resumeMach: .98, rateRadS: radians(18),
} as const;

export function flankerSchedule(alphaRad: number) {
  return FLANKER_LE.downRad * rise(alphaRad,...FLANKER_LE.alphaRad);
}

/** Speed retraction has a hysteresis band. The steady reference blends
 * across it so the polar stays continuous in airspeed and Mach. */
export function flankerRetracted(kmh: number, mach: number, previous?: boolean) {
  if (kmh >= FLANKER_LE.retractKmh || mach >= FLANKER_LE.retractMach) return true;
  if (kmh <= FLANKER_LE.resumeKmh && mach <= FLANKER_LE.resumeMach) return false;
  return previous ?? false;
}

export function flankerReference(alphaRad: number, kmh: number, mach: number, flapFraction: number) {
  const fast = Math.max(rise(kmh,FLANKER_LE.resumeKmh,FLANKER_LE.retractKmh),
    rise(mach,FLANKER_LE.resumeMach,FLANKER_LE.retractMach));
  return lerp(flankerSchedule(alphaRad)*(1-fast),FLANKER_LE.landingRad,flapFraction);
}

// Su-27SK РЛЭ book 2, §7: permitted incidence without stores against Mach.
// https://studfile.net/preview/6713501/page:2/
const LIMIT_MACH = [.5,.6,.7,.8,.9,1];
const LIMIT_ALPHA = [24,23,22,20,19,18];

export function flankerAlphaLimit(mach: number) {
  return radians(sample(mach,LIMIT_MACH,LIMIT_ALPHA));
}
