import { radians } from "../math";
import { BASE_AERO, BASE_ENGINE, FLCS, GEOMETRY, type AeroSpec, type EngineSpec, type FlcsSpec, type FlightSpec } from "./config";
import { F16_REFERENCE, massProperties, stretchInertia } from "./mass-properties";

/** Fallback for airframes with no measured mass distribution. */
export function scaledMass(
  emptyKg: number, internalFuelKg: number, startFuelFraction: number, spanM: number, lengthM: number,
): FlightSpec["mass"] {
  const estimate = stretchInertia(F16_REFERENCE, lengthM / GEOMETRY.lengthM, spanM / F16_REFERENCE.spanM);
  return massProperties(emptyKg, internalFuelKg, startFuelFraction, estimate);
}

export function geometry(wingAreaM2: number, wingSpanM: number, lengthM: number, meanChordM: number): FlightSpec["geometry"] {
  return { wingAreaM2, wingSpanM, referenceSpanM:wingSpanM, lengthM, meanChordM, aspectRatio: (wingSpanM * wingSpanM) / wingAreaM2 };
}

/** Induced drag from aspect ratio and a span efficiency; deltas are less efficient than swept wings. */
export function inducedK(wingSpanM: number, wingAreaM2: number, efficiency: number): number {
  return 1 / (Math.PI * ((wingSpanM * wingSpanM) / wingAreaM2) * efficiency);
}

export function engine(
  dryN: number,
  wetN: number,
  tsfcMilitary: number,
  tsfcAfterburner: number,
  curves: Pick<EngineSpec, "maximum" | "military"> & { spoolUpTau?: number },
): EngineSpec {
  return { ...BASE_ENGINE, militaryThrustSlN: dryN, afterburnerThrustSlN: wetN, tsfcMilitary, tsfcAfterburner, ...curves };
}

export function aero(overrides: Partial<AeroSpec> & Pick<AeroSpec, "dragPolar">): AeroSpec {
  return { ...BASE_AERO, clZero:.09, ...overrides };
}

// Polhamus, NASA TN D-3767, eq. 15. Sample the potential and vortex
// lift and their derivative once, before breakdown becomes important.
// https://ntrs.nasa.gov/api/citations/19670003842/downloads/19670003842.pdf#page=12
export function deltaLift(clAlpha: number, kv: number) {
  const alphaRad = radians(15);
  const s = Math.sin(alphaRad), c = Math.cos(alphaRad);
  const deltaCl = s*c*(clAlpha*c + kv*s);
  const slope = clAlpha*c*(1 - 3*s*s) + kv*s*(2 - 3*s*s);
  return {clAlpha, liftKnot:{alphaRad,deltaCl,slope}};
}

export function flcs(maxLoadFactor: number, alphaLimitDeg: number, rollRateDegS: number, extra: Partial<FlcsSpec> = {}): FlcsSpec {
  return {
    ...FLCS,
    maxLoadFactor,
    alphaLimitRad: radians(alphaLimitDeg),
    rollAlphaFadeStartRad: radians(alphaLimitDeg * 0.6),
    maxRollRateRadS: radians(rollRateDegS),
    ...extra,
  };
}
