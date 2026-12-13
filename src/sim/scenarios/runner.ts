import { Vector3 } from "three";
import { airframe } from "../airframes";
import { groundAt, nearestBase, touchdownDistance, touchdownPoint } from "../airfield";
import { opponentAircraft, spawnOpponent } from "../opponents";
import { crossedRing, isTarget, placeObjects, readLayout, ringYaw, type Placement, type PracticeObject } from "../practice";
import { placeOpponents, refreshObjectives, type RoadVehicle, type SortieState } from "../sortie";
import { AIRBASES, baseById, sideOf, toLocal, type Airbase, type Side } from "../world";
import { SCENARIOS } from "./index";
import type { Column, Gate, Objective, Scenario } from "./types";

export interface ScenarioResult {
  id: string;
  success: boolean;
  reason: string;
  /** Seconds from the start. */
  elapsed: number;
  score?: number;
  /** Sim time it ended. */
  at: number;
}

export interface ScenarioCue {
  x: number;
  y: number;
  z: number;
  label: string;
  runway?: boolean;
}

export interface ActiveScenario {
  id: string;
  def: Scenario;
  startedAt: number;
  stage: number;
  stageAt: number;
  /** Airborne since the stage began. */
  flown: boolean;
  /** The pilot's own markers, put back afterwards. */
  layout: Placement[];
  /** The ring ids of each gates objective, by stage. */
  gates: Record<number, number[]>;
  cue?: ScenarioCue;
  result?: ScenarioResult;
  endsAt?: number;
}

export interface ScenarioOffer {
  id: string;
  /** A ring offer lapses; a base offer lasts while the pilot stays. */
  until?: number;
}

const WIND_DOWN_S = 3;
const OFFER_S = 12;
const RING_BASE_ID = 1000;
const STOPPED_MPS = 2;

export function otherSide(side: Side): Side {
  return side === "blue" ? "red" : side === "red" ? "blue" : "neutral";
}

function ringObject(id: number, gate: Gate, yaw: number): PracticeObject {
  return { id, kind: "Ring", x: gate.x, z: gate.z, height: gate.height, y: groundAt(gate.x, gate.z) + gate.height, yaw, startZ: gate.z };
}

/** Rings face along the course: each from the one before, the first toward the second. */
export function gateRings(gates: readonly Gate[], firstId: number): PracticeObject[] {
  return gates.map((gate, i) => {
    const yaw = i > 0 ? ringYaw(gates[i - 1]!, gate) : gates[1] ? ringYaw(gate, gates[1]) : 0;
    return ringObject(firstId + i, gate, yaw);
  });
}

export function offerRing(scenario: Scenario): PracticeObject | undefined {
  if (!("ring" in scenario.offer)) return undefined;
  const { heading, ...gate } = scenario.offer.ring;
  return ringObject(0, gate, Math.PI - heading * Math.PI / 180);
}

export function offerPoint(scenario: Scenario) {
  if ("ring" in scenario.offer) return scenario.offer.ring;
  return baseById(scenario.offer.base);
}

/** Where a column vehicle is: in line behind the lead, stopped once it reaches the end. */
export function columnPoint(column: Column, index: number, elapsed: number) {
  const [x0, z0] = column.from, [x1, z1] = column.to;
  const length = Math.hypot(x1 - x0, z1 - z0);
  const along = Math.min(length, elapsed * column.speed - index * column.spacing);
  return { x: x0 + (x1 - x0) * along / length, z: z0 + (z1 - z0) * along / length, along, length };
}

function columnVehicles(state: SortieState, column: Column) {
  return state.sortie.vehicles.filter((v): v is RoadVehicle => !("id" in v) && v.unit === column.id);
}

function vehicle(kind: RoadVehicle["kind"], unit: string, x: number, z: number, heading: number, passive: boolean): RoadVehicle {
  return { kind, unit, x, z, y: groundAt(x, z), startZ: z, heading, ...(passive ? { passive } : {}) };
}

function dropOpponents(state: SortieState) {
  const s = state.sortie;
  state.aircraft = [state.aircraft[0]!];
  s.opponents = [];
  const own = state.aircraft[0]!.id;
  state.missiles = state.missiles.filter(missile => missile.ownerId === own);
}

/** Puts a scenario into a running free flight: its sides, units and objectives replace the pilot's markers until it ends. */
export function loadScenario(state: SortieState, scenario: Scenario, layout: readonly Placement[] = []) {
  const s = state.sortie;
  if (!s.freeFlight || state.finished) return false;
  const jet = state.aircraft[0]!;
  const hostile = otherSide(scenario.side);
  dropOpponents(state);
  s.particles.length = 0;
  s.vehicles = [];
  for (const group of scenario.ground ?? []) for (const unit of group.units) {
    s.vehicles.push(vehicle(unit.kind, group.id, unit.x, unit.z, (unit.heading ?? 0) * Math.PI / 180, group.side !== hostile));
  }
  for (const column of scenario.columns ?? []) {
    const heading = Math.atan2(column.to[0] - column.from[0], column.to[1] - column.from[1]);
    column.kinds.forEach((kind, i) => {
      const { x, z } = columnPoint(column, i, 0);
      s.vehicles.push(vehicle(kind, column.id, x, z, heading, column.side !== hostile));
    });
  }
  const gates: Record<number, number[]> = {};
  let ring = RING_BASE_ID;
  scenario.objectives.forEach((objective, stage) => {
    if (objective.kind !== "gates") return;
    const rings = gateRings(objective.gates, ring);
    ring += rings.length;
    gates[stage] = rings.map(r => r.id);
    s.vehicles.push(...rings);
  });
  for (const patrol of scenario.patrols ?? []) {
    const from = patrol.inbound ?? patrol;
    const { aircraft, opponent } = spawnOpponent({
      id: patrol.id, airframe: patrol.airframe, weapons: patrol.weapons, phase: patrol.phase,
      centre: [from.x, groundAt(patrol.x, patrol.z) + patrol.height, from.z],
    });
    aircraft.team = patrol.side === hostile ? "red" : jet.team;
    if (patrol.side !== hostile) opponent.passive = true;
    state.aircraft.push(aircraft);
    s.opponents.push(opponent);
  }
  s.sides = { ...scenario.sides };
  s.side = scenario.side;
  s.offer = undefined;
  s.scenarioResult = undefined;
  s.lastClear = undefined;
  s.alarm = false;
  s.freeFlight.home = false;
  if (scenario.fuel !== undefined) jet.engine.fuelKg = airframe(jet.airframe).mass.internalFuelKg * scenario.fuel;
  s.scenario = {
    id: scenario.id, def: scenario, startedAt: state.time, stage: 0, stageAt: state.time, flown: s.phase === "flight",
    layout: readLayout(layout), gates,
  };
  refreshObjectives(s, jet);
  aim(state, scenario, s.scenario);
  return true;
}

/** Takes the scenario out and puts the pilot's markers back, with every base neutral again. */
export function clearScenario(state: SortieState) {
  const s = state.sortie;
  const active = s.scenario;
  if (!active) return;
  dropOpponents(state);
  s.particles.length = 0;
  s.vehicles = placeObjects(active.layout);
  placeOpponents(state, active.layout.filter(point => !isTarget(point)), true);
  s.sides = undefined;
  s.side = undefined;
  s.scenario = undefined;
  s.alarm = false;
  s.lastClear = undefined;
  refreshObjectives(s, state.aircraft[0]!);
}

export function abandonScenario(state: SortieState) {
  const active = state.sortie.scenario;
  if (!active) return;
  state.sortie.scenarioResult = {
    id: active.id, success: false, reason: "Abandoned.", elapsed: state.time - active.startedAt, at: state.time,
  };
  clearScenario(state);
}

function end(state: SortieState, scenario: Scenario, active: ActiveScenario, success: boolean, reason: string, score?: number) {
  const s = state.sortie;
  const result: ScenarioResult = {
    id: active.id, success, reason, elapsed: state.time - active.startedAt, at: state.time,
    ...(score !== undefined ? { score } : {}),
  };
  if (success && scenario.score === "time") result.score = Math.round(result.elapsed * 10) / 10;
  active.result = result;
  active.endsAt = state.time + WIND_DOWN_S;
  active.cue = undefined;
  s.scenarioResult = result;
  for (const opponent of s.opponents) {
    opponent.passive = true;
    opponent.engaged = false;
  }
  for (const v of s.vehicles) if (!("id" in v)) v.passive = true;
  s.sides = undefined;
  s.side = undefined;
  s.focus = -1;
}

/** 100 for a firm touchdown on the aim point and the centreline, less for sink, distance and drift. */
export function landingScore(state: SortieState, baseId: string) {
  const touchdown = state.sortie.log.last;
  if (!touchdown || touchdown.base !== baseId || !touchdown.runway) return 0;
  const base = baseById(baseId);
  const sink = Math.max(0, touchdown.sinkMps - 1) * 12;
  const long = Math.abs(touchdown.fromThresholdM - touchdownDistance(base)) / 8;
  const wide = Math.abs(touchdown.rightOfCentreM) * 2;
  return Math.round(Math.max(0, Math.min(100, 100 - sink - long - wide)));
}

function targets(state: SortieState, ids: readonly string[]) {
  const s = state.sortie;
  const vehicles = s.vehicles.flatMap((v, index) => !("id" in v) && v.unit && ids.includes(v.unit) ? [{ v, index }] : []);
  const aircraft = s.opponents.filter(o => ids.includes(o.id)).map(o => opponentAircraft(state, o));
  return { vehicles, aircraft };
}

/** How far the current objective has come, for the panel: done and total. */
export function objectiveProgress(state: SortieState, scenario: Scenario, active: ActiveScenario) {
  const objective = scenario.objectives[active.stage];
  if (!objective) return { done: 0, total: 0 };
  if (objective.kind === "destroy") {
    const { vehicles, aircraft } = targets(state, objective.units);
    const total = vehicles.length + aircraft.length;
    const done = vehicles.filter(({ v }) => v.cleared !== undefined).length + aircraft.filter(a => !a?.alive).length;
    return { done, total };
  }
  if (objective.kind === "gates") {
    const ids = active.gates[active.stage] ?? [];
    const done = state.sortie.vehicles.filter(v => "id" in v && ids.includes(v.id) && v.cleared !== undefined).length;
    return { done, total: ids.length };
  }
  if (objective.kind === "survive") {
    return { done: Math.min(objective.seconds, Math.floor(state.time - active.stageAt)), total: objective.seconds };
  }
  return { done: 0, total: 1 };
}

function complete(state: SortieState, objective: Objective, active: ActiveScenario) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const { x, y, z } = jet.position;
  switch (objective.kind) {
    case "destroy":
    case "gates": {
      const { done, total } = objectiveProgress(state, active.def, active);
      return done >= total;
    }
    case "reach":
      return Math.hypot(x - objective.x, z - objective.z) <= objective.radius && (objective.below === undefined || y <= objective.below);
    case "land": {
      if (!active.flown || !s.weightOnWheels || jet.velocity.length() > STOPPED_MPS) return false;
      const base = baseById(objective.base);
      const { u, v } = toLocal(base, x, z);
      return nearestBase(x, z) === base && Math.abs(u) < base.halfLength && Math.abs(v) < base.halfLength + 300;
    }
    case "refuel":
      return active.flown && !!s.service && s.service.time >= active.stageAt;
    case "survive":
      return state.time - active.stageAt >= objective.seconds;
  }
}

const cuePoint = new Vector3();

/** Where the guidance points: the nearest target, the next ring, the place or the runway. */
function aim(state: SortieState, scenario: Scenario, active: ActiveScenario) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const objective = scenario.objectives[active.stage];
  active.cue = undefined;
  s.focus = -1;
  if (!objective) return;
  if (objective.kind === "destroy") {
    let best = Infinity;
    for (const { v, index } of targets(state, objective.units).vehicles) {
      if (v.cleared !== undefined) continue;
      const d = cuePoint.set(v.x, v.y, v.z).distanceToSquared(jet.position);
      if (d < best) {
        best = d;
        s.focus = index;
      }
    }
  } else if (objective.kind === "gates") {
    const ids = active.gates[active.stage] ?? [];
    s.focus = s.vehicles.findIndex(v => "id" in v && ids.includes(v.id) && v.cleared === undefined);
  } else if (objective.kind === "reach") {
    const ground = groundAt(objective.x, objective.z);
    active.cue = { x: objective.x, z: objective.z, y: objective.below !== undefined ? Math.max(ground + 20, objective.below - 30) : ground + 150, label: objective.label };
  } else if (objective.kind === "land") {
    const point = touchdownPoint(baseById(objective.base), jet.position);
    active.cue = { ...point, label: baseById(objective.base).name, runway: true };
  } else if (objective.kind === "refuel") {
    const base = friendlyBase(state, jet.position.x, jet.position.z, scenario.start.base);
    if (base) active.cue = { ...touchdownPoint(base, jet.position), label: base.name, runway: true };
  }
}

function friendlyBase(state: SortieState, x: number, z: number, skip: string) {
  const s = state.sortie;
  let best: Airbase | undefined, distance = Infinity;
  for (const base of AIRBASES) {
    const side = sideOf(s.sides, base);
    if (base.id === skip || side !== "neutral" && side !== s.side) continue;
    const d = Math.hypot(base.x - x, base.z - z);
    if (d < distance) {
      distance = d;
      best = base;
    }
  }
  return best;
}

function failure(state: SortieState, scenario: Scenario, active: ActiveScenario): string | undefined {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const elapsed = state.time - active.startedAt;
  if (scenario.timeLimit !== undefined && elapsed > scenario.timeLimit) return "Out of time.";
  for (const column of scenario.columns ?? []) {
    if (!column.arrival) continue;
    const arrived = columnVehicles(state, column).some((v, i) => {
      const point = columnPoint(column, i, elapsed);
      return v.cleared === undefined && point.along >= point.length;
    });
    if (arrived) return column.arrival;
  }
  if (scenario.ceiling !== undefined && active.stage > 0 && s.phase === "flight" && jet.heightAboveGroundM > scenario.ceiling) {
    return `Climbed above ${scenario.ceiling} m.`;
  }
}

function moveUnits(state: SortieState, scenario: Scenario, active: ActiveScenario) {
  const s = state.sortie;
  const elapsed = state.time - active.startedAt;
  for (const column of scenario.columns ?? []) {
    columnVehicles(state, column).forEach((v, i) => {
      if (v.cleared !== undefined) return;
      const point = columnPoint(column, i, elapsed);
      v.x = point.x;
      v.z = point.z;
      v.y = groundAt(v.x, v.z);
    });
  }
  for (const patrol of scenario.patrols ?? []) {
    if (!patrol.inbound) continue;
    const opponent = s.opponents.find(o => o.id === patrol.id);
    if (!opponent || opponent.engaged) continue;
    const { x, z, speed } = patrol.inbound;
    const length = Math.hypot(patrol.x - x, patrol.z - z);
    const t = Math.min(1, elapsed * speed / length);
    opponent.centre[0] = x + (patrol.x - x) * t;
    opponent.centre[2] = z + (patrol.z - z) * t;
  }
}

function offer(state: SortieState, start: Vector3) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  if (s.offer?.until !== undefined && state.time > s.offer.until) s.offer = undefined;
  for (const scenario of SCENARIOS) {
    const ring = offerRing(scenario);
    if (ring && crossedRing(start, jet.position, ring)) s.offer = { id: scenario.id, until: state.time + OFFER_S };
  }
  if (s.offer?.until !== undefined) return;
  const { x, z } = jet.position;
  const base = nearestBase(x, z);
  const { u, v } = toLocal(base, x, z);
  const atBase = s.weightOnWheels && Math.abs(u) < base.halfLength && Math.abs(v) < base.halfLength + 300;
  const here = atBase ? SCENARIOS.find(scenario => "base" in scenario.offer && scenario.offer.base === base.id) : undefined;
  s.offer = here ? { id: here.id } : undefined;
}

/** One tick of the open world: offers while roaming, objectives and failures while a scenario runs. */
export function stepScenario(state: SortieState, start: Vector3) {
  const s = state.sortie;
  const active = s.scenario;
  if (!active) return offer(state, start);
  const scenario = active.def;
  if (active.endsAt !== undefined) {
    if (state.time >= active.endsAt) clearScenario(state);
    return;
  }
  if (s.phase === "flight") active.flown = true;
  moveUnits(state, scenario, active);
  const reason = failure(state, scenario, active);
  if (reason) return end(state, scenario, active, false, reason);
  while (active.stage < scenario.objectives.length && complete(state, scenario.objectives[active.stage]!, active)) {
    active.stage++;
    active.stageAt = state.time;
    active.flown = s.phase === "flight";
  }
  if (active.stage >= scenario.objectives.length) {
    const last = scenario.objectives.at(-1);
    const score = scenario.score === "landing" && last?.kind === "land" ? landingScore(state, last.base) : undefined;
    return end(state, scenario, active, true, scenario.end, score);
  }
  aim(state, scenario, active);
}
