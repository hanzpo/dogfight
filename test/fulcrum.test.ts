import { Vector3 } from "three";
import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { createAircraft } from "../src/sim/aircraft";
import { airframe } from "../src/sim/airframes";
import { coefficients, configuredAero } from "../src/sim/aero";
import { FLIGHT_DT, FLIGHT_HZ } from "../src/sim/config";
import { stickThroughStop } from "../src/sim/flcs";
import { stepAircraft } from "../src/sim/flight-model";
import { aruExtension, aruTravel, FULCRUM_LEF, fulcrumAlphaLimit, fulcrumExtended, fulcrumReference } from "../src/sim/fulcrum";
import { wingAt, type WingState } from "../src/sim/high-lift";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { SORTIE_HZ } from "../src/sim/runway";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { startInFlight, trimFlight } from "../src/sim/trim";
import { pitchTrim } from "../src/ui/flightInstruments";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { snapshotFromMatch } from "../src/viewer";

const mig = airframe("mig29a");
const kt = 1852/3600;
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };
const clean = { groundHeightM: 0, weightOnWheels: false, gearFraction: 0, flapCommand: 0 };

it("extends the LEF at 8.7° below M .8 and retracts them at 7° or M .8, earlier with pitch rate", () => {
  const out = (previous: boolean | undefined, alpha: number, mach = .5, q = 0, forced = false) =>
    fulcrumExtended(previous, radians(alpha), radians(q), mach, forced);
  expect(out(false, 8.69)).toBe(false);
  expect(out(false, 8.7)).toBe(true);
  expect(out(true, 7.01)).toBe(true);
  expect(out(true, 7)).toBe(false);
  expect(out(undefined, 8)).toBe(false);
  expect(out(true, 12, .8)).toBe(false);
  expect(out(false, 12, .79)).toBe(true);
  expect(out(false, 8, .5, 7)).toBe(true);
  expect(out(false, 8, .5, -20)).toBe(false);
  expect(out(false, 0, .9, 0, true)).toBe(true);
  expect(degrees(fulcrumAlphaLimit(0))).toBeCloseTo(15, 12);
  expect(degrees(fulcrumAlphaLimit(radians(19.9)))).toBeCloseTo(15, 12);
  expect(degrees(fulcrumAlphaLimit(FULCRUM_LEF.downRad))).toBeCloseTo(26, 12);
});

it("strokes the LEF in one second from the moment the switch point is crossed", () => {
  const air = airData(3000, 150);
  const state: WingState = {};
  wingAt(mig, air, radians(5), 0, 0, false, state, FLIGHT_DT);
  expect(state.leadingEdgeRad).toBe(0);
  wingAt(mig, air, radians(8.6), 0, 0, false, state, FLIGHT_DT);
  expect(state.leadingEdgeRad).toBe(0);
  // Halfway through the step from 8.6° to 8.8° the device starts moving.
  wingAt(mig, air, radians(8.8), 0, 0, false, state, FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBeCloseTo(20 * FLIGHT_DT, 4);
  for (let i = 0; i < 1 / FLIGHT_DT; i++) wingAt(mig, air, radians(8.8), 0, 0, false, state, FLIGHT_DT);
  expect(degrees(state.leadingEdgeRad!)).toBe(20);
  let ticks = 0;
  while (state.leadingEdgeRad! > 0) {
    wingAt(mig, air, radians(6.9), 0, 0, false, state, FLIGHT_DT);
    ticks++;
  }
  expect(ticks * FLIGHT_DT).toBeCloseTo(1, 1);
  const gear: WingState = {};
  for (let i = 0; i < SORTIE_HZ; i++) wingAt(mig, air, radians(2), .01, 0, false, gear, 1 / SORTIE_HZ);
  expect(degrees(gear.leadingEdgeRad!)).toBe(20);
});

it("keeps the fitted polar in steady flight and changes forces only at the actuator rate", () => {
  for (const [altitude, speed] of [[0, 70], [0, 120], [3000, 200], [9000, 280], [11000, 400]] as const) {
    const air = airData(altitude, speed);
    for (const alpha of [-4, 0, 6, 7.5, 8, 12, 20, 30]) {
      for (const [gear, flap] of [[0, 0], [1, 1]] as const) {
        const state: WingState = {};
        const wing = wingAt(mig, air, radians(alpha), gear, flap, false, state);
        // Between the fitted clean and landing polars the LEF are out
        // whatever the flap, so the blend is corrected there.
        if (state.flapFraction !== flap) continue;
        const plain = configuredAero(mig.aero, gear, state.flapFraction);
        expect(wing.cmZero).toBeCloseTo(plain.cmZero, 15);
        expect(coefficients(radians(alpha), 0, air.mach, 1e4, wing).cl)
          .toBeCloseTo(coefficients(radians(alpha), 0, air.mach, 1e4, plain).cl, 15);
      }
    }
  }
  expect(degrees(fulcrumReference(radians(7.85), .5, 0))).toBeCloseTo(10, 9);
  expect(degrees(fulcrumReference(radians(12), .79, 0))).toBeCloseTo(10, 9);
  expect(fulcrumReference(radians(12), .8, 0)).toBe(0);
  // Sweep incidence up and down through both switch points at a pitch rate.
  const air = airData(3000, 150);
  const state: WingState = {};
  let last = wingAt(mig, air, radians(8), 0, 0, false, state, FLIGHT_DT);
  let worst = { cl: 0, cm: 0 };
  for (let i = 0; i < 6 / FLIGHT_DT; i++) {
    const alpha = radians(8 + 4 * Math.sin(i * FLIGHT_DT * 2));
    const next = wingAt(mig, air, alpha, 0, 0, false, state, FLIGHT_DT, undefined, radians(8) * Math.cos(i * FLIGHT_DT * 2));
    const before = coefficients(alpha, 0, air.mach, 1e4, last).cl;
    worst = {
      cl: Math.max(worst.cl, Math.abs(coefficients(alpha, 0, air.mach, 1e4, next).cl - before)),
      cm: Math.max(worst.cm, Math.abs(next.cmZero - last.cmZero)),
    };
    last = next;
  }
  // A tick moves the LEF or the blended reference by under 1°, worth
  // about .002 in lift and moment.
  expect(worst.cl).toBeLessThan(.0025);
  expect(worst.cm).toBeLessThan(.0025);
});

it("sets the ARU gearing from fig. 1-28 and the taileron travel between the published stops", () => {
  const sea = 340.294;
  const ext = (knots: number, feet = 0, sound = sea) => aruExtension(knots * kt, feet * .3048, sound);
  expect(ext(200)).toBe(1);
  expect(ext(215)).toBe(1);
  expect(ext(342.5)).toBeCloseTo(.5, 9);
  expect(ext(470)).toBe(0);
  expect(ext(650)).toBe(0);
  expect(ext(730)).toBeCloseTo(.5, 9);
  expect(ext(810)).toBe(1);
  expect(ext(600, 30_000, 300)).toBe(1);
  expect(ext(470, 9_000 * 3.28084 / 1.0001)).toBeCloseTo(1, 3);
  expect(ext(470, 5_500 / .3048)).toBeCloseTo(.5, 9);
  const stop = aruTravel(0);
  expect(degrees(stop.up * mig.surfaces.elevatorMaxRad)).toBeCloseTo(17.75, 9);
  expect(degrees(stop.down * mig.surfaces.elevatorDownRad!)).toBeCloseTo(5.75, 9);
  expect(aruTravel(1)).toEqual({ up: 1, down: 1 });
  // With the fitted feel gearing the stops bind once the pilot has
  // trimmed well aft. At 470 knots near the ground they hold 17°45′.
  const jet = createAircraft({ id: "aru", team: "blue", headingDeg: 0, position: new Vector3(0, 300, 0) }, "mig29a");
  startInFlight(jet, 470 * kt);
  jet.flcs.pitchDatum = .7;
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle, pitch: 1 };
  let bound = 0, closest = 1;
  for (let i = 0; i < 1 / FLIGHT_DT; i++) {
    const up = aruTravel(aruExtension(jet.velocity.length(), jet.position.y, jet.velocity.length() / jet.mach)).up;
    stepAircraft(jet, FLIGHT_DT, clean);
    bound = Math.max(bound, jet.flcs.pitch - up);
    closest = Math.min(closest, up - jet.flcs.pitch);
  }
  expect(bound).toBeLessThan(.005);
  expect(closest).toBeLessThan(.005);
});

it("trims the stick datum over 80% of the taileron and only with the trim switch", () => {
  const jet = createAircraft({ id: "trim", team: "blue", headingDeg: 0, position: new Vector3(0, 3000, 0) }, "mig29a");
  startInFlight(jet, 160);
  expect(pitchTrim("mig29a", jet.flcs)).toBe(true);
  const start = jet.flcs.pitchDatum;
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle, pitchTrim: 1 };
  for (let i = 0; i < 2 / FLIGHT_DT; i++) stepAircraft(jet, FLIGHT_DT, clean);
  // A tap moves the trim .1 s worth; holding runs it at .1 of travel a second.
  expect(jet.flcs.pitchDatum - start).toBeCloseTo(.1 * (2 - FLIGHT_DT) + .01, 9);
  for (let i = 0; i < 20 / FLIGHT_DT; i++) stepAircraft(jet, FLIGHT_DT, clean);
  expect(jet.flcs.pitchDatum).toBeCloseTo(.8, 9);
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle };
  for (let i = 0; i < 1 / FLIGHT_DT; i++) stepAircraft(jet, FLIGHT_DT, clean);
  expect(jet.flcs.pitchDatum).toBeCloseTo(.8, 9);
});

it("cancels the LEF pitching moment with the damper servo while the flaps are up", () => {
  const air = airData(3000, 140);
  const trim = trimFlight(3000, 140, 13_000, mig, { gearFraction: 1 });
  expect(trim.feasible).toBe(true);
  const jet = createAircraft({ id: "sau", team: "blue", headingDeg: 0, position: new Vector3(0, 3000, 0) }, "mig29a");
  startInFlight(jet, 140);
  expect(jet.flcs.leadingEdgeRad).toBe(0);
  const env = { ...clean, gearFraction: 1 };
  jet.commandedControls = { ...hands, throttle: jet.controls.throttle };
  let step = 0, last = jet.flcs.pitch, low = Infinity, high = -Infinity, worst = 0;
  for (let i = 0; i < 3 / FLIGHT_DT; i++) {
    stepAircraft(jet, FLIGHT_DT, env);
    step = Math.max(step, Math.abs(jet.flcs.pitch - last));
    last = jet.flcs.pitch;
    low = Math.min(low, jet.loadFactor);
    high = Math.max(high, jet.loadFactor);
    const moving = jet.flcs.leadingEdgeRad! > 0 && jet.flcs.leadingEdgeRad! < FULCRUM_LEF.downRad;
    if (moving) worst = Math.max(worst, Math.abs(jet.flcs.leadingEdgeCm!));
  }
  expect(degrees(jet.flcs.leadingEdgeRad!)).toBe(20);
  expect(worst).toBeGreaterThan(.01);
  // Cancelling .01 of moment takes .01 of tail travel, spread over the stroke.
  expect(step).toBeLessThan(.002);
  expect(low).toBeGreaterThan(.8);
  expect(high).toBeLessThan(1.2);
  expect(air.mach).toBeLessThan(.8);
});

it("kicks the stick forward at the incidence limit, unless the pilot pulls 17 kp more", () => {
  const { limiter } = mig.flcs.fulcrum!;
  const band = limiter.forceKgf / limiter.fullTravelForceKgf;
  expect(stickThroughStop(.5, .2, band)).toBe(.2);
  expect(stickThroughStop(1, -.1, band)).toBeCloseTo(1 - 17 / 25, 12);
  expect(stickThroughStop(.1, .2, band)).toBe(.1);
  const pull = (gear: number) => {
    const jet = createAircraft({ id: "kick", team: "blue", headingDeg: 0, position: new Vector3(0, 3000, 0) }, "mig29a");
    startInFlight(jet, 120, { gearFraction: gear });
    jet.commandedControls = { ...hands, throttle: 1, pitch: .6 };
    let peak = 0, kicked = false;
    for (let i = 0; i < 4 / FLIGHT_DT; i++) {
      stepAircraft(jet, FLIGHT_DT, { ...clean, gearFraction: gear });
      peak = Math.max(peak, degrees(jet.aoaRad));
      kicked ||= !!jet.flcs.kickerEngaged;
    }
    return { peak, kicked };
  };
  const clean0 = pull(0);
  expect(clean0.kicked).toBe(true);
  expect(clean0.peak).toBeGreaterThan(20);
  expect(clean0.peak).toBeLessThan(27);
  // The nose gear is not up and locked, so the kicker is off.
  const gearDown = pull(1);
  expect(gearDown.kicked).toBe(false);
  expect(gearDown.peak).toBeGreaterThan(clean0.peak);
});

it("passes the LEF to views and replays through the wing field", () => {
  const f = createFreeFlight("mig29a", [], { preset: "clean" }, "airborne");
  const jet = f.aircraft[0]!;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "mig29a" } }, {});
  const capture = () => {
    const surfaces = snapshotFromMatch(f).aircraft[0]!.surfaces!;
    expect(surfaces.leadingEdgeRad).toBe(jet.flcs.leadingEdgeRad);
    recorder.captureNow(f);
    return jet.flcs.leadingEdgeRad!;
  };
  const start = capture();
  for (let i = 0; i < 3 * SORTIE_HZ; i++) stepSortie(f, { ...hands, throttle: .3, pitch: .4 }, { gear: false, brake: false });
  const end = capture();
  expect(start).toBe(0);
  expect(degrees(end)).toBe(20);
  const replay = parseReplay(recorder.toJSON());
  const at = (t: number) => sampleAt(replay, t)!.aircraft[0]!.surfaces!;
  expect(at(0).leadingEdgeRad).toBeCloseTo(start, 3);
  expect(at(replay.frames.at(-1)!.t).leadingEdgeRad).toBeCloseTo(end, 3);
});

// Practical Aerodynamics §6.2: 9 g below M .85 and 7 g above. A full pull
// may pass the limit near the ground at high subsonic and above M 1.1, but
// the ARU and the transonic loss of taileron effect keep it near.
it("keeps a full pull near the operating load limit across the envelope", () => {
  const peaks = new Map<string, number>();
  for (const h of [500,1500,3000,8000]) for (const v of [200,250,290,330,400,450]) {
    if (airData(h,v).qbar > 107_000) continue;
    const jet = createNeutralMerge({...neutralMerge, airframes:{"blue-1":"mig29a"}, startSpeedMps:v, startAltitudeM:h})
      .aircraft[0]!;
    jet.commandedControls = { ...hands, throttle: 1, pitch: 1 };
    let peak = 0;
    for (let i = 0; i < 3 * FLIGHT_HZ; i++) {
      stepAircraft(jet, FLIGHT_DT);
      peak = Math.max(peak, jet.loadFactor);
    }
    peaks.set(v + "/" + h, peak);
  }
  expect(Math.max(...peaks.values())).toBeLessThan(9.5);
  expect(peaks.get("250/1500")).toBeGreaterThan(8);
  expect(peaks.get("330/1500")).toBeLessThan(7);
  expect(peaks.get("400/3000")).toBeGreaterThan(7);
  expect(peaks.get("450/8000")).toBeGreaterThan(6.5);
});
