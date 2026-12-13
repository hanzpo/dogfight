import { clamp, degrees, radians } from "../math";
import { atmosphere } from "./atmosphere";

// DCS F-5E-3 flight manual §6.11: the thumb switch selects UP, FXD or AUTO,
// and the lever FULL overrides it. The flaps stop at 0/0, 12/8, 18/16 and
// 24/20 degrees of leading and trailing edge.
// https://www.digitalcombatsimulator.com/upload/iblock/528/DCS%20F-5%D0%95-3%20Flight%20Manual_ENG.pdf#page=108
export const TIGER_SWITCH = { up: 0, fixed: 1/3, auto: 2/3, full: 1 } as const;
export const TIGER_DETENTS = [TIGER_SWITCH.up, TIGER_SWITCH.fixed, TIGER_SWITCH.auto, TIGER_SWITCH.full] as const;
export const TIGER_POSITIONS = [[0,0],[12,8],[18,16],[24,20]] as const;
export const TIGER_LE_MAX_RAD = radians(24);

/** Indicated AOA units. The scale has no published conversion; 1.1° per
 * unit puts the 27–28 unit stall at the model's 31° lift peak. Estimate. */
export function tigerUnits(alphaRad: number) {
  return degrees(alphaRad) / 1.1;
}

const CLIMB_HIGH_PA = atmosphere(32_000 * .3048).pressurePa;
const DESCEND_LOW_PA = atmosphere(28_000 * .3048).pressurePa;

export interface TigerFlaps {
  stage: number;
  leadingDeg: number;
  trailingDeg: number;
  high: boolean;
}

/** Settled positions for a switch, gear and air data. `stage` and `high`
 * carry the AOA and altitude switching history between ticks. */
export function tigerFlaps(
  selector: number, gear: number, units: number, knots: number, mach: number, pressurePa: number,
  stage?: number, high?: boolean,
): TigerFlaps {
  const fast = knots >= 550 || mach >= .95;
  const aloft = pressurePa <= CLIMB_HIGH_PA || (pressurePa < DESCEND_LOW_PA && !!high);
  const at = (s: number, h = aloft) => ({stage:s, leadingDeg:TIGER_POSITIONS[s]![0], trailingDeg:TIGER_POSITIONS[s]![1], high:h});
  const detent = Math.round(selector * (TIGER_DETENTS.length-1));
  if (detent === 3) return at(3);
  if (detent === 0) return at(0);
  if (detent === 1) {
    if (fast) return at(0);
    return aloft ? {stage:1, leadingDeg:0, trailingDeg:8, high:true} : at(1);
  }
  if (gear > 0) return at(3);
  if (fast) return at(0);
  let s = stage ?? 0;
  if (knots < 330) {
    if (s < 2 && units >= 10.1) s = 2;
    if (s < 3 && units >= 13.6) s = 3;
    if (s === 3 && units < 12) s = 2;
    if (s === 2 && units < 10.1) s = 1;
    if (s === 1 && units < 7.5) s = 0;
  } else {
    s = Math.min(s,1);
    if (s === 0 && units >= 10.1) s = 1;
    if (s === 1 && units < 7.5) s = 0;
  }
  return at(s);
}

// T.O. 1F-5E-1 fig. 5-6 sheet 20, clean with tip missiles: +7.33 g
// symmetric and +5.8 g roll entry, and +6.5 and +5.2 g from 0.95 IMN with
// more than 2,200 lb of internal fuel. The first of the two marked Mach
// numbers is read as the F-5E. The 100 lb and 0.01 IMN ramps and the
// linear change with lateral stick are estimates.
// https://archive.org/download/F5EFFlightManual/F-5E-F-Flight-Manual_text.pdf#page=241
export const TIGER_LIMITS = {
  clean: {symmetricG: 7.33, rollG: 5.8}, heavy: {symmetricG: 6.5, rollG: 5.2}, heavyFuelLb: 2200, heavyMach: .95,
} as const;

export function tigerAllowable(fuelKg: number, mach: number, rollStick = 0) {
  const {clean, heavy, heavyFuelLb, heavyMach} = TIGER_LIMITS;
  const loaded = clamp((fuelKg/.45359237 - heavyFuelLb + 100)/100,0,1) * clamp((mach - heavyMach + .01)/.01,0,1);
  const lateral = Math.min(Math.abs(rollStick),1);
  const limit = (set: {symmetricG: number, rollG: number}) => set.symmetricG + (set.rollG-set.symmetricG) * lateral;
  return limit(clean) + (limit(heavy)-limit(clean)) * loaded;
}
