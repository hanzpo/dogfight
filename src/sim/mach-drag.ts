import type { DragPolar } from "./config";

type PolarPoint = readonly [mach:number, cdZero:number, k?:number, clAtMinDrag?:number];
interface LiftTrace {
  mach: number;
  samples: readonly [cl:number, cd:number][];
}

/** At a Mach with measured drag versus lift, sample the other columns
 * at those same lift values. Otherwise the points CL = 0 and 1 suffice
 * because the lookup interpolates in CL². The first column anchors low speed. */
function parabolic(inducedK: number, points: readonly PolarPoint[], trace?: LiftTrace) {
  const lifts = trace ? [0,...trace.samples.map(([cl]) => cl)] : [0,1];
  const slopes = points.map(([mach,,k]) => k ?? inducedRise(mach,inducedK));
  // CD0 + k (CL² − 2 CLmin CL) puts the minimum at CLmin and
  // preserves drag at zero lift. Store the signed term separately.
  const linear = points.map((point,i) => -2 * slopes[i]! * (point[3] ?? 0));
  const dragPolar: DragPolar = {
    mach: points.map(([mach]) => mach),
    clSquared: lifts.map(cl => cl*cl),
    cd: lifts.map((cl,j) => points.map(([mach,zero],i) => {
      if (j && trace?.mach === mach) return trace.samples[j-1]![1] - linear[i]!*cl;
      return zero + slopes[i]!*cl*cl;
    })),
    linear: linear.some(value => value !== 0) ? linear : undefined,
  };
  return { cd0: points[0]![1], inducedK, dragPolar };
}

function inducedRise(mach: number, k: number): number {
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

// NASA TP-3414, table 5 and figs. 23–25. At Mach .9, CL at minimum
// drag is .04 for the F-16C and .05 for the Hornet. At .6 and 1.3
// estimate the shift from maximum L/D. Intermediate rows are estimates.
// https://stanford.edu/~cantwell/AA200_Course_Material/NASA_Tech_paper_3414_X29_performance_1994.pdf#page=53

// The last four rows use the F-16C wind-tunnel CDmin and (L/D)max
// with an estimated .05 shift. NASA TP-3355, p. 101 of the scan.
export const VIPER_DRAG = parabolic(.1235, [
  [.4, .0215], [.6, .0199, .1235, .037], [.8, .0204, .128, .04],
  [.9, .0224, .14, .04], [.95, .026, .155, .045], [1, .0335, .18, .05],
  [1.05, .040, .205, .05], [1.15, .0445, .235, .055], [1.3, .0465, .27, .055],
  [1.6, .0515, .296, .05], [1.8, .0508, .349, .05],
  [2, .0497, .412, .05], [2.16, .0490, .444, .05],
], {mach:.9, samples:[[.202,.0258], [.404,.0406], [.606,.0712]]});

// Beyond Mach 1.3 use a modest decrease in zero-lift drag, following
// the trend of the F-15 data. No matching high-Mach Hornet polar.
export const hornetDrag = (k: number) => parabolic(k, [
  [.4, .0235], [.6, .0239, .11, .027], [.8, .025, .115, .04],
  [.9, .0269, .126, .05], [.95, .0335, .145, .05], [1, .043, .17, .055],
  [1.05, .051, .19, .055], [1.15, .056, .22, .06], [1.3, .058, .244, .06],
  [1.6, .055, .30, .055], [1.8, .0535, .35, .05], [2, .053, .40, .05],
], {mach:.9, samples:[[.22,.0299], [.44,.0458], [.66,.0841]]});

// Gripen estimate. Apply the wave increment of the complete canard delta
// in NASA TP-2580 fig. 16 to the existing Gripen profile drag. The test
// model is more slender and the transonic gap in the plot is interpolated.
// https://ntrs.nasa.gov/api/citations/19860014090/downloads/19860014090.pdf#page=60
export const gripenDrag = (k: number) => parabolic(k, [
  [.45, .0205], [.6, .0206], [.8, .0205], [.9, .0215], [.95, .0229],
  [1, .030], [1.05, .035], [1.2, .0359], [1.7, .0348],
  [2, .0342], [2.17, .0339], [2.47, .0337],
]);

// Roth, fig. 2, clean F-5E. Sum of the friction and wave contours
// near 36 kft. Altitude variation of skin friction is unresolved.
// https://repository.gatech.edu/server/api/core/bitstreams/f662b597-d70b-4d57-94fd-9bc4a98c84a6/content#page=6
export const tigerDrag = (k: number) => parabolic(k, [
  [.4, .0195], [.6, .0176], [.8, .0170], [.85, .0213], [.9, .0256],
  [.95, .0297], [1, .0335], [1.05, .0352], [1.1, .0366], [1.2, .0388],
  [1.4, .0385], [1.6, .0380], [1.7, .0378], [1.8, .0375],
]);

// Mirage estimate. Add the drag rise of a tailless delta in free
// flight to the Mirage's own profile. Above Mach 1.46 extrapolate
// the small decline seen in the slender delta tunnel data.
// https://ntrs.nasa.gov/api/citations/20090022754/downloads/20090022754.pdf#page=43
export const mirageDrag = (k: number) => parabolic(k, [
  [.55, .019], [.75, .019], [.9, .0195], [.94, .021], [.96, .024],
  [1, .033], [1.1, .0345], [1.2, .035], [1.3, .035], [1.46, .0345],
  [1.7, .0340], [2, .0335], [2.2, .0333], [2.47, .033],
]);

// J-10A. Retain the estimated transonic peak and supersonic decline
// from the original flight fit. No measured polar for this installation.
export const j10Drag = (k: number) => parabolic(k, [
  [.6, .0205], [.86, .0205], [.9, .0226], [.94, .0277], [.98, .0341],
  [1.02, .0401], [1.06, .0439], [1.08, .0445], [1.2, .0432],
  [1.4, .0414], [1.7, .0393], [2, .0378], [2.3, .0367], [2.8, .0356],
]);
