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

// NASA CR-201651, appendix B, PLA 87 and 130 (klbf). The research
// model has a different static point. Retain the existing low-Mach fit,
// blend into the net-force data on the approach to Mach 1, and exclude
// the nonphysical negative extrapolations at low altitude.
// https://ntrs.nasa.gov/api/citations/19970017364/downloads/19970017364.pdf#page=34
export const VIPER_DRY = curve(.75, 1, 17.15, [
  [0,        [.8, .9, 1, 1.1, 1.2], [16.66, 16.49, 13.60, 12.25, 10.46]],
  [10 * kft, [.8, .9, 1, 1.1, 1.2, 1.4], [12.98, 13.38, 12.15, 11.71, 11.29, 8.18]],
  [20 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6], [8.95, 9.60, 9.40, 10.27, 10.39, 9.53, 6.72]],
  [30 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2], [5.83, 6.28, 6.29, 7.06, 7.94, 8.75, 8.35, 6, 2.75]],
  [40 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [3.67, 3.97, 3.98, 4.45, 5.07, 6.17, 6.34, 5.69, 3.65, 1.28]],
  [50 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [2.29, 2.47, 2.47, 2.78, 3.17, 3.81, 3.88, 3.43, 2.16, .739]],
]);

export const VIPER_MAX = curve(.8, 1.05, 29, [
  [0,        [.8, .9, 1, 1.1, 1.2, 1.4, 1.6], [34.51, 35.21, 35.20, 35.27, 35.45, 33.76, 32.45]],
  [10 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8], [27.73, 29.15, 30.58, 32.64, 34.94, 35.71, 31.63, 26.93]],
  [20 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2], [19.51, 21.71, 23.69, 25.54, 27.39, 30.88, 30.07, 26.86, 22.14]],
  [30 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [12.67, 14.26, 15.91, 18, 20.65, 23.30, 25.90, 24.39, 21.82, 18.12]],
  [40 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [7.83, 8.83, 9.92, 11.28, 12.89, 15.80, 17.94, 18.65, 16.91, 14.47]],
  [50 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [3.90, 4.85, 5.94, 6.82, 7.85, 9.64, 10.86, 11.20, 10.10, 8.68]],
  [60 * kft, [.8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.2], [2.08, 2.32, 2.47, 2.98, 3.74, 5.70, 6.49, 6.32, 5.77, 4.73]],
]);

// F404-GE-400 WT net force, NASA TM-4140 table 2, klbf. Intervening
// samples and ends of the envelope are estimates. Use the relative
// trends as proxies for the GE-402 and RM12 at their respective ratings.
// https://ntrs.nasa.gov/api/citations/19900002425/downloads/19900002425.pdf#page=13
export const F404_DRY = curve(.28, .4, 10.6, [
  [0,        [.4, .8, 1, 1.2, 1.4], [9.6, 10.2, 10.5, 10.3, 9]],
  [10 * kft, [.4, .8, 1, 1.2, 1.4], [7.318, 7.928, 8.4, 8.6, 8.4]],
  [30 * kft, [.4, .8, .9, 1.2, 1.4, 1.6, 1.8], [3.6, 4.25, 4.547, 5.478, 5.9, 6.1, 5.8]],
  [40 * kft, [.4, .8, 1, 1.2, 1.4, 1.6, 1.8], [2.2, 2.675, 3, 3.5, 3.9, 4.252, 4.2]],
]);

export const F404_MAX = curve(.28, .4, 16, [
  [0,        [.4, .8, 1, 1.2, 1.4], [16, 18, 19.8, 21, 20.5]],
  [10 * kft, [.4, .8, 1, 1.2, 1.4, 1.6], [11.664, 13.892, 15.6, 17.4, 18.5, 18.4]],
  [30 * kft, [.4, .8, .9, 1.2, 1.4, 1.6, 1.8, 2], [5.75, 7.4, 8.022, 10.477, 11.9, 13.3, 13.6, 13.2]],
  [40 * kft, [.4, .8, 1, 1.2, 1.4, 1.6, 1.8, 2], [3.6, 4.654, 5.65, 6.8, 7.95, 9.012, 9.6, 9.6]],
]);

// F-5E. Roth, AIAA 2001-3301 fig. 3 gives installed power per J85
// in hp. The first sea-level contour (1061 hp at M .118) implies
// 19.7 kN. Normalize the installed deck to that near-static reference
// before applying the game's rating. Below the first available Mach
// above 10 kft estimate the slope from the lower-altitude curves.
// https://repository.gatech.edu/server/api/core/bitstreams/3ff2e0b9-2e7f-4671-b250-e947dded9a0f/content#page=3
export const TIGER_MAX = curve(.32, .55, 19.7, [
  [0,        [.4, .6, .8, .9, 1, 1.1], [20.46, 21.85, 23.43, 24.59, 25.55, 26.60]],
  [10 * kft, [.4, .6, .8, .9, 1, 1.1, 1.2], [15.93, 17.01, 18.39, 19.02, 20.04, 20.74, 21.64]],
  [20 * kft, [.4, .6, .8, .9, 1, 1.1, 1.2, 1.4], [12, 13.04, 13.99, 14.62, 15.37, 15.83, 16.59, 18.37]],
  [30 * kft, [.4, .6, .8, .9, 1, 1.1, 1.2, 1.4, 1.6], [9, 9.7, 10.49, 10.94, 11.4, 11.83, 12.4, 13.73, 14.96]],
  [40 * kft, [.4, .6, .8, .9, 1, 1.1, 1.2, 1.4, 1.6, 1.8, 2], [6.2, 6.7, 7.23, 7.60, 7.9, 8.26, 8.58, 9.50, 10.33, 10.63, 10.91]],
  [50 * kft, [.4, .6, .8, 1, 1.1, 1.2, 1.4, 1.6, 1.8], [3.8, 4.1, 4.5, 4.9, 5.12, 5.42, 5.91, 6.44, 6.68]],
]);

// M53-P2, Roux fig. 5.7 (Toussaint curves), kN. Apply the supersonic
// pressure recovery of eq. 5.2 to the chart samples once at startup.
// http://www.elodieroux.com/ReportFiles/ModelesMoteurVersionPublique.pdf#page=183
function mirageCurve(rating:number, data: readonly [altitudeM:number, force:readonly number[]][]) {
  const mach = [.4, .6, .8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2];
  const rows: Row[] = data.map(([height,force]) => [
    height, mach.slice(0,force.length),
    force.map((kn,i) => kn * (1 - .075 * Math.max(0,mach[i]!-1)**1.35)),
  ]);
  return curve(.32,.5,rating,rows);
}

export const MIRAGE_DRY = mirageCurve(61.14, [
  [0,      [53.38, 54.04, 56.77, 61.45, 67.88]],
  [4_000,  [40, 40.88, 43.39, 47.4, 52.64, 59.22]],
  [8_000,  [27.43, 28.39, 30.53, 33.72, 37.93, 43.03, 49.09, 56.18]],
  [12_000, [16.93, 17.67, 19.14, 21.37, 24.33, 27.88, 32.01, 36.89, 42.35, 48.63]],
  [16_000, [8.95, 9.31, 10.13, 11.32, 12.86, 14.72, 17, 19.52, 22.47, 25.8]],
]);
export const MIRAGE_MAX = mirageCurve(95.52, [
  [0,      [90.93, 96.76, 107.09, 122.39, 142.94]],
  [4_000,  [67.79, 72.44, 80.56, 92.22, 107.59, 127.25]],
  [8_000,  [46.35, 49.89, 55.87, 64.34, 75.58, 89.69, 107.27, 128.85]],
  [12_000, [28.46, 30.82, 34.73, 40.31, 47.63, 56.86, 68.24, 82.05, 98.75, 119.2]],
  [16_000, [15.08, 16.26, 18.33, 21.3, 25.22, 30.1, 36.15, 43.54, 52.4, 63.26]],
]);
