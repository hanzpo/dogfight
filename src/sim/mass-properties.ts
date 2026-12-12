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

/** Estimate full-fuel moments assuming the reference radii of gyration. */
export function massProperties(
  emptyKg: number, internalFuelKg: number, startFuelFraction: number, ref: InertiaReference,
) {
  const ratio = (emptyKg + internalFuelKg) / ref.massKg;
  return {
    emptyKg, internalFuelKg, startFuelFraction,
    ixxKgM2: ref.ixx * ratio,
    iyyKgM2: ref.iyy * ratio,
    izzKgM2: ref.izz * ratio,
    ixzKgM2: ref.ixz * ratio,
  };
}
