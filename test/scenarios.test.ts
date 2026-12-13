import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS, airframe, isCombatAirframeId } from "../src/sim/airframes";
import { groundAt } from "../src/sim/airfield";
import { lakeLevel } from "../src/sim/landforms";
import { PLACEMENT_RADIUS, RING_RADIUS, type Placement } from "../src/sim/practice";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie, type RoadVehicle, type SortieState } from "../src/sim/sortie";
import { startInFlight } from "../src/sim/trim";
import { presets } from "../src/sim/weapons/loadouts";
import { AIRBASES, baseById, WORLD } from "../src/sim/world";
import { SCENARIOS, scenarioById } from "../src/sim/scenarios";
import {
  abandonScenario, columnPoint, gateRings, landingScore, loadScenario, objectiveProgress, offerRing,
} from "../src/sim/scenarios/runner";
import type { Objective, Scenario } from "../src/sim/scenarios/types";
import type { ControlInput } from "../src/sim/types";
import { readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";

const level: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, fire: false };
const switches = { gear: false, brake: false };
const LAYOUT: Placement[] = [
  { id: 1, kind: "Balloon", x: -2000, z: -3000, height: 600 },
  { id: 2, kind: "Opponent", x: 20000, z: 20000, height: 3000 },
];
const HOSTILE = new Set(["gun-fired", "missile-launch"]);

function step(state: SortieState, seconds: number, input = level) {
  for (let i = 0; i < seconds * SORTIE_HZ && !state.finished; i++) stepSortie(state, input, switches);
}

function start(scenario: Scenario, layout: readonly Placement[] = []) {
  const state = createFreeFlight("f16c", layout, { preset: "clean" }, scenario.start.position, scenario.start.base);
  expect(loadScenario(state, scenario, layout)).toBe(true);
  return state;
}

function onGround(x: number, z: number) {
  const h = groundAt(x, z);
  return h > 1 && lakeLevel(x, z) === 0 && Math.abs(groundAt(x + 6, z) - groundAt(x - 6, z)) < 4 &&
    Math.abs(groundAt(x, z + 6) - groundAt(x, z - 6)) < 4;
}

function inside(x: number, z: number) {
  return Math.hypot(x - WORLD.x, z - WORLD.z) <= PLACEMENT_RADIUS;
}

/** Puts the jet a metre short of a ring, flying through it. */
function flyThrough(state: SortieState, ring: { x: number; y: number; z: number; yaw: number }) {
  const jet = state.aircraft[0]!;
  const dx = Math.sin(ring.yaw), dz = Math.cos(ring.yaw);
  jet.position.set(ring.x - dx, ring.y, ring.z - dz);
  startInFlight(jet, 200, { headingRad: ring.yaw, heightAboveGroundM: ring.y - groundAt(ring.x, ring.z) });
  Object.assign(state.sortie, { phase: "flight", gearDown: false, gearTicks: 0, weightOnWheels: false });
  step(state, 0.1);
}

/** Moves the pilot onto the ground at a base, still, from a fresh start of the same jet there. */
function parkAt(state: SortieState, base: string, position: "ramp" | "runway") {
  const parked = createFreeFlight(state.aircraft[0]!.airframe, [], state.sortie.loadout, position, base);
  const jet = parked.aircraft[0]!;
  state.aircraft[0] = jet;
  const { compression, rimSpeed, wheelAngle, gearDown, gearTicks, weightOnWheels, phase } = parked.sortie;
  Object.assign(state.sortie, { compression, rimSpeed, wheelAngle, gearDown, gearTicks, weightOnWheels, phase });
}

function complete(state: SortieState, scenario: Scenario, objective: Objective) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  switch (objective.kind) {
    case "destroy":
      for (const v of s.vehicles) if (!("id" in v) && objective.units.includes(v.unit ?? "")) v.cleared = state.time;
      for (const aircraft of state.aircraft) if (objective.units.includes(aircraft.id)) aircraft.alive = false;
      step(state, 0.1);
      return;
    case "gates": {
      const rings = gateRings(objective.gates, 0);
      for (const ring of rings) flyThrough(state, ring);
      return;
    }
    case "reach": {
      const ground = groundAt(objective.x, objective.z);
      const y = objective.below !== undefined ? Math.min(objective.below - 10, ground + 120) : ground + 600;
      jet.position.set(objective.x, y, objective.z);
      startInFlight(jet, 200, { headingRad: 0, heightAboveGroundM: y - ground });
      Object.assign(s, { phase: "flight", gearDown: false, gearTicks: 0, weightOnWheels: false });
      step(state, 0.1);
      return;
    }
    case "land":
      if (state.sortie.phase !== "flight") complete(state, scenario, { kind: "reach", label: "", x: jet.position.x, z: jet.position.z, radius: 1 });
      parkAt(state, objective.base, "runway");
      step(state, 2, { ...level, throttle: 0 });
      return;
    case "refuel": {
      if (state.sortie.phase !== "flight") complete(state, scenario, { kind: "reach", label: "", x: jet.position.x, z: jet.position.z, radius: 1 });
      const base = AIRBASES.find(b => (s.sides?.[b.id] ?? "neutral") !== "red" && b.id !== scenario.start.base)!;
      parkAt(state, base.id, "ramp");
      step(state, 7, { ...level, throttle: 0 });
      return;
    }
    case "survive":
      step(state, objective.seconds + 0.1);
      return;
  }
}

describe("free roam", () => {
  it("is peaceful: every base neutral, nothing placed, nothing that shoots", () => {
    for (const base of AIRBASES) {
      for (const position of ["runway", "airborne"] as const) {
        const state = createFreeFlight("f16c", [], { preset: "clean" }, position, base.id);
        expect(state.sortie.sides).toBeUndefined();
        expect(state.sortie.vehicles).toHaveLength(0);
        expect(state.sortie.opponents).toHaveLength(0);
        expect(state.aircraft).toHaveLength(1);
        step(state, 5);
        expect(state.sortie.particles).toHaveLength(0);
        expect(state.events.filter(e => e.actorId !== "blue-1" && HOSTILE.has(e.type))).toHaveLength(0);
        expect(state.finished).toBe(false);
      }
    }
  });

  it("keeps the targets the pilot places harmless and only placed opponents engage", () => {
    const state = createFreeFlight("f16c", LAYOUT, { preset: "clean" }, "airborne");
    expect(state.sortie.opponents).toHaveLength(1);
    expect(state.sortie.opponents[0]!.passive).toBeUndefined();
    expect(state.sortie.vehicles.every(v => "id" in v)).toBe(true);
  });
});

describe("scenario data", () => {
  it("has eight to ten scenarios with unique ids and short limits", () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(8);
    expect(SCENARIOS.length).toBeLessThanOrEqual(10);
    expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(SCENARIOS.length);
    for (const scenario of SCENARIOS) {
      expect(scenarioById(scenario.id)).toBe(scenario);
      expect(scenario.summary.length).toBeLessThan(90);
      if (scenario.timeLimit !== undefined) expect(scenario.timeLimit).toBeLessThanOrEqual(720);
      expect(scenario.objectives.length).toBeGreaterThan(0);
    }
  });

  it.each(SCENARIOS.map(s => [s.id, s] as const))("%s refers to real bases, aircraft and presets", (_, scenario) => {
    const ids = AIRBASES.map(b => b.id);
    expect(Object.keys(scenario.sides).sort()).toEqual([...ids].sort());
    expect(ids).toContain(scenario.start.base);
    if ("base" in scenario.offer) expect(ids).toContain(scenario.offer.base);
    expect(AIRFRAME_IDS).toContain(scenario.suggested.aircraft);
    expect(presets(scenario.suggested.aircraft, "ground").map(p => p.id)).toContain(scenario.suggested.preset);
    for (const patrol of scenario.patrols ?? []) {
      expect(isCombatAirframeId(patrol.airframe)).toBe(true);
      expect(["guns", "single", "fox2", "full"]).toContain(patrol.weapons);
      expect(inside(patrol.x, patrol.z)).toBe(true);
    }
    const units = new Set([
      ...(scenario.ground ?? []).map(g => g.id), ...(scenario.columns ?? []).map(c => c.id), ...(scenario.patrols ?? []).map(p => p.id),
    ]);
    for (const objective of scenario.objectives) {
      if (objective.kind === "destroy") for (const id of objective.units) expect(units).toContain(id);
      if (objective.kind === "land") expect(ids).toContain(objective.base);
      if (objective.kind === "reach") expect(inside(objective.x, objective.z)).toBe(true);
    }
  });

  it.each(SCENARIOS.map(s => [s.id, s] as const))("%s puts its vehicles on dry, level ground and its rings in clear air", (_, scenario) => {
    for (const group of scenario.ground ?? []) for (const unit of group.units) {
      expect(inside(unit.x, unit.z)).toBe(true);
      expect(onGround(unit.x, unit.z), `${group.id} at ${unit.x},${unit.z}`).toBe(true);
    }
    for (const column of scenario.columns ?? []) {
      const length = columnPoint(column, 0, 0).length;
      for (let i = 0; i < column.kinds.length; i++) {
        for (let t = 0; t * column.speed <= length + i * column.spacing; t += 5) {
          const { x, z } = columnPoint(column, i, t);
          expect(onGround(x, z), `${column.id} ${i} at ${Math.round(x)},${Math.round(z)}`).toBe(true);
        }
      }
    }
    const rings = scenario.objectives.flatMap(o => o.kind === "gates" ? gateRings(o.gates, 0) : []);
    const offer = offerRing(scenario);
    for (const ring of offer ? [...rings, offer] : rings) {
      expect(inside(ring.x, ring.z)).toBe(true);
      const right = { x: Math.cos(ring.yaw), z: -Math.sin(ring.yaw) };
      for (let a = 0; a < 2 * Math.PI; a += Math.PI / 12) {
        const x = ring.x + right.x * RING_RADIUS * Math.cos(a), z = ring.z + right.z * RING_RADIUS * Math.cos(a);
        expect(ring.y + RING_RADIUS * Math.sin(a) - groundAt(x, z)).toBeGreaterThan(15);
      }
    }
  });
});

describe("scenarios", () => {
  it.each(SCENARIOS.map(s => [s.id, s] as const))("%s loads, runs to success and hands back neutral free roam", (_, scenario) => {
    const state = start(scenario, LAYOUT);
    const s = state.sortie;
    expect(s.sides).toEqual(scenario.sides);
    expect(s.opponents.map(o => o.id)).toEqual((scenario.patrols ?? []).map(p => p.id));
    if (scenario.fuel !== undefined) {
      expect(state.aircraft[0]!.engine.fuelKg).toBeCloseTo(airframe("f16c").mass.internalFuelKg * scenario.fuel, 0);
    }
    step(state, 1);
    expect(s.scenario?.stage).toBe(0);
    scenario.objectives.forEach((objective, stage) => {
      expect(s.scenario?.stage, objective.label).toBe(stage);
      complete(state, scenario, objective);
    });
    expect(state.finished).toBe(false);
    expect(s.scenarioResult).toMatchObject({ id: scenario.id, success: true, reason: scenario.end });
    if (scenario.score === "time") expect(s.scenarioResult!.score).toBeGreaterThan(0);
    for (const opponent of s.opponents) expect(opponent.passive).toBe(true);
    const where = state.aircraft[0]!.position.clone();
    let jump = 0;
    for (let i = 0; i < 3.5 * SORTIE_HZ; i++) {
      stepSortie(state, { ...level, throttle: 0 }, switches);
      jump = Math.max(jump, state.aircraft[0]!.position.distanceTo(where));
      where.copy(state.aircraft[0]!.position);
    }
    expect(jump).toBeLessThan(5);
    expect(s.scenario).toBeUndefined();
    expect(s.sides).toBeUndefined();
    expect(s.vehicles.map(v => "id" in v && v.id)).toEqual([1]);
    expect(s.opponents.map(o => o.placement?.id)).toEqual([2]);
    expect(state.aircraft).toHaveLength(2);
  });

  it("completes Tarn short field in a real, hands-off approach with brakes after touchdown", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "final", "tarn");
    loadScenario(state, scenarioById("tarn-short-field")!);
    const trim = state.aircraft[0]!.controls.throttle;
    for (let i = 0; i < 150 * SORTIE_HZ && !state.finished && !state.sortie.scenarioResult; i++) {
      const ground = state.sortie.weightOnWheels;
      stepSortie(state, { ...level, throttle: ground ? 0 : trim }, { gear: false, brake: ground });
    }
    expect(state.finished).toBe(false);
    expect(state.sortie.scenarioResult).toMatchObject({ success: true });
    expect(state.sortie.scenarioResult!.score).toBeGreaterThan(30);
  });

  it("does not count a stop on the grass beside the strip as a landing", () => {
    const state = start(scenarioById("tarn-short-field")!);
    parkAt(state, "tarn", "runway");
    const base = baseById("tarn");
    state.aircraft[0]!.position.x -= 70 * base.cos;
    state.aircraft[0]!.position.z += 70 * base.sin;
    step(state, 2, { ...level, throttle: 0 });
    expect(state.sortie.weightOnWheels).toBe(true);
    expect(state.sortie.scenarioResult).toBeUndefined();
  });

  it("fails on the time limit and returns to free roam", () => {
    const scenario = scenarioById("redwall-run")!;
    const state = start(scenario);
    state.sortie.scenario!.startedAt = state.time - scenario.timeLimit! - 1;
    step(state, 0.1);
    expect(state.sortie.scenarioResult).toMatchObject({ success: false, reason: "Out of time." });
    step(state, 3.5);
    expect(state.sortie.scenario).toBeUndefined();
    expect(state.sortie.vehicles).toHaveLength(0);
  });

  it("fails when the column reaches its end", () => {
    const scenario = scenarioById("kell-column")!;
    const state = start(scenario);
    const column = scenario.columns![0]!;
    const lead = state.sortie.vehicles[0] as RoadVehicle;
    const before = lead.x;
    step(state, 2);
    expect(Math.abs(lead.x - before)).toBeGreaterThan(10);
    state.sortie.scenario!.startedAt = state.time - columnPoint(column, 0, 0).length / column.speed - 1;
    step(state, 0.1);
    expect(state.sortie.scenarioResult).toMatchObject({ success: false, reason: column.arrival });
  });

  it("fails a low-level run that climbs above the ceiling", () => {
    const scenario = scenarioById("ashwater-low")!;
    const state = start(scenario);
    complete(state, scenario, scenario.objectives[0]!);
    expect(state.sortie.scenario!.stage).toBe(1);
    const jet = state.aircraft[0]!;
    jet.position.y = groundAt(jet.position.x, jet.position.z) + 600;
    step(state, 0.1);
    expect(state.sortie.scenarioResult).toMatchObject({ success: false, reason: "Climbed above 150 m." });
  });

  it("can be abandoned at once, back to the pilot's own markers", () => {
    const state = start(scenarioById("ossa-strike")!, LAYOUT);
    step(state, 1);
    abandonScenario(state);
    expect(state.sortie.scenarioResult).toMatchObject({ success: false, reason: "Abandoned." });
    expect(state.sortie.scenario).toBeUndefined();
    expect(state.sortie.sides).toBeUndefined();
    expect(state.sortie.vehicles.map(v => v.kind)).toEqual(["Balloon"]);
    expect(state.aircraft.map(a => a.id)).toEqual(["blue-1", "red-2"]);
    expect(state.missiles.every(m => m.ownerId === "blue-1")).toBe(true);
  });

  it("does not count a refuel before the ferry has flown", () => {
    const scenario = scenarioById("ferry-kell")!;
    const state = start(scenario);
    parkAt(state, "ellis", "ramp");
    step(state, 7, { ...level, throttle: 0 });
    expect(state.sortie.service?.base).toBe("ellis");
    expect(state.sortie.scenario?.stage).toBe(0);
    expect(state.sortie.scenario?.cue?.label).not.toBe("Port Ellis");
  });

  it("refuels only on aprons of the pilot's side or of nobody", () => {
    const state = start(scenarioById("ossa-strike")!);
    parkAt(state, "ossa", "ramp");
    step(state, 7, { ...level, throttle: 0 });
    expect(state.sortie.service).toBeUndefined();
    parkAt(state, "corran", "ramp");
    step(state, 7, { ...level, throttle: 0 });
    expect(state.sortie.service?.base).toBe("corran");
  });

  it("scores a landing on the aim point higher than a long, wide, hard one", () => {
    const state = start(scenarioById("tarn-short-field")!);
    const base = baseById("tarn");
    state.sortie.log.last = { time: 1, sinkMps: 1, speedMps: 70, base: "tarn", runway: "04", fromThresholdM: 210, rightOfCentreM: 0 };
    const good = landingScore(state, base.id);
    state.sortie.log.last = { time: 1, sinkMps: 3.5, speedMps: 80, base: "tarn", runway: "04", fromThresholdM: 520, rightOfCentreM: 9 };
    const poor = landingScore(state, base.id);
    expect(good).toBe(100);
    expect(poor).toBeLessThan(40);
    expect(landingScore(state, "varda")).toBe(0);
  });

  it("offers a base scenario on the ground there and a ring scenario when flown through", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "gull");
    step(state, 0.2, { ...level, throttle: 0 });
    expect(state.sortie.offer).toEqual({ id: "gull-scramble" });
    const ring = offerRing(scenarioById("redwall-run")!)!;
    flyThrough(state, ring);
    expect(state.sortie.offer?.id).toBe("redwall-run");
    expect(state.sortie.offer?.until).toBeGreaterThan(state.time);
    step(state, 13);
    expect(state.sortie.offer).toBeUndefined();
  });

  it("tracks progress on the current objective", () => {
    const scenario = scenarioById("kell-column")!;
    const state = start(scenario);
    expect(objectiveProgress(state, scenario, state.sortie.scenario!)).toEqual({ done: 0, total: 6 });
    (state.sortie.vehicles[2] as RoadVehicle).cleared = state.time;
    expect(objectiveProgress(state, scenario, state.sortie.scenario!)).toEqual({ done: 1, total: 6 });
  });
});

describe("sides", () => {
  const near = new Vector3();
  const test: Scenario = {
    id: "test-sides", name: "Sides", summary: "", kind: "Test", side: "blue",
    start: { base: "corran", position: "airborne" }, offer: { base: "corran" },
    suggested: { aircraft: "f16c", preset: "clean" },
    sides: Object.fromEntries(AIRBASES.map(b => [b.id, "neutral"])),
    ground: [
      { id: "own-aaa", side: "blue", units: [{ kind: "AAA", x: -4600, z: 1200 }] },
      { id: "neutral-sam", side: "neutral", units: [{ kind: "SAM", x: -4600, z: 2400 }] },
      { id: "red-aaa", side: "red", units: [{ kind: "AAA", x: -3600, z: 1200 }] },
    ],
    patrols: [
      { id: "own-1", side: "blue", airframe: "mig29a", weapons: "fox2", x: -4100, z: 1800, height: 2400 },
      { id: "neutral-1", side: "neutral", airframe: "f5e", weapons: "fox2", x: -4100, z: 1800, height: 2600 },
    ],
    objectives: [{ kind: "survive", label: "Wait", seconds: 60 }],
    score: "time", end: "Done.",
  };

  it("keeps own-side and neutral units from ever engaging, even after the pilot opens fire", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "airborne", "corran");
    loadScenario(state, test);
    state.sortie.alarm = true;
    for (const jet of state.aircraft.slice(1)) {
      near.copy(state.aircraft[0]!.position).add(new Vector3(300, 0, 600));
      jet.position.copy(near);
    }
    const sources = new Set<number>();
    for (let i = 0; i < 20 * SORTIE_HZ && !state.finished; i++) {
      state.sortie.alarm = true;
      stepSortie(state, level, switches);
      for (const p of state.sortie.particles) sources.add(p.id % 32);
      for (const opponent of state.sortie.opponents) expect(opponent.engaged).toBe(false);
    }
    expect(state.events.filter(e => e.actorId !== "blue-1" && HOSTILE.has(e.type))).toHaveLength(0);
    expect(state.aircraft.slice(1).map(a => a.team)).toEqual(["blue", "blue"]);
    const vehicles = state.sortie.vehicles as RoadVehicle[];
    expect(vehicles.map(v => !!v.passive)).toEqual([true, true, false]);
    expect([...sources]).toEqual([2]);
  });
});

describe("scenario address", () => {
  it("starts a scenario from the address bar at its suggested base", () => {
    const setup = setupFromSearch("?scenario=redwall-run");
    expect(setup.mode).toBe("free");
    expect(setup.scenario).toBe("redwall-run");
    expect(toMatchSetup(setup)).toMatchObject({ freeFlight: true, scenario: "redwall-run", base: "ellis", start: "airborne" });
    expect(new URLSearchParams(setupToSearch(setup)).get("scenario")).toBe("redwall-run");
    expect(readSetup({ scenario: "nowhere" }).scenario).toBeUndefined();
    expect(readSetup({ mode: "sortie", scenario: "redwall-run" }).scenario).toBeUndefined();
  });
});
