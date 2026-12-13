import { clamp, degrees, lerp, radians, sample, smooth } from "../math";
import type { TakeoffLandingLaw } from "./config";

// NASA TP-1538, appendix A, p. 34: 1.38 (2s+7.25)/(s+7.25) α − 9.05 q/Ps
// + 1.45, a .136 s lag and 25°/s. GR1F-16CJ-1 §1, p. 1-118 and §6, p. 6-1:
// 2° up to 25° down, and 2° up with weight on both main gears, or at idle
// with main wheel speed above 60 knots.
// https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=40
// https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=133
export const LEADING_EDGE = {
  upRad: radians(-2), downRad: radians(25), rateRadS: radians(25), lagS: .136, leadPerS: 7.25,
  spinUpMps: 60 * 1852/3600,
} as const;

export function leadingEdgeSchedule(alphaRad: number, impactOverStatic: number) {
  return clamp(radians(1.38*degrees(alphaRad) - 9.05*impactOverStatic + 1.45),LEADING_EDGE.upRad,LEADING_EDGE.downRad);
}

export function leadingEdgeLead(alphaRad: number, lagRad: number, dt: number) {
  const lag = lerp(lagRad,alphaRad,-Math.expm1(-LEADING_EDGE.leadPerS*dt));
  return {lag, lead:2*alphaRad - lag};
}

// GR1F-16CJ-1 §1, pp. 1-120 and 1-127. The gear handle or ALT FLAPS lowers
// the flaperons 20° below 240 knots, retracting by 370. Takeoff and landing
// gains need the handle down, or ALT FLAPS below 400 knots.
// https://falcon.blu3wolf.com/Docs/HAF-F16.pdf#page=135
export function flaperonFraction(lowered: boolean, knots: number) {
  return lowered ? 1 - clamp((knots-240)/(370-240),0,1) : 0;
}

export function takeoffLandingGains(handle: boolean, altFlaps: boolean, knots: number) {
  return handle || (altFlaps && knots < 400);
}

// NASA TP-1538, table III, printed pp. 47, 50, 54, 57, 61 and 64. Zero
// sideslip and stabilator columns. The base tables hold the leading edge
// at 25°, the lef tables at 0°.
// https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=53
const AOA = [-20,-15,-10,-5,0,5,10,15,20,25,30,35,40,45];
const CX = [-.0933,-.0978,-.0982,-.0784,-.0489,-.0066,.049,.1072,.1283,.13,.1536,.1605,.1552,.1382];
const CX_LEF = [-.0181,-.0193,-.0224,-.0196,-.0202,-.0033,.0099,.0224,.0221,.0278,.0301,.0305,.0328,.0309];
const CZ = [1.116,.959,.692,.287,-.025,-.367,-.75,-1.112,-1.418,-1.658,-2.008,-2.2,-2.328,-2.311];
const CZ_LEF = [1.256,1.035,.725,.248,-.1,-.428,-.774,-1.139,-1.355,-1.65,-1.883,-2.077,-2.204,-2.208];
const CM = [.0127,-.0755,-.1025,-.0744,-.0598,-.0498,-.0437,-.0407,-.0342,-.0507,-.0459,-.0605,-.0835,-.0923];
const CM_LEF = [-.0503,-.1012,-.0647,-.0387,-.0267,-.0128,-.0016,.0323,-.0161,-.0455,-.0871,-.1151,-.1206,-.0979];

export function leadingEdgeIncrement(alphaRad: number, deflectionRad: number, referenceRad: number) {
  const angle = degrees(alphaRad);
  const outside = Math.max(angle-45,-20-angle,0);
  const retracted = degrees(referenceRad-deflectionRad) / 25 * (1-smooth(outside/10));
  const dx = (sample(angle,AOA,CX_LEF)-sample(angle,AOA,CX)) * retracted;
  const dz = (sample(angle,AOA,CZ_LEF)-sample(angle,AOA,CZ)) * retracted;
  const c = Math.cos(alphaRad), s = Math.sin(alphaRad);
  return {cl:dx*s - dz*c, cd:-dx*c - dz*s, cm:(sample(angle,AOA,CM_LEF)-sample(angle,AOA,CM)) * retracted};
}

export function takeoffLandingRate(stick: number, alphaRad: number, trimRad: number, law: TakeoffLandingLaw) {
  const bias = law.alphaGain * (trimRad - law.breakRad);
  return bias + stick*law.stickRateRadS - law.alphaGain*Math.max(0,alphaRad-law.breakRad)
    - law.limitGain*Math.max(0,alphaRad-law.limitRad);
}

export function takeoffLandingAlpha(stick: number, trimRad: number, law: TakeoffLandingLaw) {
  const rate = law.alphaGain*(trimRad-law.breakRad) + stick*law.stickRateRadS;
  if (rate <= 0) return law.breakRad + rate/law.alphaGain;
  const knee = law.alphaGain*(law.limitRad-law.breakRad);
  return rate <= knee ? law.breakRad + rate/law.alphaGain
    : law.limitRad + (rate-knee)/(law.alphaGain+law.limitGain);
}
