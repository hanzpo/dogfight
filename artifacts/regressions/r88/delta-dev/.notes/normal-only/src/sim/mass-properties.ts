import { clamp } from "../math";
import { GRAVITY_MPS2 } from "./atmosphere";

export interface InertiaTensor {
  ixx: number;
  iyy: number;
  izz: number;
  ixz: number;
}

type InertiaReference = InertiaTensor & { massKg: number };

// NASA TP-1538, table I. SI data at the paper's 91,188 N loading.
// https://ntrs.nasa.gov/api/citations/19800005879/downloads/19800005879.pdf#page=49
export const F16_REFERENCE = {
  massKg: 91_188 / GRAVITY_MPS2,
  ixx: 12_875, iyy: 75_674, izz: 85_552, ixz: 1_331,
  spanM: 9.144,
};

/**
 * Stretch the reference mass distribution along body axes. Scaling each
 * diagonal moment independently can imply a negative mass variance.
 * X, Y, Z below are the integrals of x², y², z² against mass. Where only
 * plan dimensions are known, estimate depth by their geometric mean.
 */
export function stretchInertia(
  ref: InertiaReference, length: number, span: number, depth = Math.sqrt(length * span),
): InertiaReference {
  const { ixx, iyy, izz, ixz } = ref;
  const x = (iyy + izz - ixx) / 2 * length ** 2;
  const y = (ixx + izz - iyy) / 2 * span ** 2;
  const z = (ixx + iyy - izz) / 2 * depth ** 2;
  return { massKg: ref.massKg, ixx: y + z, iyy: x + z, izz: x + y, ixz: ixz * length * depth };
}

interface FuelProfile {
  /** Fuel fraction in the reference tensor. */
  referenceFill: number;
  /** End fraction and changes in kg·m² per added kg of fuel, from empty to full. */
  segments: readonly (readonly [end: number, xx: number, yy: number, zz: number, xz?: number])[];
}

/**
 * Build the curve once. Scale the reference at its known loading, then
 * integrate the fuel increments in each region relative to that loading.
 * Without tank data assume fuel and airframe have equal radii of gyration.
 */
export function massProperties(
  emptyKg: number, internalFuelKg: number, startFuelFraction: number, ref: InertiaReference,
  profile?: FuelProfile,
) {
  const referenceKg = internalFuelKg * (profile?.referenceFill ?? 1);
  const ratio = (emptyKg + referenceKg) / ref.massKg;
  const segments = profile?.segments ?? [[1, ref.ixx/ref.massKg, ref.iyy/ref.massKg,
    ref.izz/ref.massKg, ref.ixz/ref.massKg] as const];
  const inertiaCurve = [0, ...segments.map(s => s[0])].map(fill => {
    const fuelKg = fill * internalFuelKg;
    let ixx = ref.ixx * ratio, iyy = ref.iyy * ratio, izz = ref.izz * ratio, ixz = ref.ixz * ratio;
    let low = 0;
    for (const [end, xx, yy, zz, xz = 0] of segments) {
      const high = end * internalFuelKg;
      const delta = clamp(fuelKg,low,high) - clamp(referenceKg,low,high);
      ixx += delta * xx;
      iyy += delta * yy;
      izz += delta * zz;
      ixz += delta * xz;
      low = high;
    }
    return { fuelKg, ixx, iyy, izz, ixz };
  });
  return { emptyKg, internalFuelKg, startFuelFraction, inertiaCurve };
}
