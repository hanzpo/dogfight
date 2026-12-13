import type { DragPolar } from "./config";

/** A quadratic polar needs only the CD at CL = 0 and 1 because the
 * lookup interpolates in CL². Keep the span-efficiency estimate when
 * only the zero-lift curve is known. The first row anchors low speed. */
function parabolic(inducedK: number, points: readonly [mach:number, zero:number, k?:number][]) {
  const dragPolar: DragPolar = {
    mach: points.map(([mach]) => mach),
    clSquared: [0, 1],
    cd: [
      points.map(([,zero]) => zero),
      points.map(([mach,zero,k]) => zero + (k ?? inducedRise(mach,inducedK))),
    ],
  };
  return { cd0: points[0]![1], inducedK, dragPolar };
}

export function inducedRise(mach: number, k: number): number {
  return k * (1 + 1.9 * Math.min(Math.max(mach - .9, 0), .8));
}

// NASA TM-86042, fig. 2. Flight-derived F-15 data, estimated from a scan.
// CL = 0, .2, .3, .4, .6 and .8. The first column anchors the low-speed polar.
// https://ntrs.nasa.gov/api/citations/19860014116/downloads/19860014116.pdf#page=11
export const EAGLE_DRAG: DragPolar = {
  mach: [.6, .85, .9, .95, 1, 1.05, 1.1, 1.2, 1.4, 1.8, 2.2, 2.6],
  clSquared: [0, .2, .3, .4, .6, .8].map(cl => cl*cl),
  cd: [
    [.0196, .0200, .0205, .0225, .0265, .0335, .0390, .0460, .0445, .0435, .0420, .0405],
    [.0220, .0220, .0230, .0270, .0330, .0395, .0465, .0520, .0525, .0555, .0590, .0620],
    [.0285, .0280, .0295, .0335, .0415, .0500, .0580, .0650, .0675, .0775, .0870, .0975],
    [.0375, .0370, .0385, .0445, .0565, .0675, .0780, .0865, .0915, .1105, .1295, .1485],
    [.0770, .0740, .0765, .0860, .1055, .1215, .1355, .1505, .1705, .1740, .1770, .1800],
    [.1550, .1595, .1610, .1695, .1835, .1995, .2160, .2450, .3020, .2990, .2960, .2925],
  ],
};

// MAI fig. 4.26, MiG-29, reference area 38 m². The first point is
// the existing approach polar. At Mach .5 the digitized curve takes over.
export const fulcrumDrag = (k: number) => parabolic(k, [
  [.35, .026], [.5, .0244], [.7, .0236], [.8, .0240], [.85, .0248],
  [.9, .0262], [.95, .0315], [1, .0415], [1.05, .0481], [1.1, .0499],
  [1.2, .0506], [1.3, .0496], [1.5, .0479], [1.6, .0468], [1.7, .0456],
  [1.8, .0444], [2, .0429], [2.2, .0416], [2.3, .0410], [2.4, .0405],
]);

// Su-27 estimate. The .024 subsonic minimum is from Orenburg State,
// p. 116. The supersonic increment is inferred, see tools/verify.
export const flankerDrag = (k: number) => parabolic(k, [
  [.4, .0225], [.65, .0240], [.8, .0240], [.9, .0255], [.95, .0290],
  [1, .0360], [1.05, .0400], [1.15, .0410], [1.3, .0390], [1.5, .0360],
  [1.7, .0330], [2, .0300], [2.35, .0280], [2.5, .0275],
]);
