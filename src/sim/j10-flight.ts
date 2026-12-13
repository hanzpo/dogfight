import { radians } from "../math";
import { GRAVITY_MPS2 } from "./atmosphere";
import { j10Drag } from "./mach-drag";
import { AL31_DRY, AL31_MAX } from "./thrust-curves";
import { SURFACES, type FlightSpec, type RateTable } from "./config";
import { aero, deltaLift, engine, flcs, geometry, inducedK, scaledMass } from "./flight-spec";

// Vayu, issue IV/2020, J-10A three-view, dimensions and load limits.
// https://www.vayuaerospace.in/Issue/202010071813439609.pdf#page=37
const area = 33, span = 9.75, length = 16.43;
// Integrating the tapered planform (including the carry-through) gives
// a 4.62 m mean chord. The coefficient area remains the published 33 m².
const chord = 4.62;
const { elevatorMaxRad, aileronMaxRad, rudderMaxRad } = SURFACES;

// Low-speed derivatives estimated by a vortex lattice of the wing,
// foreplanes and fins at 90 m/s, neutral controls. Rates use b/2V for p,r
// and c/2V for q, with the CG 1.33 m aft of the model origin. No fuselage.
const rates: RateTable = {
  fullThroughMach: .35,
  rows: [
    // α      CXq     CYp     CYr      CZq      Clp     Clr      Cmq      Cnp      Cnr
    [-8, -.3408, -.2933, .5077, -4.3700, -.2767, -.0086, -1.9493,  .1427, -.2645],
    [-4, -.1708, -.1734, .4915, -4.4293, -.2776,  .0266, -1.9456,  .0922, -.2584],
    [ 0,      0, -.0526, .4728, -4.4669, -.2772,  .0617, -1.9324,  .0413, -.2511],
    [ 4,  .1708,  .0684, .4519, -4.4829, -.2753,  .0965, -1.9099, -.0098, -.2426],
    [ 8,  .3408,  .1891, .4287, -4.4769, -.2722,  .1308, -1.8780, -.0608, -.2328],
    [12,  .5092,  .3089, .4035, -4.4492, -.2677,  .1645, -1.8369, -.1116, -.2220],
    [16,  .6750,  .4271, .3763, -4.3998, -.2619,  .1974, -1.7869, -.1618, -.2100],
  ],
};

// First-series AL-31FN estimate from AL-31F sea-level static data.
// https://airshow.ru/expo/696/prod_1002_r.htm
// https://roe.ru/pdfs/pdf_4785.pdf#page=1
// Convert kg/(kgf h) to kg/(N s) at both ratings.
const dryN = 7_770 * GRAVITY_MPS2, wetN = 12_500 * GRAVITY_MPS2;
const perKgfHour = 1 / (GRAVITY_MPS2 * 3600);

export const J10_FLIGHT: FlightSpec = {
  approachAlphaRad: radians(12),
  geometry: geometry(area, span, length, chord),
  // Early single-seat empty weight and 2,900 + 300 kg internal fuel.
  // https://mil.sina.cn/sd/2019-05-14/detail-ihvhiews1757107.d.html?vt=4
  // Exclude the estimated 0.85 m nose probe from the inertia scaling.
  mass: scaledMass(8_890, 3_200, .6, span, length - .85),
  engine: engine(dryN, wetN, .75 * perKgfHour, 1.92 * perKgfHour, {
    military: AL31_DRY, maximum: AL31_MAX, spoolUpTau: 1,
  }),
  aero: aero({
    rateTable: rates,
    // Small-angle lift from the same lattice. Vortex strength from the
    // Polhamus curve near AR 2.88. One polar includes scheduled high
    // lift like the Gripen. Separation and drag are estimates.
    ...deltaLift(3.25, 3.33), clZero: .06, clMax: 1.88, clMaxAlphaRad: radians(30), clSeparated: .55,
    ...j10Drag(inducedK(span, area, .73)),
    // Assume 4% relaxed stability for the complete canard aircraft.
    cmAlpha: .13, cmZero: -.01, cmQ: -6.9,
    // Lattice slopes per radian at ±2°. One pitch channel couples the
    // foreplanes to opposite trailing-edge deflection of the elevons.
    cmPitchCommand: (.164 + .708) * elevatorMaxRad,
    clRollCommand: .260 * aileronMaxRad, cnRollCommand: .028 * aileronMaxRad,
    clYawCommand: -.048 * rudderMaxRad, cnYawCommand: .134 * rudderMaxRad,
    alphaDepartureRad: radians(36),
  }),
  // Command gains and actuator limits are estimates for the game aircraft.
  surfaces: SURFACES,
  // Vayu IV/2020 p. 37: +9/−3 g. The 26° limit and roll rate are estimates.
  // https://www.vayuaerospace.in/Issue/202010071813439609.pdf#page=37
  flcs: flcs(9, 26, 300, {
    slowTrimAlphaRad: radians(13), approachRollFraction: .48, approachPitchGain: 1, loadedRollReduction: .5,
    // Keep the incidence and load loops within the servo response on
    // a full reversal at low density, where the same Mach gives less q.
    alphaTrackingGain: 1.7, loadFeedbackGain: 1.8, pitchRateGain: .46, rollRateGain: .18,
  }),
};
