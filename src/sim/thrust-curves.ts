import { atmosphere } from "./atmosphere";
import type { ThrustCurve } from "./config";

type Row = readonly [heightM:number, mach:readonly number[], netThrust:readonly number[]];

/** Normalize a set of net thrust curves to the installed static rating in
 * the source units. Only ratios and static pressure enter the simulation. */
function curve(blendFromMach: number, fullFromMach: number, rating: number, rows: readonly Row[]): ThrustCurve {
  return {
    blendFromMach, fullFromMach,
    levels: rows.map(([heightM,mach,net]) => ({
      pressurePa: atmosphere(heightM).pressurePa, mach, ratio: net.map(value => value / rating),
    })),
  };
}

// NASA TM-86042 fig. 6. Approximate F-15 research aircraft net thrust,
// kN per engine at 0–50 kft. A proxy for the C, particularly above Mach 2.
// https://ntrs.nasa.gov/api/citations/19860014116/downloads/19860014116.pdf#page=15
const kft = 304.8;
export const EAGLE_MAX = curve(.35, .6, 96, [
  [0,        [.4, .6, .8, .9, 1, 1.2], [106, 114, 118, 121, 133, 135]],
  [10 * kft, [.4, .6, .8, .9, 1, 1.2, 1.4], [84, 91, 98, 102, 111, 124, 135]],
  [20 * kft, [.4, .6, .8, .9, 1, 1.2, 1.4, 1.6], [58, 67, 74, 77, 89, 99, 113, 126]],
  [30 * kft, [.4, .6, .8, .9, 1, 1.2, 1.4, 1.6, 1.8, 2], [37, 43, 50, 54, 65, 75, 87, 102, 113, 125]],
  [40 * kft, [.4, .6, .8, .9, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.35], [22, 26, 30, 32.5, 40.5, 51, 59, 69, 79.5, 88, 96.5, 94]],
  [50 * kft, [.4, .6, .8, .9, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.5], [13, 14.5, 16.5, 18, 24, 28.5, 33, 38.5, 46.5, 51.5, 55, 55.5, 54.5]],
]);
