import { Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { createAircraft } from "../src/sim/aircraft";
import { airframe } from "../src/sim/airframes";
import { coefficients, configuredAero } from "../src/sim/aero";
import { calibratedAirspeedFromMach, GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { FLIGHT_DT, FLIGHT_HZ } from "../src/sim/config";
import {
  FLANKER_LE, flankerAlphaLimit, flankerReference, flankerRetracted, flankerSchedule,
} from "../src/sim/flanker";
import { stepAircraft } from "../src/sim/flight-model";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { combatMass } from "../src/sim/performance";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { GEAR_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { startInFlight } from "../src/sim/trim";
import { leadingEdgeIncrement } from "../src/sim/viper";
import { pitchTrim } from "../src/ui/flightInstruments";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { snapshotFromMatch } from "../src/viewer";

const su = airframe("su27s");
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };
const clean = { groundHeightM: 0, weightOnWheels: false, gearFraction: 0, flapCommand: 0 };
const kmh = (altitude: number, speed: number) => {
  const air = airData(altitude, speed);
  return calibratedAirspeedFromMach(air.mach, air.pressurePa) * 3.6;
};

it("schedules the leading edge 0–30° over 1–15° and retracts it at 860 km/h or M 1.05", () => {
  for (const [alpha, flap] of [[-5, 0], [1, 0], [8, 15], [15, 30], [25, 30]] as const) {
    expect(degrees(flankerSchedule(radians(alpha)))).toBeCloseTo(flap, 9);
  }
  expect(degrees(FLANKER_LE.landingRad)).toBe(23);
  expect(flankerRetracted(860, .5, false)).toBe(true);
  expect(flankerRetracted(859, .5, false)).toBe(false);
  expect(flankerRetracted(800, .5, true)).toBe(true);
  expect(flankerRetracted(790, .5, true)).toBe(false);
  expect(flankerRetracted(600, 1.05, false)).toBe(true);
  expect(flankerRetracted(600, 1, true)).toBe(true);
  expect(flankerRetracted(600, .98, true)).toBe(false);
  expect(flankerRetracted(820, .9)).toBe(false);
  // Between the switch points the steady reference blends with speed.
  expect(degrees(flankerReference(radians(15), 825, .5, 0))).toBeCloseTo(15, 9);
  expect(flankerReference(radians(15), 860, .5, 0)).toBe(0);
  expect(degrees(flankerReference(radians(15), 700, .5, 1))).toBeCloseTo(23, 9);
});

it("drives the leading edge at 18°/s and sets 23° with the gear", () => {
  const air = airData(3000, 120);
  const state: WingState = {};
  wingAt(su, air, radians(1), 0, 0, false, state, FLIGHT_DT);
  expect(state.leadingEdgeRad).toBe(0);
  wingAt(su, air, radians(15), 0, 0, false, state, FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBeCloseTo(18 * FLIGHT_DT, 9);
  for (let i = 0; i < 3 / FLIGHT_DT; i++) wingAt(su, air, radians(15), 0, 0, false, state, FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBeCloseTo(30, 6);
  for (let i = 0; i < 3 / FLIGHT_DT; i++) wingAt(su, air, radians(5), .01, 0, false, state, FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBeCloseTo(23, 6);
  const fast: WingState = {};
  const air2 = airData(0, 900 / 3.6);
  for (let i = 0; i < 3 / FLIGHT_DT; i++) wingAt(su, air2, radians(10), 0, 0, false, fast, FLIGHT_DT);
  expect(fast.leadingEdgeRad).toBe(0);
  expect(kmh(0, 900 / 3.6)).toBeGreaterThan(860);
});

it("keeps the fitted polars at their reference settings and moves forces only at the actuator rate", () => {
  for (const [altitude, speed] of [[0, 70], [0, 120], [3000, 200], [9000, 280], [11000, 400]] as const) {
    const air = airData(altitude, speed);
    for (const alpha of [-4, 0, 6, 12, 20, 30]) {
      for (const [gear, flap] of [[0, 0], [1, 1]] as const) {
        const state: WingState = {};
        const wing = wingAt(su, air, radians(alpha), gear, flap, false, state);
        if (state.flapFraction !== flap) continue;
        const plain = configuredAero(su.aero, gear, state.flapFraction);
        expect(wing.cmZero).toBeCloseTo(plain.cmZero, 15);
        expect(coefficients(radians(alpha), 0, air.mach, 1e4, wing))
          .toEqual(coefficients(radians(alpha), 0, air.mach, 1e4, plain));
      }
    }
  }
  const air = airData(3000, 150);
  const state: WingState = {};
  let last = wingAt(su, air, radians(8), 0, 0, false, state, FLIGHT_DT);
  let worst = 0;
  for (let i = 0; i < 6 / FLIGHT_DT; i++) {
    const alpha = radians(8 + 8 * Math.sin(i * FLIGHT_DT * 2));
    const next = wingAt(su, air, alpha, 0, 0, false, state, FLIGHT_DT);
    worst = Math.max(worst, Math.abs(next.cmZero - last.cmZero),
      Math.abs(coefficients(alpha, 0, air.mach, 1e4, next).cl - coefficients(alpha, 0, air.mach, 1e4, last).cl));
    last = next;
  }
  expect(worst).toBeLessThan(.0015);
});

it("matches the manual's effect of a failed leading edge and of the landing setting", () => {
  // РЛЭ book 2, §7: losing the leading edge and flaperons costs up to ΔNy ≈ .5.
  for (const [mach, alpha] of [[.6, 23], [.7, 22]] as const) {
    expect(degrees(flankerAlphaLimit(mach))).toBeCloseTo(alpha, 9);
    const air = airData(3000, mach * 328.58);
    const loss = -leadingEdgeIncrement(radians(alpha), 0, flankerSchedule(radians(alpha))).cl;
    const load = loss * air.qbar * su.geometry.wingAreaM2 / (combatMass(su) * GRAVITY_MPS2);
    expect(load).toBeGreaterThan(.3);
    expect(load).toBeLessThan(.8);
  }
  // РЛЭ book 2, §4: the landing setting gives a nose-down moment.
  for (const alpha of [6, 8, 10]) {
    expect(leadingEdgeIncrement(radians(alpha), FLANKER_LE.landingRad, flankerSchedule(radians(alpha))).cm).toBeLessThan(0);
  }
  for (const [mach, alpha] of [[.4, 24], [.5, 24], [.8, 20], [.95, 18.5], [1, 18], [1.4, 18]] as const) {
    expect(degrees(flankerAlphaLimit(mach))).toBeCloseTo(alpha, 9);
  }
});

it("stops the stick at the permitted incidence and load with 15 kgf in hand", () => {
  for (const [speed, pitch] of [[120, .5], [120, 1], [200, .8], [250, 1]] as const) {
    const jet = createAircraft({ id: "opr", team: "blue", headingDeg: 0, position: new Vector3(0, 3000, 0) }, "su27s");
    startInFlight(jet, speed);
    jet.commandedControls = { ...hands, throttle: 1, pitch };
    let alpha = 0, load = 0, mach = 1, active = false;
    for (let i = 0; i < 4 / FLIGHT_DT; i++) {
      stepAircraft(jet, FLIGHT_DT, clean);
      alpha = Math.max(alpha, degrees(jet.aoaRad));
      load = Math.max(load, jet.loadFactor);
      mach = Math.min(mach, jet.mach);
      active ||= jet.flcs.limiterActive;
    }
    expect(active).toBe(true);
    expect(alpha).toBeLessThan(degrees(flankerAlphaLimit(mach)) + 1);
    expect(load).toBeLessThan(su.flcs.maxLoadFactor + .2);
    expect(Math.max(alpha - degrees(flankerAlphaLimit(mach)), load - su.flcs.maxLoadFactor)).toBeGreaterThan(-1);
  }
});

it("flies stick and pitch rate with the gear down and changes mode without a step in the tail", () => {
  // РЛЭ book 1, §4.2–4.3: gear at 450 km/h, flaperon flaps on their own
  // button. Book 2, §4: the landing leading edge takes about 1 kgf of
  // retrim, which this pilot applies through the stick.
  const jet = createAircraft({ id: "mode", team: "blue", headingDeg: 0, position: new Vector3(0, 1500, 0) }, "su27s");
  startInFlight(jet, 125);
  const throttle = jet.controls.throttle;
  const travel = GEAR_TICKS / SORTIE_HZ;
  const { fullTravelForceKgf } = su.flcs.flanker!.limiter;
  let step = 0, last = jet.flcs.pitch, low = Infinity, high = -Infinity, entered = -1, left = -1, retrim = 0;
  for (let i = 0; i < 30 / FLIGHT_DT; i++) {
    const t = i * FLIGHT_DT;
    const gear = t < 2 ? 0 : t < 2 + travel ? (t - 2) / travel : t < 16 ? 1 : Math.max(0, 1 - (t - 16) / travel);
    const mode = jet.flcs.sduLanding ?? 0;
    const hold = -mode * (jet.flcs.leadingEdgeCm ?? 0) / su.aero.cmPitchCommand / (1 - (jet.flcs.directDatum ?? 0));
    retrim = Math.max(retrim, Math.abs(hold) * fullTravelForceKgf);
    jet.commandedControls = { ...hands, throttle, pitch: hold };
    stepAircraft(jet, FLIGHT_DT, { ...clean, gearFraction: gear });
    step = Math.max(step, Math.abs(jet.flcs.pitch - last));
    last = jet.flcs.pitch;
    if (entered < 0 && (jet.flcs.sduLanding ?? 0) > .5) entered = t;
    if (entered >= 0 && left < 0 && t > 16 && (jet.flcs.sduLanding ?? 0) < .5) left = t;
    if (t > 1) {
      low = Math.min(low, jet.loadFactor);
      high = Math.max(high, jet.loadFactor);
    }
  }
  expect(entered - 2).toBeGreaterThan(.3);
  expect(entered - 2).toBeLessThan(.4);
  expect(left - 16 - travel).toBeGreaterThan(.3);
  expect(left - 16 - travel).toBeLessThan(.4);
  expect(jet.flcs.sduLanding).toBe(0);
  expect(jet.flcs.directDatum).toBeUndefined();
  expect(retrim).toBeGreaterThan(.25);
  expect(retrim).toBeLessThan(2);
  expect(step).toBeLessThan(.002);
  expect(low).toBeGreaterThan(.8);
  expect(high).toBeLessThan(1.2);
});

it("trims the takeoff-landing datum and damps pitch rate in that mode", () => {
  const jet = createAircraft({ id: "tl", team: "blue", headingDeg: 0, position: new Vector3(0, 1500, 0) }, "su27s");
  startInFlight(jet, 90, { gearFraction: 1, flapCommand: 1 });
  expect(jet.flcs.sduLanding).toBe(1);
  expect(degrees(jet.flcs.leadingEdgeRad!)).toBe(23);
  expect(pitchTrim("su27s", jet.flcs)).toBe(true);
  const env = { ...clean, gearFraction: 1, flapCommand: 1 };
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle };
  stepAircraft(jet, FLIGHT_DT, env);
  const datum = jet.flcs.directDatum!;
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle, pitchTrim: 1 };
  for (let i = 0; i < 1 / FLIGHT_DT; i++) stepAircraft(jet, FLIGHT_DT, env);
  expect(jet.flcs.directDatum! - datum).toBeCloseTo(.1 * (1 - FLIGHT_DT) + .01, 9);
  // The tail moves back against pitch rate: stick plus rate, no load loop.
  const { rateGain } = su.flcs.flanker!.takeoffLanding;
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle };
  stepAircraft(jet, FLIGHT_DT, env);
  const q = jet.angularVelocity.y;
  expect(jet.flcs.pitch).toBeCloseTo(jet.flcs.directDatum! - rateGain * q, 2);
  const flight = createAircraft({ id: "up", team: "blue", headingDeg: 0, position: new Vector3(0, 1500, 0) }, "su27s");
  startInFlight(flight, 160);
  expect(pitchTrim("su27s", flight.flcs)).toBe(false);
});

it("passes the leading edge to views and replays through the wing field", () => {
  const f = createFreeFlight("su27s", [], { preset: "clean" }, "airborne");
  const jet = f.aircraft[0]!;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "su27s" } }, {});
  const capture = () => {
    const surfaces = snapshotFromMatch(f).aircraft[0]!.surfaces!;
    expect(surfaces.leadingEdgeRad).toBe(jet.flcs.leadingEdgeRad);
    recorder.captureNow(f);
    return jet.flcs.leadingEdgeRad!;
  };
  const start = capture();
  for (let i = 0; i < 3 * SORTIE_HZ; i++) stepSortie(f, { ...hands, throttle: .3, pitch: .5 }, { gear: false, brake: false });
  const end = capture();
  expect(end - start).toBeGreaterThan(radians(5));
  const replay = parseReplay(recorder.toJSON());
  const at = (t: number) => sampleAt(replay, t)!.aircraft[0]!.surfaces!;
  expect(at(0).leadingEdgeRad).toBeCloseTo(start, 3);
  expect(at(replay.frames.at(-1)!.t).leadingEdgeRad).toBeCloseTo(end, 3);
});

it("stops a full pull at the ОПР load limit across the envelope", () => {
  let worst = 0;
  for (const h of [500,1500,3000,8000]) for (const v of [200,250,290,330,400,450]) {
    if (airData(h,v).qbar > 107_000) continue;
    const jet = createNeutralMerge({...neutralMerge, airframes:{"blue-1":"su27s"}, startSpeedMps:v, startAltitudeM:h})
      .aircraft[0]!;
    jet.commandedControls = { pitch: 1, roll: 0, yaw: 0, throttle: 1, fire: false };
    for (let i = 0; i < 3 * FLIGHT_HZ; i++) {
      stepAircraft(jet, FLIGHT_DT);
      worst = Math.max(worst, jet.loadFactor);
    }
  }
  expect(worst).toBeGreaterThan(8.8);
  expect(worst).toBeLessThan(9.3);
});
