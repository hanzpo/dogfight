import { strict as assert } from "node:assert";
import { Euler } from "three";
import { compareCleanFlight } from "./helpers/clean-flight";
import { bodyAxes } from "../src/sim/flight-model";
import { approachSpeed, trimFlight } from "../src/sim/trim";
import { copySortie } from "../src/sim/flight-log";
import { expect, it } from "vitest";
import { AIRBRAKE_TICKS } from "../src/sim/config";
import { AIRBRAKES } from "../src/sim/airbrake";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { createSortie, stepSortie } from "../src/sim/sortie";
import { totalFuelKg } from "../src/sim/external-stores";
import { GEAR_LAYOUT } from "../src/sim/gear-geometry";
import { BASE } from "../src/sim/airfield";
import { GEAR_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { DEFAULT_KEYS } from "../src/ui/input/bindings";
import { PilotInput } from "../src/ui/input/pilot-input";
import { readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";

const dt = 1/SORTIE_HZ;
const neutral = {pitch:0, roll:0, yaw:0, throttle:0, fire:false};
const released = {brake:false, gear:false};

it("keeps solo mode out of ordinary training and ranked flights", () => {
  const setup = readSetup({mode:"sortie", jet:"su27s", weapons:"fox2", controls:"touch"});
  expect(toMatchSetup(setupFromSearch(setupToSearch(setup)))).toMatchObject({
    aircraft:"su27s", sortie:true, weapons:"guns", scheme:"touch",
  });
  expect(toMatchSetup(setupFromSearch("")).sortie).toBe(false);
});

it("consumes gear once and releases brakes without changing throttle", () => {
  const input = new PilotInput();
  input.touchThrottle = .6;
  input.queueGear();
  input.setTouchAction("brake",true);
  expect(input.groundControls()).toEqual({gear:true, brake:true});
  expect(input.groundControls().gear).toBe(false);
  input.releaseControls();
  expect(input.groundControls().brake).toBe(false);
  expect(input.touchThrottle).toBe(.6);
});

it.each(AIRFRAME_IDS)("%s uses the exact duel dynamics in clean flight, including rolls through inverted", id => {
  compareCleanFlight(id);
});

it.each(AIRFRAME_IDS)("%s lifts off through wheel unloading and aerodynamics", id => {
  const state = createSortie(id);
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const fuel = totalFuelKg(state, jet);
  // Fixed test inputs, outside the simulation. Compare the same initial
  // trajectory with a neutral stick and with increasing back pressure.
  for (let i = 0; i < 5 * SORTIE_HZ; i++) stepSortie(state, neutral, { gear:true, brake:false });
  expect(jet.velocity.length()).toBeLessThan(.01);
  expect(s.gearTicks).toBe(GEAR_TICKS);
  const power = {...neutral, throttle:1};
  const rotation = airframe(id).aero.highLift?.intermediate ? 78 : 100;
  while (jet.velocity.length() < rotation && state.time < 35 && !state.finished) stepSortie(state, power, released);
  const unrotated = copySortie(state);
  const origin = jet.position.y;
  let noseUp = false;
  let airborne = false;
  for (let i=0; i < 3 * SORTIE_HZ; i++) {
    if (!airborne) {
      stepSortie(unrotated, power, released);
      // A cambered wing can eventually fly off at zero pitch. Require the
      // neutral twin to stay on its wheels through the actual liftoff.
      expect(unrotated.sortie.phase).toBe("departure");
    }
    stepSortie(state, {...power, pitch: airborne ? 0 : .4}, {...released, gear: airborne && s.gearDown});
    if (s.compression[1] === 0 && s.compression[0]! > 0) noseUp = true;
    if (s.phase === "flight") {
      assert(noseUp);
      assert(s.compression.every(x => x === 0));
      airborne = true;
    }
  }
  expect(unrotated.aircraft[0]!.velocity.length()).toBeGreaterThan(rotation);
  expect(state.finished).toBe(false);
  expect(airborne).toBe(true);
  expect(s.gearTicks).toBe(0);
  expect(jet.position.y).toBeGreaterThan(origin + 5);
  expect(jet.velocity.y).toBeGreaterThan(0);
  expect(totalFuelKg(state, jet)).toBeLessThan(fuel);
});

function descending(id: typeof AIRFRAME_IDS[number], sink: number, direction = 1) {
  const state = createSortie(id);
  const jet = state.aircraft[0]!;
  const frame = airframe(id);
  const config = {gearFraction:1,flapCommand:1,heightAboveGroundM:4};
  state.sortie.flapCommand = undefined;
  const speed = frame.approachAlphaRad
    ? approachSpeed(BASE.height+4,jet.massKg,frame,frame.approachAlphaRad,config) : 98;
  const trim = trimFlight(BASE.height+4, speed, jet.massKg, frame, config);
  jet.flcs = trim.surfaces;
  jet.position.set(BASE.x + 5, BASE.height+4, BASE.z - direction*1200);
  jet.velocity.set(0, -sink, direction*speed);
  jet.orientation.setFromEuler(new Euler(Math.atan2(sink, speed) - trim.alphaRad, direction === 1 ? 0 : Math.PI, 0, "YXZ"));
  Object.assign(state.sortie, {phase:"flight", focus:-1, weightOnWheels:false});
  for (const v of state.sortie.vehicles) v.cleared = 0;
  return state;
}

it.each(AIRFRAME_IDS)("%s lands in either direction with no steering or attitude reset", id => {
  for (const direction of [-1, 1]) {
    const state = descending(id, 2, direction);
    const jet = state.aircraft[0]!;
    let contact = 0;
    for (let tick = 0; tick < 45 * SORTIE_HZ && !state.finished; tick++) {
      const before = jet.orientation.clone();
      stepSortie(state, neutral, {gear:false, brake:contact > 0 && state.time-contact > .6});
      if (!contact && state.sortie.weightOnWheels) {
        contact = state.time;
        expect(before.angleTo(jet.orientation)).toBeLessThan(.01);
        expect(jet.velocity.y).toBeLessThan(0);
        expect(Math.abs(bodyAxes(jet.orientation).nose.y)).toBeGreaterThan(.01);
      }
    }
    expect(contact).toBeGreaterThan(0);
    expect(state.winnerId).toBe(jet.id);
    expect(state.sortie.phase).toBe("rollout");
    expect(jet.position.x).toBeCloseTo(BASE.x + 5, 0);
    expect(jet.position.y).toBeCloseTo(BASE.height + GEAR_LAYOUT[id].height, 1);
    expect(jet.velocity.length()).toBeLessThan(.1);
  }
});

it.each(AIRFRAME_IDS)("%s rejects an impact exceeding strut travel and freezes the result", id => {
  const state = descending(id, 12);
  for (let i=0; i<SORTIE_HZ; i++) stepSortie(state, neutral, released);
  expect(state.finishReason).toContain("collapsed");
  const before = structuredClone(state);
  stepSortie(state, {...neutral, throttle:1}, {gear:true, brake:true});
  expect(structuredClone(state)).toEqual(before);
});

it("rejects a wheels-up contact", () => {
  const state = descending("f16c", 3);
  Object.assign(state.sortie, {gearDown:false, gearTicks:0});
  for (let i=0; i<3*SORTIE_HZ; i++) stepSortie(state, neutral, released);
  expect(state.finishReason).toContain("gear");
  expect(state.winnerId).toBeUndefined();
});

it("fine travel is opt-in, applies only to keys and resets with focus", () => {
  const pilot = new PilotInput();
  pilot.reset(0);
  for (const code of [DEFAULT_KEYS.powerUp,DEFAULT_KEYS.noseUp,DEFAULT_KEYS.right,DEFAULT_KEYS.yawLeft,"ShiftLeft","KeyG","KeyG"]) pilot.setKey(code,true);
  expect(pilot.sample(.5)).toMatchObject({pitch:.25,roll:.25,yaw:-.25,throttle:.2});
  expect(pilot.groundControls().gear).toBe(true);
  expect(pilot.groundControls().gear).toBe(false);
  pilot.setKey("ShiftLeft",false);
  expect(pilot.sample(0)).toMatchObject({pitch:1,roll:1,yaw:-1});
  pilot.releaseControls();
  expect(pilot.sample(dt)).toMatchObject({pitch:0,roll:0,yaw:0,throttle:.2});
  pilot.scheme = "touch";
  pilot.setKey("ShiftRight",true);
  pilot.setTouchStick(.6,.8);
  expect(pilot.sample(dt)).toMatchObject({roll:.6,pitch:.8});
});

it.each(AIRFRAME_IDS)("%s can reject a takeoff on keyboard and taxi in either direction", id => {
  for (const turn of [0,-1,1]) {
    const state = createSortie(id);
    const jet = state.aircraft[0]!;
    const pilot = new PilotInput();
    pilot.reset(0);
    pilot.setKey(DEFAULT_KEYS.powerUp,true);
    let cut = 0, brakeSeconds = 0;
    for (let tick = 0; tick < 34*SORTIE_HZ; tick++) {
      if (turn && pilot.touchThrottle > .25) pilot.setKey(DEFAULT_KEYS.powerUp,false);
      if (!cut && jet.velocity.length() > (turn ? 8 : 62)) {
        cut = state.time;
        pilot.setKey(DEFAULT_KEYS.powerUp,false);
        pilot.setKey(DEFAULT_KEYS.powerDown,true);
      }
      if (cut) {
        pilot.setKey("ShiftLeft",true);
        if (turn) pilot.setKey(turn < 0 ? DEFAULT_KEYS.yawLeft : DEFAULT_KEYS.yawRight, state.time - cut < 1);
        pilot.setKey("KeyB", !turn || state.time - cut > 2);
      }
      stepSortie(state,pilot.sample(dt),pilot.groundControls());
      if (state.sortie.brake) brakeSeconds += dt;
      if (cut && jet.velocity.length() < .01) break;
    }
    expect(cut).toBeGreaterThan(0);
    expect(state.sortie.phase).toBe("departure");
    // The MiG gear interlock leaves only the wheel brakes available.
    const fraction = id === "mig29a" ? 0 : Math.min(1,brakeSeconds/AIRBRAKES[id].openS);
    expect(jet.airbrakeTicks).toBeCloseTo(AIRBRAKE_TICKS*fraction,8);
    expect(state.finished).toBe(false);
    expect(jet.velocity.length()).toBeLessThan(.01);
    const drift = jet.position.x-BASE.x;
    if (turn) expect(turn*drift).toBeGreaterThan(1);
    else expect(Math.abs(drift)).toBeLessThan(.1);
  }
});
