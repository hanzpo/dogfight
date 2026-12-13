import { WORLD } from "../src/sim/world";
import { expect, it } from "vitest";
import { advanceClock, createWorld } from "../src/sim/aircraft";
import { FLIGHT_HZ } from "../src/sim/config";
import { groundLoss, lossKind, resolveLoss } from "../src/sim/damage";
import { FLIGHT_RADIUS } from "../src/sim/practice";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { createFreeFlight, createSortie, stepSortie } from "../src/sim/sortie";
import { endView } from "../src/ui/components/FlightEnd";
import { outcomeOf } from "../src/ui/outcome";
import { snapshotFromMatch } from "../src/viewer";

const switches = {gear:false,brake:false};

it("derives the same time from a restored tick as an uninterrupted flight", () => {
  const state = createWorld([]);
  const resumed = createWorld([]);
  for (let i = 0; i < 2*60*60*FLIGHT_HZ; i++) {
    advanceClock(state);
    if (i === 12345) resumed.tick = state.tick;
    else if (i > 12345) advanceClock(resumed);
  }
  expect(state.time).toBe(7200);
  expect(resumed.time).toBe(state.time);
});

it("retains an intact flyable jet and awards no physical loss on a boundary forfeit", () => {
  const flight = createFreeFlight("f16c",[],undefined,"airborne");
  const jet = flight.aircraft[0]!;
  jet.position.x = WORLD.x + FLIGHT_RADIUS + 20;
  const damage = structuredClone(jet.damage);
  stepSortie(flight,{...jet.controls},switches);
  expect(flight.finished).toBe(true);
  expect(jet.alive).toBe(true);
  expect(jet.forfeitReason).toBe("left the arena");
  expect(jet.damage).toEqual(damage);
  expect(flight.events).toEqual([]);
  expect(lossKind(jet)).toBeUndefined();
  expect(snapshotFromMatch(flight).aircraft[0]!.alive).toBe(true);
  expect(endView(flight,jet.id,false)).toBe("aftermath");
  expect(endView(flight,jet.id,true)).toBe("results");
});

it("scores a hard-deck forfeit with the surviving aircraft visible and original damage retained", () => {
  const sim = new DogfightSimulation({...neutralMerge,hardDeckAglM:9000,startAltitudeSplitM:8000});
  const jet = sim.state.aircraft[0]!;
  jet.damage.integrity = .81;
  jet.damage.hitsTaken = 1;
  for (let step=0; step<6*FLIGHT_HZ && !sim.state.finished; step++) sim.step();
  expect(sim.state.winnerId).toBe("red-1");
  expect(sim.state.events.filter(e => e.type === "kill" || e.type === "ground-impact")).toHaveLength(0);
  expect(jet.forfeitReason).toBe("hard deck violation");
  expect(sim.summary().aircraft[0]).toMatchObject({alive:true,health:.81,forfeitReason:"hard deck violation"});
  expect(outcomeOf(sim.state,jet.id).reason).toContain("low");
  expect(lossKind(jet)).toBeUndefined();
});

it("does not report two intact aircraft as mutual destruction", () => {
  const sim = new DogfightSimulation({...neutralMerge,hardDeckAglM:20000});
  for (let step=0; step<6*FLIGHT_HZ; step++) sim.step();
  expect(sim.state.finishReason).toBe("both aircraft out");
  expect(sim.state.winnerId).toBeUndefined();
  expect(sim.state.aircraft.every(a => a.alive && a.damage.integrity === 1)).toBe(true);
});

it.each([["free","pilot"],["mission","wings"],["duel","integrity"]])(
  "%s records %s loss once and defers the result until requested", (mode,cause) => {
    const duel = new DogfightSimulation(neutralMerge);
    const solo = mode === "duel" ? undefined : mode === "free" ?
      createFreeFlight("f16c",[],undefined,"airborne") : createSortie("f16c");
    const state = solo ?? duel.state;
    const jet = state.aircraft[0]!;
    const run = () => solo ? stepSortie(solo,{...jet.controls},switches) : duel.step();
    expect(resolveLoss(state,jet)).toBe(false);
    jet.damage.hitsTaken = 1;
    jet.damage.integrity = .75;
    if (cause === "pilot") jet.damage.pilotIncapacitated = true;
    if (cause === "wings") jet.damage.subsystems["left-wing"] = jet.damage.subsystems["right-wing"] = 0;
    if (cause === "integrity") jet.damage.integrity = 0;
    jet.lastHit = {kind:"gun",name:"test",by:"red-1",time:0};
    run();
    expect(state.finished).toBe(true);
    expect(jet.alive).toBe(false);
    expect(lossKind(jet)).toBe(cause === "pilot" ? "disabled" : "breakup");
    expect(jet.damage.integrity).toBe(cause === "integrity" ? 0 : .75);
    expect(endView(state,jet.id,false)).toBe("aftermath");
    expect(endView(state,jet.id,true)).toBe("results");
    const frozen = structuredClone(state);
    run();
    expect(resolveLoss(state,jet)).toBe(false);
    groundLoss(state,jet);
    expect(structuredClone(state)).toEqual(frozen);
    const losses = state.events.filter(e => e.type === "kill");
    expect(losses).toEqual([{ time:state.time,type:"kill",actorId:"red-1",targetId:jet.id,detail:jet.destroyedReason }]);
  },
);

it("records one physical contact and preserves its position across subsequent updates", () => {
  const state = createNeutralMerge();
  const jet = state.aircraft[0]!;
  const point = jet.position.toArray();
  groundLoss(state,jet);
  jet.position.x += 500;
  groundLoss(state,jet);
  expect(resolveLoss(state,jet)).toBe(false);
  expect(state.events).toEqual([{time:0,type:"ground-impact",actorId:jet.id,position:point}]);
  expect(lossKind(jet)).toBe("impact");
});
