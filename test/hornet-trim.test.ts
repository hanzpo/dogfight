import { expect, it, vi } from "vitest";
import { degrees, radians } from "../src/math";
import { airData } from "../src/sim/air-data";
import { calibratedAirspeedFromMach } from "../src/sim/atmosphere";
import { createFlcsState } from "../src/sim/flcs";
import { approachIncidence, trimApproach } from "../src/sim/hornet";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { trimLabel } from "../src/ui/flightInstruments";

const hands = { pitch: 0, roll: 0, yaw: 0, fire: false };
const switches = { gear: false, brake: false };
const knots = (state: SortieState) => {
  const jet = state.aircraft[0]!;
  const air = airData(jet.position.y, jet.velocity.length());
  return calibratedAirspeedFromMach(air.mach, air.pressurePa) * 3600 / 1852;
};

it("moves the reference a tenth of a degree per tap, slews when held and stays inside 4 to 12 degrees", () => {
  const state = { ...createFlcsState(), flapMode: "HALF" as const, approachTrimRad: radians(8) };
  trimApproach(state, 1, 1 / 120);
  expect(degrees(state.approachTrimRad)).toBeCloseTo(8.1, 6);
  trimApproach(state, 0, 1 / 120);
  trimApproach(state, -1, 1 / 120);
  expect(degrees(state.approachTrimRad)).toBeCloseTo(8, 6);
  trimApproach(state, 0, 1 / 120);
  for (let i = 0; i < 120; i++) trimApproach(state, 1, 1 / 120);
  expect(degrees(state.approachTrimRad)).toBeCloseTo(8 + .1 + 1.6 * (1 - .22), 2);
  for (let i = 0; i < 1200; i++) trimApproach(state, 1, 1 / 120);
  expect(degrees(state.approachTrimRad)).toBeCloseTo(12, 6);
  for (let i = 0; i < 1200; i++) trimApproach(state, -1, 1 / 120);
  expect(degrees(state.approachTrimRad)).toBeCloseTo(4, 6);
  const auto = { ...createFlcsState(), flapMode: "AUTO" as const, approachTrimRad: radians(8) };
  trimApproach(auto, 1, 1);
  expect(degrees(auto.approachTrimRad)).toBeCloseTo(8, 9);
});

it("maps the stick monotonically from the push limit through the reference to 25 degrees", () => {
  for (const trim of [4, 8.1, 12]) {
    expect(degrees(approachIncidence(0, radians(trim)))).toBeCloseTo(trim, 9);
    expect(degrees(approachIncidence(1, radians(trim)))).toBeCloseTo(25, 9);
    expect(degrees(approachIncidence(-1, radians(trim)))).toBeCloseTo(-12, 9);
    let last = -Infinity;
    for (let stick = -1; stick <= 1.0001; stick += .01) {
      const alpha = approachIncidence(stick, radians(trim));
      expect(alpha).toBeGreaterThan(last);
      last = alpha;
    }
  }
});

it("reads trim from the keys and the touch buttons as a momentary switch", () => {
  const input = new PilotInput(DEFAULT_SETTINGS);
  const read = () => input.sample(1 / 60).pitchTrim;
  expect(read()).toBeUndefined();
  input.setKey("KeyE", true);
  expect(read()).toBe(1);
  expect(read()).toBe(1);
  input.setKey("KeyE", false);
  expect(read()).toBeUndefined();
  input.setKey("KeyQ", true);
  input.setKey("KeyQ", false);
  expect(read()).toBe(-1);
  expect(read()).toBeUndefined();
  input.scheme = "touch";
  input.setTouchAction("trimUp", true);
  expect(read()).toBe(1);
  input.setTouchAction("trimUp", false);
  expect(read()).toBeUndefined();
});

it("reads trim from LB and the D-pad as a trim hat and keeps the D-pad and LB functions apart", () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const press = (index: number, pressed: boolean) => { buttons[index] = { pressed, value: Number(pressed) }; };
  vi.stubGlobal("navigator", { getGamepads: () => [{ connected: true, index: 0, id: "pad", axes: [0, 0, 0, 0], buttons }] });
  try {
    const input = new PilotInput(DEFAULT_SETTINGS);
    input.scheme = "gamepad";
    const frame = () => ({ ...input.sample(1 / 60), camera: input.cameraButton() });
    press(4, true);
    press(12, true);
    expect(frame()).toMatchObject({ pitchTrim: -1, chaff: false, camera: false });
    expect(frame()).toMatchObject({ pitchTrim: -1, camera: false });
    press(12, false);
    press(13, true);
    expect(frame()).toMatchObject({ pitchTrim: 1, chaff: false });
    expect(frame().jettison).toBeUndefined();
    press(4, false);
    const released = frame();
    expect(released.chaff).toBe(false);
    expect(released.pitchTrim).toBeUndefined();
    expect(released.jettison).toBeUndefined();
    press(13, false);
    frame();
    press(12, true);
    const camera = frame();
    expect(camera.camera).toBe(true);
    expect(camera.pitchTrim).toBeUndefined();
    expect(frame().camera).toBe(false);
    press(12, false);
    press(4, true);
    expect(frame().chaff).toBe(false);
    press(4, false);
    expect(frame().chaff).toBe(true);
    expect(frame().chaff).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("holds the trimmed incidence on final and follows a trim change without a step in the tail", () => {
  const state = createFreeFlight("fa18c", [], { preset: "clean" }, "final");
  const jet = state.aircraft[0]!;
  const throttle = jet.controls.throttle;
  expect(trimLabel(jet.flcs)).toBe("TRIM 8.1");
  let step = 0, last = jet.flcs.pitch;
  for (let i = 0; i < 14 * SORTIE_HZ; i++) {
    const t = i / SORTIE_HZ;
    stepSortie(state, { ...hands, throttle, ...(t >= 3 && t < 4 ? { pitchTrim: 1 as const } : {}) }, switches);
    step = Math.max(step, Math.abs(jet.flcs.pitch - last));
    last = jet.flcs.pitch;
    if (t < 3) expect(degrees(jet.aoaRad)).toBeCloseTo(8.1, 0);
  }
  const reference = degrees(jet.flcs.approachTrimRad!);
  expect(reference).toBeCloseTo(8.1 + .1 + 1.6 * .78, 1);
  expect(Math.abs(degrees(jet.aoaRad) - reference)).toBeLessThan(.15);
  expect(step).toBeLessThan(.004);
  expect(state.finished).toBe(false);
});

it("fades into the landing law below 250 KCAS and back out above it with no jump in the tail", () => {
  const state = createFreeFlight("fa18c", [], { preset: "clean" }, "airborne");
  const jet = state.aircraft[0]!;
  let step = 0, last = jet.flcs.pitch, entered = -1, left = -1, low = Infinity, high = -Infinity;
  for (let i = 0; i < 90 * SORTIE_HZ && !state.finished; i++) {
    const t = i / SORTIE_HZ;
    const slowing = t < 60;
    stepSortie(state, {
      ...hands, throttle: slowing ? 0 : .75, airbrake: slowing, ...(i === 5 * SORTIE_HZ ? { flapStep: 1 as const } : {}),
    }, switches);
    step = Math.max(step, Math.abs(jet.flcs.pitch - last));
    last = jet.flcs.pitch;
    const blend = jet.flcs.approachBlend ?? 0;
    if (entered < 0 && blend > .5) entered = knots(state);
    if (entered >= 0 && left < 0 && !slowing && blend < .5) left = knots(state);
    if (t < 20) expect(blend, "above 250 KCAS the switch alone changes nothing").toBeLessThan(.02);
    if (t > 1) {
      low = Math.min(low, jet.loadFactor);
      high = Math.max(high, jet.loadFactor);
    }
    expect(degrees(jet.aoaRad)).toBeLessThan(6);
  }
  expect(state.finished).toBe(false);
  expect(entered).toBeGreaterThan(236);
  expect(entered).toBeLessThan(252);
  expect(left).toBeGreaterThan(244);
  expect(left).toBeLessThan(262);
  expect(jet.flcs.flapMode).toBe("AUTO");
  expect(jet.flcs.approachBlend ?? 0).toBeLessThan(.01);
  expect(step).toBeLessThan(.002);
  expect(low).toBeGreaterThan(.4);
  expect(high).toBeLessThan(1.7);
});
