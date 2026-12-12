import { clamp, degrees, lerp, solveIncreasing } from "../math";
import { AERO, GEOMETRY, type AeroSpec } from "./config";

export interface AeroCoefficients {
  cl: number;
  cd: number;
  cy: number;
  stalled: boolean;
}

function smooth(t: number) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Sample once per step. The table is for longitudinal flow. Its influence
 * vanishes in pure sideslip, in reverse flow and above the subsonic range.
 * Keep the steady force polar and the unsampled airframe spec intact. */
export function aeroAtFlow(aero: AeroSpec, alphaRad: number, betaRad: number, mach: number): AeroSpec {
  const table = aero.rateTable;
  if (!table || mach >= aero.waveDragOnsetMach) return aero;
  const {rows,fullThroughMach} = table;
  const angle = degrees(alphaRad);
  const low = rows[0][0], high = rows[rows.length-1]![0];
  const a = clamp(angle,low,high);
  const machFade = smooth((mach-fullThroughMach)/(aero.waveDragOnsetMach-fullThroughMach));
  // A short table must not impose its last measured rate throughout
  // separated flow. Fade out over one attached-flow interval at most.
  const margin = Math.min(degrees(aero.clMaxAlphaRad),180-Math.abs(a));
  if (Math.abs(angle-a) >= margin) return aero;
  const edgeFade = smooth(Math.abs(angle-a)/margin);
  const weight = (1-machFade) * (1-edgeFade) * Math.cos(betaRad)**2;
  let i = 0, j = rows.length-1;
  while (j-i > 1) {
    const middle = (i+j) >> 1;
    if (a < rows[middle]![0]) j = middle;
    else i = middle;
  }
  const from = rows[i]!, to = rows[j]!;
  const f = (a-from[0])/(to[0]-from[0]);
  const sample = (col:number, fallback:number) => lerp(fallback,lerp(from[col]!,to[col]!,f),weight);
  return {
    ...aero,
    cmAlpha:lerp(aero.cmAlpha,table.cmAlpha ?? aero.cmAlpha,weight),
    czAlphaDot:lerp(aero.czAlphaDot,table.czAlphaDot ?? aero.czAlphaDot,weight),
    cmAlphaDot:lerp(aero.cmAlphaDot,table.cmAlphaDot ?? aero.cmAlphaDot,weight),
    cxQ:sample(1,aero.cxQ), cyP:sample(2,aero.cyP), cyR:sample(3,aero.cyR), czQ:sample(4,aero.czQ),
    clP:sample(5,aero.clP), clR:sample(6,aero.clR), cmQ:sample(7,aero.cmQ),
    cnP:sample(8,aero.cnP), cnR:sample(9,aero.cnR),
  };
}

// Beyond the measured envelope this is a continuous approximation. A
// separated plate has zero lift broadside and opposite lift in reverse.
function separation(alpha: number, peak: number) {
  return smooth((Math.abs(alpha) - peak) / (Math.PI/3 - peak));
}

/** Hermite branches meet at the same intercept and slope. The tangent
 * at each extremum vanishes. For 0 < m <= 3 the derivative inside each
 * branch is positive, so the controller can invert the whole interval. */
export function liftCoefficient(alphaRad: number, aero: AeroSpec = AERO): number {
  const peak = aero.clMaxAlphaRad;
  const magnitude = Math.abs(alphaRad);
  const limit = alphaRad < 0 ? -aero.clMax : aero.clMax;
  if (magnitude > peak) {
    const detached = aero.clSeparated * Math.sin(2 * alphaRad);
    return lerp(limit, detached, separation(alphaRad, peak));
  }
  const range = limit - aero.clZero;
  const m = aero.clAlpha * peak / Math.abs(range);
  const x = magnitude / peak;
  const fraction = x * (m + x * (3 - 2*m + x * (m - 2)));
  return aero.clZero + range * fraction;
}

export function alphaForLiftCoefficient(cl: number, aero: AeroSpec = AERO): number {
  const peak = aero.clMaxAlphaRad;
  if (cl >= aero.clMax) return peak;
  if (cl <= -aero.clMax) return -peak;
  if (cl === aero.clZero) return 0;
  return solveIncreasing(cl < aero.clZero ? -peak : 0, cl < aero.clZero ? 0 : peak,
    alpha => liftCoefficient(alpha, aero) - cl, 28);
}

export function waveDrag(mach: number, aero: AeroSpec = AERO): number {
  if (mach <= aero.waveDragOnsetMach) return 0;
  if (mach <= aero.waveDragPeakMach) {
    const t = (mach - aero.waveDragOnsetMach) / (aero.waveDragPeakMach - aero.waveDragOnsetMach);
    return aero.waveDragPeak * t * t * (3 - 2 * t);
  }
  const decay = Math.exp(-(mach - aero.waveDragPeakMach) / 0.9);
  return aero.waveDragSupersonicFloor + (aero.waveDragPeak - aero.waveDragSupersonicFloor) * decay;
}

export function inducedFactor(mach: number, aero: AeroSpec = AERO): number {
  if (mach <= 0.9) return aero.inducedK;
  return aero.inducedK * (1 + 1.9 * Math.min(mach - 0.9, 0.8));
}

export interface GroundEffect {
  liftFactor: number;
  inducedFactor: number;
}

export function groundEffect(heightAboveGroundM: number, spanM: number = GEOMETRY.wingSpanM): GroundEffect {
  const ratio = Math.max(heightAboveGroundM, 0) / spanM;
  if (ratio >= 1) return { liftFactor: 1, inducedFactor: 1 };
  const proximity = (1 - ratio) ** 2;
  return { liftFactor: 1 + 0.08 * proximity, inducedFactor: 1 - 0.30 * proximity };
}

function dragFromLiftCoefficient(cl: number, mach: number, aero: AeroSpec = AERO, groundFactor = 1): number {
  return aero.cd0 + waveDrag(mach, aero) + inducedFactor(mach, aero) * cl * cl * groundFactor;
}

export function coefficients(
  alphaRad: number,
  betaRad: number,
  mach: number,
  heightAboveGroundM: number,
  aero: AeroSpec = AERO,
  spanM: number = GEOMETRY.wingSpanM,
): AeroCoefficients {
  const ground = groundEffect(heightAboveGroundM, spanM);
  const attached = 1 - separation(alphaRad, aero.clMaxAlphaRad);
  // Alpha is undefined in pure lateral flow. Remove all dependence on
  // its value as the longitudinal flow approaches zero.
  const longitudinal = Math.cos(betaRad) ** 2;
  const cl = liftCoefficient(alphaRad, aero) * ground.liftFactor * longitudinal;
  const pressureDrag = aero.cdBroadside * Math.sin(alphaRad) ** 2 * (1 - attached) * longitudinal;
  const sideslipDrag = 1.35 * (1 - longitudinal);
  const cd = dragFromLiftCoefficient(cl, mach, aero, ground.inducedFactor) + pressureDrag + sideslipDrag;
  const cy = aero.cyBeta * Math.sin(betaRad) * Math.cos(betaRad);
  return { cl, cd, cy, stalled: Math.abs(alphaRad) > aero.clMaxAlphaRad };
}

export interface MomentCoefficients {
  roll: number;
  pitch: number;
  yaw: number;
}

export function momentCoefficients(
  alphaRad: number,
  betaRad: number,
  pHat: number,
  qHat: number,
  rHat: number,
  pitchCommand: number,
  rollCommand: number,
  yawCommand: number,
  aero: AeroSpec = AERO,
  alphaDotHat = 0,
): MomentCoefficients {
  // A departure flag has hysteresis. It must never switch the physical
  // forces discontinuously as a sensor crosses a threshold.
  const spanFlow = Math.cos(betaRad) ** 2;
  const attached = 1 - separation(alphaRad, aero.clMaxAlphaRad);
  const lateral = smooth((Math.abs(betaRad) - aero.betaDepartureRad) / .3);
  const eff = .20 + .80 * attached * spanFlow * (1 - .75*lateral);
  const cnBeta = aero.cnBeta * (1 - 2.4*lateral);
  const incidence = lerp(.5 * Math.sin(2 * alphaRad), alphaRad, attached);
  const pitch =
    (aero.cmZero + aero.cmAlpha * incidence) * spanFlow +
    aero.cmQ * qHat + aero.cmAlphaDot * alphaDotHat + aero.cmPitchCommand * pitchCommand * eff;
  const roll =
    aero.clBeta * betaRad +
    aero.clP * pHat +
    aero.clR * rHat +
    (aero.clRollCommand * rollCommand + aero.clYawCommand * yawCommand) * eff;
  const yaw =
    cnBeta * betaRad +
    aero.cnP * pHat +
    aero.cnR * rHat +
    (aero.cnYawCommand * yawCommand + aero.cnRollCommand * rollCommand) * eff;
  return { roll, pitch, yaw };
}
