import { expect, it } from "vitest";
import { degrees, radians } from "../src/math";
import { configuredAero, liftCoefficient, pitchAtFlow } from "../src/sim/aero";
import { airData } from "../src/sim/air-data";
import { airframe } from "../src/sim/airframes";
import { atmosphere } from "../src/sim/atmosphere";
import { FLIGHT_DT, FLIGHT_HZ } from "../src/sim/config";
import { stepAircraft } from "../src/sim/flight-model";
import { ReplayRecorder, parseReplay } from "../src/sim/replay";
import { SORTIE_HZ } from "../src/sim/runway";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { TIGER_SWITCH, tigerFlaps } from "../src/sim/tiger";
import { flapLabel } from "../src/ui/flightInstruments";
import { PilotInput } from "../src/ui/input/pilot-input";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { snapshotFromMatch } from "../src/viewer";

const tiger = airframe("f5e");
const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };
const sea = atmosphere(0).pressurePa;

// DCS F-5E-3 manual §6.11, figs. 6.5 and 6.6.
it("follows the AUTO schedule with AOA and speed hysteresis", () => {
  const auto = (units: number[], knots: number) => {
    let stage: number | undefined;
    return units.map(u => {
      const flaps = tigerFlaps(TIGER_SWITCH.auto, 0, u, knots, .4, sea, stage);
      stage = flaps.stage;
      return flaps.leadingDeg + "/" + flaps.trailingDeg;
    });
  };
  expect(auto([5,9,10.2,13,13.7,12.5,11,9,7.6,7.4], 250))
    .toEqual(["0/0","0/0","18/16","18/16","24/20","24/20","18/16","12/8","12/8","0/0"]);
  expect(auto([5,10.2,14,8,7.4], 400)).toEqual(["0/0","12/8","12/8","12/8","0/0"]);
  expect(tigerFlaps(TIGER_SWITCH.auto, 0, 15, 560, .8, sea, 3).trailingDeg).toBe(0);
  expect(tigerFlaps(TIGER_SWITCH.auto, 0, 15, 300, .96, sea, 3).trailingDeg).toBe(0);
  expect(tigerFlaps(TIGER_SWITCH.auto, 1, 0, 300, .5, sea).leadingDeg).toBe(24);
  expect(tigerFlaps(TIGER_SWITCH.up, 1, 20, 150, .3, sea).trailingDeg).toBe(0);
  expect(tigerFlaps(TIGER_SWITCH.full, 0, 0, 500, .9, sea).trailingDeg).toBe(20);
});

it("holds 12/8 in FXD and takes the leading edge up above 32,000 ft", () => {
  const at = (feet: number, high?: boolean) =>
    tigerFlaps(TIGER_SWITCH.fixed, 0, 5, 300, .8, atmosphere(feet*.3048).pressurePa, undefined, high);
  expect(at(10_000)).toMatchObject({leadingDeg:12, trailingDeg:8});
  expect(at(33_000)).toMatchObject({leadingDeg:0, trailingDeg:8, high:true});
  expect(at(30_000, true)).toMatchObject({leadingDeg:0, trailingDeg:8});
  expect(at(30_000, false)).toMatchObject({leadingDeg:12, trailingDeg:8});
  expect(at(27_000, true)).toMatchObject({leadingDeg:12, trailingDeg:8});
  expect(tigerFlaps(TIGER_SWITCH.fixed, 0, 5, 560, .8, sea).trailingDeg).toBe(0);
});

// T.O. 1F-5E-1 fig. 6-1: the 24/20 stall is about 7 knots slower.
it("raises peak lift with the flaps and keeps the clean polar", () => {
  expect(configuredAero(tiger.aero, 0, 0)).toBe(tiger.aero);
  const full = configuredAero(tiger.aero, 0, 1);
  const ratio = full.clMax / tiger.aero.clMax;
  expect(Math.sqrt(ratio)).toBeCloseTo(1.054, 2);
  expect(liftCoefficient(radians(10), full)).toBeGreaterThan(liftCoefficient(radians(10), tiger.aero));
});

it("steps the thumb switch and the FULL lever with the flap keys", () => {
  const f = createFreeFlight("f5e", [], { preset: "clean" }, "airborne");
  const jet = f.aircraft[0]!;
  const input = new PilotInput();
  input.reset(.6);
  const press = (code: string) => {
    input.setKey(code, true);
    input.setKey(code, false);
    const command = input.sample(FLIGHT_DT);
    for (let i = 0; i < 5; i++) stepSortie(f, command, { gear: false, brake: false });
    stepSortie(f, input.sample(FLIGHT_DT), { gear: false, brake: false });
    return jet.flcs.flapSetting;
  };
  expect(jet.flcs.flapSetting).toBeUndefined();
  expect(press("KeyR")).toBe(TIGER_SWITCH.fixed);
  expect(press("KeyR")).toBe(TIGER_SWITCH.up);
  expect(press("KeyR")).toBe(TIGER_SWITCH.up);
  expect(flapLabel(jet.flcs, tiger.aero.highLift!.travelRad)).toBe("FLP UP");
  expect(press("KeyF")).toBe(TIGER_SWITCH.fixed);
  expect(press("KeyF")).toBe(TIGER_SWITCH.auto);
  expect(press("KeyF")).toBe(TIGER_SWITCH.full);
  for (let i = 0; i < 4 * SORTIE_HZ; i++) stepSortie(f, { ...hands, throttle: .6 }, { gear: false, brake: false });
  expect(degrees(jet.flcs.leadingEdgeRad!)).toBeCloseTo(24, 9);
  expect(jet.flcs.flapFraction).toBeCloseTo(1, 9);
  expect(flapLabel(jet.flcs, tiger.aero.highLift!.travelRad)).toBe("FLP FULL 24/20");
});

it("moves both flap sets at the stroke rate and passes them to views and replays", () => {
  const f = createFreeFlight("f5e", [], { preset: "clean" }, "airborne");
  const jet = f.aircraft[0]!;
  const recorder = new ReplayRecorder({ ...neutralMerge, airframes: { "blue-1": "f5e" } }, {});
  const capture = () => {
    const surfaces = snapshotFromMatch(f).aircraft[0]!.surfaces!;
    expect(surfaces.leadingEdgeRad).toBe(jet.flcs.leadingEdgeRad);
    expect(surfaces.flapFraction).toBe(jet.flcs.flapFraction);
    recorder.captureNow(f);
    return jet.flcs.leadingEdgeRad!;
  };
  const start = capture();
  jet.flcs.flapSetting = TIGER_SWITCH.full;
  let peakRate = 0;
  for (let i = 0; i < 4 * SORTIE_HZ; i++) {
    const before = jet.flcs.leadingEdgeRad ?? 0;
    stepSortie(f, { ...hands, throttle: .6 }, { gear: false, brake: false });
    peakRate = Math.max(peakRate, Math.abs((jet.flcs.leadingEdgeRad ?? 0) - before) * SORTIE_HZ);
  }
  const end = capture();
  expect(start).toBe(0);
  expect(degrees(end)).toBeCloseTo(24, 9);
  expect(peakRate).toBeLessThanOrEqual(radians(24)/3 + 1e-9);
  const replay = parseReplay(recorder.toJSON());
  const at = (t: number) => sampleAt(replay, t)!.aircraft[0]!.surfaces!;
  expect(at(0).leadingEdgeRad).toBeCloseTo(start, 3);
  expect(at(replay.frames.at(-1)!.t).leadingEdgeRad).toBeCloseTo(end, 3);
});

// NASA CR-96008 table VI-B: pitch power over stability falls to about a
// fifth supersonic.
it("loses pitch power supersonic", () => {
  expect(pitchAtFlow(tiger.aero, .9, sea)).toBe(tiger.aero);
  expect(pitchAtFlow(tiger.aero, 1.25, sea).cmPitchCommand / tiger.aero.cmPitchCommand).toBeCloseTo(.21, 9);
  expect(pitchAtFlow(tiger.aero, 1.6, sea).cmPitchCommand / tiger.aero.cmPitchCommand).toBeCloseTo(.174, 9);
});

// T.O. 1F-5E-1 §6: the F-5E reaches its 7.33 g limit above 360 KIAS and is
// lift limited below. There is no limiter. Supersonic the tail loses power.
it("bounds a full pull by lift subsonic and by tail power supersonic", () => {
  const peaks = new Map<string, number>();
  for (const h of [500,1500,3000,8000]) for (const v of [200,250,290,330,400,450]) {
    if (airData(h,v).qbar > 0.5 * 1.225 * (710*1852/3600)**2) continue;
    const jet = createNeutralMerge({...neutralMerge, airframes:{"blue-1":"f5e"}, startSpeedMps:v, startAltitudeM:h})
      .aircraft[0]!;
    jet.commandedControls = { ...hands, throttle: 1, pitch: 1 };
    let peak = 0;
    for (let i = 0; i < 3 * FLIGHT_HZ; i++) {
      stepAircraft(jet, FLIGHT_DT);
      peak = Math.max(peak, jet.loadFactor);
    }
    peaks.set(v + "/" + h, peak);
  }
  expect(Math.max(...peaks.values())).toBeLessThan(9);
  expect(peaks.get("250/1500")).toBeGreaterThan(7.33);
  expect(peaks.get("330/1500")).toBeGreaterThan(7.33);
  expect(peaks.get("400/3000")).toBeLessThan(5);
  expect(peaks.get("450/8000")).toBeLessThan(4);
  expect(peaks.get("200/8000")).toBeLessThan(5);
});
