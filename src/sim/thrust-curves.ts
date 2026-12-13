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

// MAI, fig. 3.9. Twin-engine available thrust in thousands of kgf.
// Normalize to the 16,000 kgf reference on p. 94 and use the isothermal
// pressure law on p. 59 above 11 km. The 15 km trace is a cross-check.
export const FULCRUM_MAX = curve(.35, .55, 16, [
  [0,      [.4, .6, .8, .9, 1, 1.2, 1.35], [14.8, 16.6, 19, 20.5, 21.3, 23.1, 24]],
  [5_000,  [.4, .6, .8, 1, 1.2, 1.4, 1.6, 1.8], [8.7, 10, 11.7, 13.3, 15.7, 18.2, 20.3, 22.2]],
  [11_000, [.4, .6, .8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.35], [4, 4.6, 5.3, 6.3, 8, 10.2, 12.8, 14.3, 14.9, 15]],
]);

// AL-31F. Sha, fig. 2.5 (green), relative to the static bench point.
// https://mai.ru/upload/iblock/ca2/20190901-Dissetratsii-SHa-Mingun-_2_.pdf#page=65
export const AL31_DRY = curve(.35, .55, 7_440, [
  [0,      [.25, .5, 1, 1.2], [6_940, 6_630, 6_730, 6_830]],
  [2_000,  [.2, .5, .75, 1, 1.2, 1.3], [5_610, 5_710, 5_810, 5_960, 6_120, 6_120]],
  [5_000,  [.4, .5, .75, 1, 1.25, 1.5, 1.6], [3_980, 4_080, 4_490, 4_900, 5_200, 5_300, 5_350]],
  [8_000,  [.4, .5, .75, 1, 1.25, 1.5, 1.8], [2_650, 2_960, 3_270, 3_870, 4_290, 4_480, 4_590]],
  [11_000, [.5, .75, 1, 1.25, 1.5, 1.8, 2, 2.35], [1_940, 2_190, 2_650, 3_270, 3_670, 3_930, 3_880, 3_870]],
  [15_000, [.7, 1, 1.25, 1.5, 1.8, 2, 2.35], [1_120, 1_430, 1_840, 2_020, 2_050, 2_040, 2_050]],
]);

// Approximate AL-31F augmented ratio. CN115659520A table 1 has just four
// airborne points. Approximate the high-Mach plateau from dry thrust and
// estimate subsonic recovery from the similar twin-engine MAI traces.
// https://patentimages.storage.googleapis.com/3f/69/16/4af1f7b41c92a2/CN115659520A.pdf#page=6
export const AL31_MAX = curve(.35, .55, 1, [
  [0,      [.4, .6, .8, 1, 1.2, 1.35], [.93, 1.04, 1.19, 1.33, 1.44, 1.50]],
  [5_000,  [.4, .6, .8, 1, 1.2, 1.4, 1.6], [.54, .63, .73, .83, .94, 1.04, 1.08]],
  [8_000,  [.4, .6, .8, 1, 1.2, 1.5, 1.8], [.36, .415, .49, .57, .69, .854, .875]],
  [11_000, [.4, .6, .8, 1, 1.2, 1.5, 1.8, 2, 2.35], [.25, .29, .33, .4, .50, .662, .69, .66, .65]],
  [15_000, [.4, .6, .8, 1, 1.2, 1.5, 1.8, 2, 2.35], [.13, .145, .16, .205, .26, .35, .36, .349, .343]],
]);
