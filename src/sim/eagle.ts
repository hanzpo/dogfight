import { clamp, degrees, radians, sample } from "../math";
import { GRAVITY_MPS2 } from "./atmosphere";
import type { FlightSpec } from "./config";

// NASA TM-72861, figs. 17 and 18: the stick moves 0.135 m aft and 0.075 m
// forward of neutral, and the CAS commands load from stick position on two
// gradients. Points read from fig. 18; the last slope runs on to each stop.
// https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=40
export const EAGLE_STICK = {
  aftM: .135, forwardM: .075,
  metres: [-.065, -.026, 0, .031, .091], loads: [-4, -1.5, 1, 3.5, 8],
} as const;

export function eagleCommand(stick: number) {
  const {aftM, forwardM, metres, loads} = EAGLE_STICK;
  const x = stick * (stick < 0 ? forwardM : aftM);
  const last = metres.length - 1;
  if (x > metres[last]!) return loads[last]! + (x-metres[last]!) * (loads[last]!-loads[last-1]!) / (metres[last]!-metres[last-1]!);
  if (x < metres[0]!) return loads[0]! + (x-metres[0]!) * (loads[1]!-loads[0]!) / (metres[1]!-metres[0]!);
  return sample(x, metres, loads);
}

/** Pitch ratio as a fraction of full stabilator travel per full aft stick.
 * T.O. 1F-15C-1 §3.11.1: scheduled from air data for the same g per stick
 * at any speed, highest at low speed. The cam is modelled as the ratio that
 * would give the fig. 18 gradient at the fighting weight, within the 6:1
 * range of the F-15 trainer notes. */
export function eagleRatio(flight: FlightSpec, qbar: number, speedMps: number) {
  const {aero, geometry, mass, surfaces, flcs} = flight;
  const weight = (mass.emptyKg + mass.internalFuelKg*mass.startFuelFraction) * GRAVITY_MPS2;
  const perG = -aero.cmAlpha * weight / (Math.max(qbar,1) * geometry.wingAreaM2 * aero.clAlpha)
    - aero.cmQ * GRAVITY_MPS2 * geometry.meanChordM / (2*Math.max(speedMps,30)**2);
  const stab = perG * surfaces.elevatorMaxRad / aero.cmPitchCommand;
  const {maxRatio} = flcs.eagle!;
  return clamp(stab * (eagleCommand(1)-1) / surfaces.elevatorMaxRad, maxRatio/6, maxRatio);
}

// TN D-7941 table 3: the pitch boost servo stops at 25° up and 15° down.
// NASA TM-72861 appendix: ±10° of CAS authority, reduced once the mechanical
// command passes 19° up or 5° down; TN D-7941 fig. 14 tapers it to zero at
// the boost servo stop.
// https://ntrs.nasa.gov/api/citations/19750012221/downloads/19750012221.pdf#page=29
export const EAGLE_BOOST = {upRad: radians(25), downRad: radians(15)} as const;
export function eagleCasLimits(mechanicalRad: number, authorityRad: number) {
  const {upRad, downRad} = EAGLE_BOOST;
  const up = clamp((upRad - mechanicalRad) / (upRad - radians(19)), 0, 1);
  const down = clamp((downRad + mechanicalRad) / (downRad - radians(5)), 0, 1);
  return {up: authorityRad * up, down: authorityRad * down};
}

// NASA TM-72861, fig. 20: aileron per cm of lateral stick against the
// collective mechanical stabilator command, 2.0°/cm in the middle and with
// the gear down. T.O. 1F-15C-1 §3.11.2: full lateral authority above 60°/s
// of yaw rate.
// https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=42
const ROLL_STAB = [-15, -10.5, -1.5, 2.8, 8.3, 26];
const ROLL_RATIO = [.15, .15, 1, 1, .25, .25];
export function eagleRollRatio(mechanicalRad: number, gear: number, yawRateRadS: number) {
  if (gear > 0 || Math.abs(yawRateRadS) > radians(60)) return 1;
  return sample(degrees(mechanicalRad), ROLL_STAB, ROLL_RATIO);
}

// NASA TM-72861 appendix and fig. 23: read with the roll ratio of fig. 20,
// the interconnect gives almost no rudder near neutral, 0.55° of proverse
// rudder per degree of aileron with back stick and 0.85° adverse with
// forward stick. The zero lies near 3.3° down, or at neutral with the flaps
// down, with the same slopes. T.O. 1F-15C-1 §3.11.2: off supersonic and on
// the ground. The ramps that end at the roll ratio knees, 8.3° up and 10.5°
// down, and the blend from M .95 to 1 are estimates.
// https://ntrs.nasa.gov/api/citations/19790015808/downloads/19790015808.pdf#page=14
export function eagleInterconnect(mechanicalRad: number, flapFraction: number, mach: number) {
  const zero = -3.3 * (1-flapFraction);
  const x = degrees(mechanicalRad);
  const perAileron = x >= zero ? Math.min(.55,.55*(x-zero)/11.6) : Math.max(-.85,.85*(x-zero)/7.2);
  return perAileron * clamp((1-mach)/.05,0,1);
}

export function eagleStickFor(load: number) {
  const {aftM, forwardM, metres, loads} = EAGLE_STICK;
  const last = metres.length - 1;
  const x = load > loads[last]!
    ? metres[last]! + (load-loads[last]!) * (metres[last]!-metres[last-1]!) / (loads[last]!-loads[last-1]!)
    : load < loads[0]!
      ? metres[0]! + (load-loads[0]!) * (metres[1]!-metres[0]!) / (loads[1]!-loads[0]!)
      : sample(load, loads, metres);
  return x / (x < 0 ? forwardM : aftM);
}

// US patent 4,302,745, cols. 4 and 5: the F-15 overload warning system
// allows 336,000/GW g up to 9.0 g at M .92 and below, and 274,000/GW g up
// to 7.33 g above, with GW in pounds and a hysteresis band from M .91 to
// .92. Lateral stick lowers it by up to 20% over 4.12 in of effective
// travel, 4 in of real travel. T.O. 1F-15C-1 §3.23.2: it warns and does
// not limit. The linear change across the band is an estimate.
// https://patentimages.storage.googleapis.com/dd/1c/da/f0c1baa0d059b3/US4302745.pdf#page=4
export const EAGLE_OWS = {
  subsonic: {weightG: 336_000, maxG: 9}, supersonic: {weightG: 274_000, maxG: 7.33}, mach: [.91, .92],
  lateral: .2 * 4 / 4.12,
} as const;

export function eagleAllowable(massKg: number, mach: number, rollStick = 0) {
  const {subsonic, supersonic, mach: [from, to], lateral} = EAGLE_OWS;
  const pounds = massKg / .45359237;
  const low = Math.min(subsonic.maxG, subsonic.weightG/pounds);
  const high = Math.min(supersonic.maxG, supersonic.weightG/pounds);
  return (low + (high-low) * clamp((mach-from)/(to-from),0,1)) * (1 - lateral*Math.min(Math.abs(rollStick),1));
}
