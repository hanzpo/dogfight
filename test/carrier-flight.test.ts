import { strict as assert } from "node:assert";
import { expect, it } from "vitest";
import { CARRIER_ID, LANDING_ANGLE, LAUNCH_TRACKS, SHUTTLE_START, WIRE_Z, landingX, wireEnds } from "../src/sim/carrier-layout";
import { CarrierDeck, SHIP_SPEED } from "../src/sim/carrier-motion";
import { islandStrike, launchAction, launchToe, sweptWire } from "../src/sim/carrier-gear";
import { bodyAxes } from "../src/sim/rigid-body";
import { FLIGHT_DT, FLIGHT_HZ as HZ } from "../src/sim/config";
import { cloneFlight, deckSpeed } from "../src/sim/flight-log";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";

const released = {gear:false, brake:false};
const neutral = {roll:0, pitch:0, yaw:0, throttle:0, fire:false};
const flight = (mode: "runway"|"ramp"|"final", fuel = 55) =>
  createFreeFlight("fa18c",[],{preset:"clean",fuel},mode,CARRIER_ID);

it("holds at power until commanded, pulls over a finite stroke and releases according to mass", () => {
  const shots = [20,100].map(fuel => {
    const state = flight("runway",fuel), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
    const ctrl = {...neutral,throttle:1};
    for (let i=0; i<6*HZ; i++) stepSortie(state,ctrl,released);
    expect(ops.shuttle?.travel).toBe(0);
    expect(deckSpeed(jet,new CarrierDeck(state.time))).toBeLessThan(.2);
    let travel = 0;
    for (let i=0; i<5*HZ && ops.shuttle; ++i) {
      stepSortie(state,ctrl,{...released,catapult:i===0});
      if (ops.shuttle) {
        assert(ops.shuttle.travel >= travel && ops.shuttle.travel - travel < 1);
        travel = ops.shuttle.travel;
      }
      if (travel > 60) ctrl.pitch = .15;
    }
    expect(ops.shuttle).toBeUndefined();
    expect(travel).toBeGreaterThan(99);
    const speed = jet.velocity.length();
    for (let i=0; i<3*HZ; ++i) stepSortie(state,ctrl,released);
    expect(state.finished).toBe(false);
    expect(state.sortie.phase).toBe("flight");
    expect(jet.velocity.y).toBeGreaterThan(0);
    return speed;
  });
  expect(shots[0]! - shots[1]!).toBeGreaterThan(6);
});

it("keeps the mains aligned behind the connected nose gear through a turn", () => {
  const state = flight("runway"), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
  // Move the initial pose to the middle of a turn without flying the first leg.
  state.time = ops.time = 1200;
  state.tick = state.time * HZ;
  const {x,y,z} = new CarrierDeck(0).local(jet.position);
  const turn = new CarrierDeck(state.time);
  jet.position.copy(turn.world(x,y,z));
  jet.orientation.copy(turn.orientation);
  jet.velocity.copy(turn.velocityAt(jet.position));
  const rate = turn.omega.clone().applyQuaternion(turn.inverse);
  jet.angularVelocity.set(rate.z,-rate.x,-rate.y);
  for (let i=0; i<8*HZ; ++i) stepSortie(state,neutral,released);
  const deck = new CarrierDeck(state.time);
  const toe = launchToe(deck,jet.position,jet.orientation);
  const nose = bodyAxes(jet.orientation).nose.applyQuaternion(deck.inverse);
  expect(state.finished).toBe(false);
  expect(ops.shuttle).toBeDefined();
  // Lateral creep at the toe precedes the yaw that accumulates over a full turn.
  expect(Math.abs(toe.x - LAUNCH_TRACKS[0])).toBeLessThan(.0002);
  expect(Math.abs(Math.atan2(nose.x,nose.z))).toBeLessThan(1e-5);
});

it("allows taxi pickup on either rail, away from the island, and disconnect at idle", () => {
  for (const x of LAUNCH_TRACKS) {
    const state = flight("ramp"), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
    stepSortie(state,neutral,{...released,catapult:true});
    expect(ops.shuttle).toBeUndefined();
    const deck = new CarrierDeck(state.time);
    jet.position.copy(deck.world(x,1.91,SHUTTLE_START-6));
    jet.velocity.copy(deck.velocityAt(jet.position));
    stepSortie(state,neutral,released);
    expect(launchAction(ops,0)).toBe("Connect");
    for (let i=0; i<HZ; ++i) stepSortie(state,neutral,{...released,catapult:i===0});
    expect(LAUNCH_TRACKS[ops.shuttle!.track]).toBe(x);
    expect(launchAction(ops,0)).toBe("Disconnect");
    stepSortie(state,neutral,{...released,catapult:true});
    expect(ops.shuttle).toBeUndefined();
  }
});

it("waits for an offset taxi pickup to seat before accepting launch", () => {
  const state = flight("ramp",100), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
  const deck = new CarrierDeck(0);
  jet.position.copy(deck.world(LAUNCH_TRACKS[1]+1.1,1.91,SHUTTLE_START-8));
  jet.velocity.copy(deck.velocityAt(jet.position));
  jet.velocity.z += 2;
  const power = {...neutral,throttle:1};
  stepSortie(state,neutral,{...released,catapult:true});
  expect(ops.shuttle?.track).toBe(1);
  expect(launchAction(ops,0)).toBe("Disconnect");
  for (let i=0; i<3*HZ && launchAction(ops,1)!=="Launch"; ++i) {
    stepSortie(state,power,{...released,catapult:jet.controls.throttle>=.8});
    assert(ops.shuttle && ops.shuttle.release === undefined);
  }
  expect(launchAction(ops,1)).toBe("Launch");
  const pin = launchToe(new CarrierDeck(state.time),jet.position,jet.orientation);
  expect(Math.abs(pin.x-LAUNCH_TRACKS[1])).toBeLessThan(.06);
  expect(Math.abs(pin.z-SHUTTLE_START)).toBeLessThan(.025);
});

it("only catches a low, forward-moving shoe inside an actual cable span", () => {
  WIRE_Z.forEach((z,i) => {
    const cross = (x:number, z:number, y:number) => [-2,2].map(d =>
      ({x:x+d*Math.sin(LANDING_ANGLE), y, z:z+d*Math.cos(LANDING_ANGLE)}));
    const [a,b] = cross(landingX(z),z,.04);
    expect(sweptWire(a!,b!)).toBe(i);
    expect(sweptWire(b!,a!)).toBeUndefined();
    expect(sweptWire({...a!,y:.2},{...b!,y:.2})).toBeUndefined();
    const end = wireEnds(z)[1];
    const [c,d] = cross(end.x+1,end.z,.04);
    expect(sweptWire(c!,d!)).toBeUndefined();
  });
});

it("arrests without rewinding, logs deck-relative contact and restores a loaded cable", () => {
  const state = flight("final"), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
  const trim = {...jet.controls};
  for (let i=0; i<31*HZ && !ops.cable; ++i) stepSortie(state,trim,released);
  assert(ops.cable);
  let paid = 0;
  for (let i=0; i<HZ; ++i) {
    stepSortie(state,neutral,{...released,hook:i===5});
    assert(ops.cable.payout>=paid);
    paid = ops.cable.payout;
  }
  const resume = cloneFlight(state);
  for (let i=0; i<5*HZ; ++i) {
    stepSortie(state,neutral,released);
    stepSortie(resume,neutral,released);
  }
  expect(state.finished).toBe(false);
  expect(resume.aircraft[0]!.position).toEqual(jet.position);
  expect(resume.sortie.carrier).toEqual(ops);
  expect(state.sortie.log).toMatchObject({landings:1,recovered:CARRIER_ID,last:{base:CARRIER_ID,wire:ops.cable.wire+1}});
  expect(deckSpeed(jet,new CarrierDeck(state.time))).toBeLessThan(.1);
  expect(jet.velocity.length()).toBeCloseTo(SHIP_SPEED,1);
  stepSortie(state,neutral,{...released,hook:true});
  expect(ops.cable).toBeUndefined();
  expect(resume.sortie.carrier!.cable).toBeDefined();
});

it("flies through a hook-up bolter without arresting or ending the flight", () => {
  const state = flight("final"), jet = state.aircraft[0]!, ops = state.sortie.carrier!;
  const trim = {...jet.controls};
  for (let i=0; i<34*HZ; ++i) {
    stepSortie(state,ops.bolterAt ? {...neutral,pitch:.15,throttle:1} : trim,{...released,hook:i===0});
    assert(!ops.cable);
  }
  expect(ops.bolterAt).toBeDefined();
  expect(state.sortie.phase).toBe("flight");
  expect(state.finished).toBe(false);
  expect(state.sortie.log.recovered).toBeUndefined();
  expect(jet.velocity.y).toBeGreaterThan(0);
});

it("sweeps the wing against the island in its moving frame", () => {
  const jet = flight("ramp").aircraft[0]!;
  const t = 883, deck = new CarrierDeck(t), before = new CarrierDeck(t-FLIGHT_DT);
  jet.orientation.copy(deck.orientation);
  jet.position.copy(deck.world(-16,6,-53));
  expect(islandStrike(jet,before.world(-16,6,-54),before.orientation,t)?.name).toBe("island");
  jet.position.copy(deck.world(-12,6,-53));
  expect(islandStrike(jet,before.world(-12,6,-54),before.orientation,t)).toBeUndefined();
});
