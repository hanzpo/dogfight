import { expect, it } from "vitest";
import { radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { advanceAirbrake } from "../src/sim/airbrake";
import { airframe } from "../src/sim/airframes";
import { pressureAtKeas } from "../src/sim/atmosphere";
import { AIRBRAKE_TICKS, FLIGHT_DT, FLIGHT_HZ } from "../src/sim/config";
import {
  EAGLE_STICK, eagleAllowable, eagleCasLimits, eagleCommand, eagleInterconnect, eagleRatio, eagleRollRatio, eagleStickFor,
} from "../src/sim/eagle";
import { createFlcsState, stepFlcs } from "../src/sim/flcs";
import { stepAircraft } from "../src/sim/flight-model";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { pilotPitch, type PilotInputs } from "../src/sim/pilot";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { FULL_STICK_POINTS, fullAftStick } from "./helpers/full-stick";

const eagle = airframe("f15c");
const hands = { pitch: 0, roll: 0, yaw: 0, throttle: 1, fire: false };

function pull(v: number, h: number, pitch = 1, seconds = 3) {
  const jet = createNeutralMerge({...neutralMerge, airframes:{"blue-1":"f15c"}, startSpeedMps:v, startAltitudeM:h})
    .aircraft[0]!;
  jet.commandedControls = { ...hands, pitch };
  let peak = 0, alpha = 0;
  for (let i = 0; i < seconds * FLIGHT_HZ; i++) {
    stepAircraft(jet, FLIGHT_DT);
    peak = Math.max(peak, jet.loadFactor);
    alpha = Math.max(alpha, jet.aoaRad);
  }
  return {peak, alpha, jet};
}

// NASA TM-72861 fig. 18: about 0.5 in of stick per g, so the 13.5 cm of
// aft travel asks for a little over 11 g. T.O. 1F-15C-1 §3.23.2: no load
// limiter, only an over-g warning.
it("commands load from stick position on the measured gradient", () => {
  expect(eagleCommand(0)).toBe(1);
  expect(eagleCommand(.091/EAGLE_STICK.aftM)).toBeCloseTo(8,9);
  expect(eagleCommand(1)).toBeGreaterThan(11);
  expect(eagleCommand(1)).toBeLessThan(11.6);
  expect(eagleCommand(-1)).toBeLessThan(-4);
  for (let x = -1; x < 1; x += .05) expect(eagleCommand(x+.05)).toBeGreaterThan(eagleCommand(x));
});

it("lowers the pitch ratio as dynamic pressure rises, inside a 6:1 range", () => {
  const {maxRatio} = eagle.flcs.eagle!;
  expect(eagleRatio(eagle, airData(0,60).qbar, 60)).toBe(maxRatio);
  let previous = Infinity;
  for (const v of [100,150,200,250,300,350,400]) {
    const ratio = eagleRatio(eagle, airData(1500,v).qbar, v);
    expect(ratio).toBeLessThanOrEqual(previous);
    expect(ratio).toBeGreaterThanOrEqual(maxRatio/6);
    previous = ratio;
  }
  expect(previous).toBeLessThan(maxRatio/3);
});

it("tapers the pitch CAS to zero at the boost servo stops", () => {
  const ten = radians(10);
  expect(eagleCasLimits(0, ten)).toEqual({up: ten, down: ten});
  expect(eagleCasLimits(radians(19), ten).up).toBeCloseTo(ten, 12);
  expect(eagleCasLimits(radians(25), ten).up).toBe(0);
  expect(eagleCasLimits(-radians(5), ten).down).toBeCloseTo(ten, 12);
  expect(eagleCasLimits(-radians(15), ten).down).toBe(0);
});

it("follows the roll ratio and aileron-rudder interconnect schedules", () => {
  expect(eagleRollRatio(0, 0, 0)).toBe(1);
  expect(eagleRollRatio(radians(12), 0, 0)).toBe(.25);
  expect(eagleRollRatio(-radians(12), 0, 0)).toBe(.15);
  expect(eagleRollRatio(radians(12), 1, 0)).toBe(1);
  expect(eagleRollRatio(radians(12), 0, radians(61))).toBe(1);
  expect(eagleInterconnect(-radians(3.3), 0, .5)).toBeCloseTo(0, 12);
  expect(eagleInterconnect(radians(20), 0, .5)).toBeCloseTo(.55, 12);
  expect(eagleInterconnect(-radians(12), 0, .5)).toBeCloseTo(-.85, 12);
  expect(eagleInterconnect(0, 1, .5)).toBe(0);
  expect(eagleInterconnect(-radians(4), 1, .5)).toBeLessThan(eagleInterconnect(-radians(4), 0, .5));
  expect(eagleInterconnect(radians(20), 0, 1.01)).toBe(0);
});

it("blows the flaps up at 250 knots and lowers them again at 240", () => {
  const flight = eagle;
  const state: WingState = { flapFraction: 1 };
  const at = (knots: number) => {
    const air = airData(0, Math.sqrt(2*pressureAtKeas(knots)/1.225));
    for (let i = 0; i < 4 * FLIGHT_HZ; i++) wingAt(flight, air, radians(5), 1, 1, false, state, FLIGHT_DT);
    return state.flapFraction;
  };
  expect(at(230)).toBe(1);
  expect(at(245)).toBe(1);
  expect(at(252)).toBe(0);
  expect(at(245)).toBe(0);
  expect(at(238)).toBe(1);
});

it("retracts the speedbrake above the AOA limit and extends it again below", () => {
  let ticks = 0;
  for (let i = 0; i < 2 * FLIGHT_HZ; i++) ticks = advanceAirbrake("f15c", ticks, true, FLIGHT_DT, .6, 3000, 0, false, radians(10));
  expect(ticks).toBe(AIRBRAKE_TICKS);
  for (let i = 0; i < 2 * FLIGHT_HZ; i++) ticks = advanceAirbrake("f15c", ticks, true, FLIGHT_DT, .6, 3000, 0, false, radians(20));
  expect(ticks).toBe(0);
  ticks = advanceAirbrake("f15c", ticks, true, FLIGHT_DT, .6, 3000, 0, false, radians(10));
  expect(ticks).toBeGreaterThan(0);
});

it("holds 1 g at neutral stick and a steady load at part stick", () => {
  const neutral = pull(250, 3000, 0, 8);
  expect(Math.abs(neutral.jet.loadFactor - 1)).toBeLessThan(.1);
  const part = pull(250, 3000, .3, 8);
  const command = eagleCommand(.3*eagleStickFor(9));
  expect(part.jet.loadFactor).toBeGreaterThan(command - .5);
  expect(part.jet.loadFactor).toBeLessThan(command + .5);
});

// US patent 4,302,745, cols. 4 and 5: the overload warning system allows
// 336,000/GW g, at most 9 g, to M .92 and 274,000/GW g, at most 7.33 g,
// above, less up to 20% with lateral stick.
it("schedules the overload warning limit with weight, Mach and lateral stick", () => {
  const pounds = (lb: number) => lb * .45359237;
  expect(eagleAllowable(pounds(36_000), .8)).toBe(9);
  expect(eagleAllowable(pounds(42_000), .8)).toBeCloseTo(8, 9);
  expect(eagleAllowable(pounds(36_000), 1.2)).toBeCloseTo(7.33, 9);
  expect(eagleAllowable(pounds(42_000), 1.2)).toBeCloseTo(274/42, 9);
  expect(eagleAllowable(pounds(36_000), .8, 1)).toBeCloseTo(9*(1-.8/4.12), 9);
  for (let x = -1; x <= 1; x += .125) expect(eagleCommand(eagleStickFor(eagleCommand(x)))).toBeCloseTo(eagleCommand(x), 9);
});

function pilotInputs(v: number, h: number): PilotInputs {
  const {qbar, mach} = airData(h, v);
  const massKg = eagle.mass.emptyKg + eagle.mass.internalFuelKg*eagle.mass.startFuelFraction;
  return {massKg, fuelKg: massKg-eagle.mass.emptyKg, mach, dynamicPressurePa: qbar, trueAirspeedMps: v, thrustN: 0,
    gravityLoad: 1, pitchDatum: 0, pitchRateRadS: 0, rollStick: 0};
}

// The pilot model is an estimate. Across the change from full travel to the
// pull to the limit, the stick and the stabilator command move without a step.
it("moves the pilot stick and tail command smoothly from full travel to the limit pull", () => {
  let stick = pilotPitch(1, eagle, pilotInputs(100, 1500)), tail = NaN;
  expect(stick).toBe(1);
  let largest = {stick: 0, tail: 0};
  for (let v = 100; v <= 290; v += .05) {
    const input = pilotInputs(v, 1500);
    const next = pilotPitch(1, eagle, input);
    const state = createFlcsState(eagle.surfaces);
    stepFlcs(state, {pitchStick: next, rollStick: 0, yawPedal: 0, alphaRad: radians(5), betaRad: 0, p: 0, q: 0, r: 0,
      trueAirspeedMps: v, dynamicPressurePa: input.dynamicPressurePa, loadFactor: 1, massKg: input.massKg, thrustN: 0,
      incidenceHoldRateRadS: 0, pitchCouplingNm: 0, mach: input.mach, altitudeM: 1500, gravityLoad: 1}, FLIGHT_DT, eagle);
    if (!Number.isNaN(tail)) largest = {stick: Math.max(largest.stick, Math.abs(next-stick)),
      tail: Math.max(largest.tail, Math.abs(state.pitch-tail))};
    stick = next;
    tail = state.pitch;
  }
  expect(stick).toBeCloseTo(eagleStickFor(9), 9);
  expect(largest.stick).toBeLessThan(.002);
  expect(largest.tail).toBeLessThan(.002);
});

// T.O. 1F-15C-1 §3.23.2: no limiter. The pilot model pulls to the warning
// limit where the wing can reach it, and to full travel where it cannot.
it("pulls a full game stick to the overload warning limit across the envelope", () => {
  const peaks = new Map<string, number>();
  for (const h of [500,1500,3000,8000]) for (const v of [200,250,290,330,400,450]) {
    if (airData(h,v).qbar > 107_000) continue;
    const {peak, alpha} = pull(v, h);
    expect(alpha, v + "/" + h).toBeLessThan(eagle.aero.alphaDepartureRad);
    peaks.set(v + "/" + h, peak);
  }
  expect(Math.max(...peaks.values())).toBeLessThan(9.6);
  for (const at of ["250/500","250/1500","290/1500","250/3000"]) {
    expect(peaks.get(at), at).toBeGreaterThan(8.5);
  }
  for (const at of ["330/1500","400/3000","450/8000"]) {
    expect(peaks.get(at), at).toBeGreaterThan(7);
    expect(peaks.get(at), at).toBeLessThan(7.33 + .5);
  }
  expect(peaks.get("200/8000")).toBeLessThan(7);
  expect(pilotPitch(1, eagle, pilotInputs(200, 8000))).toBe(1);
});

// US patent 4,302,745, col. 5: full lateral stick lowers the warning limit
// by 20% over 4.12 in of effective travel, 4 in of real travel.
it("holds the rolling limit with full roll and full aft stick", () => {
  const limit = (jet: {massKg: number; mach: number; controls: {roll: number}}) =>
    eagleAllowable(jet.massKg, jet.mach, jet.controls.roll);
  for (const [v,h] of FULL_STICK_POINTS.slice(0,4)) for (const roll of [1,-1]) {
    const {excess, alpha} = fullAftStick("f15c", v, h, 5, 1, roll, limit);
    expect(excess, v + "/" + h + "/" + roll).toBeLessThan(.3);
    expect(excess, v + "/" + h + "/" + roll).toBeGreaterThan(-.3);
    expect(alpha).toBeLessThan(eagle.aero.alphaDepartureRad);
  }
});
