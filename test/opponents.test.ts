import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createAircraft, createWorld } from "../src/sim/aircraft";
import { airframe } from "../src/sim/airframes";
import {
  breakSystems, hitVolumesFor, SYSTEM_FAILURE, systemRoll, volumeCenter,
} from "../src/sim/damage";
import { totalFuelKg } from "../src/sim/external-stores";
import { flyAirframe } from "../src/sim/air-combat";
import { bodyAxes } from "../src/sim/flight-model";
import { stepProjectiles } from "../src/sim/gun";
import { launchMissile } from "../src/sim/missile";
import { Random } from "../src/sim/random";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, createSortie, editFreeFlight, placedMarkers, stepSortie, type SortieState } from "../src/sim/sortie";
import { startInFlight } from "../src/sim/trim";
import { RADARS, updateRadar } from "../src/sim/weapons/radar";
import { failedOf, remainingOf, tankFuelKg } from "../src/sim/weapons/inventory";
import { selectStore } from "../src/sim/loadout";
import type { AircraftState, ControlInput, Subsystem } from "../src/sim/types";
import { damageMessage } from "../src/ui/components/FlightEnd";
import { hudNotice, leaking, missionStation, primaryBandit, selectedWeapon } from "../src/ui/flightCues";
import { outcomeOf } from "../src/ui/outcome";
import type { Placement } from "../src/sim/practice";

const level: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0.7, fire: false };
const switches = { gear: false, brake: false };
const OPPONENT: Placement = { id: 1, kind: "Opponent", x: -4100, z: -6000, height: 3000 };

/** A turning pilot who holds bank and height: something for an opponent to chase. */
function turning(jet: AircraftState): ControlInput {
  const axes = bodyAxes(jet.orientation);
  const bank = Math.atan2(-axes.right.y, axes.up.y);
  return { ...level, roll: Math.max(-1, Math.min(1, (0.6 - bank) * 2)), pitch: 0.12 + 0.3 * (2400 - jet.position.y) / 1000 };
}

describe("opponents in free flight", () => {
  it("are placed from the map, patrol, then turn in and engage the pilot", () => {
    const state = createFreeFlight("f16c", [OPPONENT], { preset: "clean" }, "airborne");
    const [jet, enemy] = state.aircraft;
    expect(state.aircraft.map(a => [a.id, a.team, a.airframe])).toEqual([["blue-1", "blue", "f16c"], ["red-1", "red", "mig29a"]]);
    expect(jet!.stores.flares).toBeGreaterThan(0);
    const start = enemy!.position.clone();
    let shots = 0;
    for (let i = 0; i < 60 * SORTIE_HZ && !state.finished; i++) {
      stepSortie(state, turning(jet!), switches);
      shots = state.events.filter(e => e.actorId === "red-1" && (e.type === "gun-fired" || e.type === "missile-launch")).length;
      if (shots) break;
    }
    expect(state.sortie.opponents[0]!.engaged).toBe(true);
    expect(enemy!.alive).toBe(true);
    expect(enemy!.position.distanceTo(start)).toBeGreaterThan(1_000);
    expect(shots).toBeGreaterThan(0);
  });

  it("keeps opponents in step with map edits and counts a wreck as cleared", () => {
    const state = createFreeFlight("f16c", [], undefined, "airborne");
    expect(state.sortie.stores.air).toEqual(["aim120c", "aim9m"]);
    expect(editFreeFlight(state, [{ ...OPPONENT, airframe: "f5e" }], false, false)).toBe(true);
    expect(state.aircraft.map(a => a.airframe)).toEqual(["f16c", "f5e"]);
    expect(state.sortie.stores.air).toEqual(["aim120c", "aim9m"]);
    const moved = { ...OPPONENT, airframe: "f5e" as const, x: OPPONENT.x + 500 };
    const before = state.aircraft[1]!;
    editFreeFlight(state, [moved], false, false);
    expect(state.aircraft[1]).toBe(before);
    expect(state.sortie.opponents[0]!.centre[0]).toBe(moved.x);
    before.alive = false;
    expect(placedMarkers(state)[0]).toMatchObject({ kind: "Opponent", cleared: 0 });
    editFreeFlight(state, [], false, false);
    expect(state.aircraft).toHaveLength(1);
    expect(state.sortie.stores.air).toEqual(["aim120c", "aim9m"]);
  });

  it("lets the pilot lock and shoot one down with the selected missile", () => {
    const state = createFreeFlight("f16c", [OPPONENT], undefined, "airborne");
    const [jet, enemy] = state.aircraft as [AircraftState, AircraftState];
    enemy.stores.flares = 0;
    const heading = 0.7;
    const ahead = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    jet.position.copy(enemy.position).addScaledVector(ahead, -1_200);
    startInFlight(jet, 190, { headingRad: heading, heightAboveGroundM: jet.position.y - 120 });
    enemy.velocity.copy(ahead).multiplyScalar(190);
    enemy.orientation.copy(jet.orientation);
    const aim9 = state.sortie.stores.groups.length + 1 + state.sortie.stores.air.indexOf("aim9m");
    stepSortie(state, level, { ...switches, selection: aim9 });
    expect(selectedWeapon(state, jet)).toBe("missile");
    expect(jet.stores.selected).toBe("aim9m");
    expect(missionStation(state.sortie.stores, aim9)).toBe("AIM-9M 2");
    let tick = 0;
    for (; tick < 3 * SORTIE_HZ && jet.seeker.tone !== "lock"; tick++) stepSortie(state, level, switches);
    expect(jet.seeker.tone).toBe("lock");
    expect(jet.seeker.targetId).toBe(enemy.id);
    expect(primaryBandit(state, jet)).toBe(enemy);
    for (tick = 0; tick < 30 * SORTIE_HZ && enemy.alive && !state.finished; tick++) {
      const toward = enemy.position.clone().sub(jet.position).normalize();
      const axes = bodyAxes(jet.orientation);
      stepSortie(state, {
        ...level, throttle: 0.9, fire: tick % (3 * SORTIE_HZ) === 0,
        pitch: Math.max(-1, Math.min(1, toward.dot(axes.up) * 8)),
        roll: Math.max(-1, Math.min(1, toward.dot(axes.right) * 6)),
      }, switches);
    }
    const launches = state.events.filter(e => e.type === "missile-launch" && e.actorId === jet.id);
    expect(launches.length).toBeGreaterThan(0);
    expect(launches[0]!.detail).toContain("AIM-9M");
    expect(enemy.alive).toBe(false);
    expect(enemy.destroyedBy).toBe(jet.id);
    expect(state.events.some(e => e.type === "kill" && e.actorId === jet.id && e.targetId === enemy.id)).toBe(true);
    expect(state.sortie.alarm).toBe(true);
    state.finished = true;
    expect(outcomeOf(state, jet.id).stats).toContainEqual({ label: "Aircraft destroyed", value: "1" });
  });
});

describe("opponents in a mission", () => {
  it("patrol beyond the road and leave the result to the objectives and the landing", () => {
    const state = createSortie("f16c");
    const s = state.sortie;
    expect(state.aircraft.slice(1).map(a => [a.id, a.team, a.airframe])).toEqual([["red-1", "red", "mig29a"], ["red-2", "red", "mig29a"]]);
    expect(s.stores.air).toEqual(["aim120c", "aim9m"]);
    for (let i = 0; i < 20 * SORTIE_HZ; i++) stepSortie(state, { ...level, throttle: 0 }, switches);
    expect(s.opponents.every(o => !o.engaged)).toBe(true);
    for (const enemy of state.aircraft.slice(1)) expect(enemy.alive && enemy.position.y > 3_000).toBe(true);
    for (const [i, v] of s.vehicles.entries()) {
      const position = new Vector3(v.x, v.y + 1, v.z);
      s.items.push({ id: 100 + i, kind: "bomb", store: "mk82", position, previousPosition: position.clone(), velocity: new Vector3(), age: 5 });
    }
    stepSortie(state, { ...level, throttle: 0 }, switches);
    expect(s.vehicles.every(v => v.cleared !== undefined)).toBe(true);
    s.phase = "rollout";
    for (let i = 0; i < SORTIE_HZ && !state.finished; i++) stepSortie(state, { ...level, throttle: 0 }, switches);
    expect(state.winnerId).toBe("blue-1");
    expect(state.aircraft.slice(1).every(a => a.alive)).toBe(true);
    expect(outcomeOf(state, "blue-1")).toMatchObject({ headline: "Mission complete" });
    expect(outcomeOf(state, "blue-1").stats).toContainEqual({ label: "Aircraft destroyed", value: "0" });
  });

  it("turns the patrol in once the pilot opens fire", () => {
    const state = createSortie("f16c");
    const jet = state.aircraft[0]!;
    Object.assign(state.sortie, { phase: "flight", weightOnWheels: false, gearDown: false, gearTicks: 0 });
    jet.position.set(-4100, 1_500, -2_000);
    startInFlight(jet, 200, { headingRad: Math.PI, heightAboveGroundM: 1_400 });
    stepSortie(state, level, switches);
    expect(state.sortie.opponents.some(o => o.engaged)).toBe(false);
    stepSortie(state, { ...level, fire: true }, switches);
    for (let i = 0; i < 10; i++) stepSortie(state, level, switches);
    expect(state.events.some(e => e.type === "gun-fired" && e.actorId === jet.id)).toBe(true);
    expect(state.sortie.alarm).toBe(true);
    expect(state.sortie.opponents.every(o => o.engaged)).toBe(true);
  });
});

function duelPair(load: "fox2" | "full" = "fox2") {
  const own = createAircraft({ id: "blue-1", team: "blue", position: new Vector3(0, 3_000, 0), headingDeg: 0 }, "f16c", { weapons: load });
  const bandit = createAircraft({ id: "red-1", team: "red", position: new Vector3(0, 3_000, 10_000), headingDeg: 0 }, "f16c", { weapons: load });
  for (const jet of [own, bandit]) startInFlight(jet, 220, { headingRad: 0, heightAboveGroundM: 2_900 });
  return { own, bandit, state: createWorld([own, bandit]) };
}

/** One round from above into the middle of the named part of a jet held still. */
function shootInto(target: AircraftState, subsystem: Subsystem, seed: number) {
  const shooter = createAircraft({ id: "shooter", team: "red", position: new Vector3(0, 3_000, -5_000), headingDeg: 0 }, "f16c");
  const state = createWorld([target, shooter]);
  target.velocity.set(0, 0, 0);
  const axes = bodyAxes(target.orientation);
  const volume = hitVolumesFor(airframe(target.airframe)).volumes.find(v => v.subsystem === subsystem)!;
  const centre = volumeCenter(volume, target.position, axes.right, axes.up, axes.nose).addScaledVector(axes.up, 10);
  state.projectiles.push({
    id: 1, ownerId: shooter.id, position: centre, previousPosition: centre.clone(),
    velocity: axes.up.clone().multiplyScalar(-800), age: 0,
  });
  stepProjectiles(state, 1 / 40, new Random(seed));
  return state.events.find(e => e.type === "hit");
}

describe("damage the pilot notices", () => {
  it("draws its failures from the hit's own roll, evenly", () => {
    const rolls = Array.from({ length: 4_000 }, (_, i) => systemRoll((i + 0.5) / 4_000));
    const share = rolls.filter(r => r < SYSTEM_FAILURE.radar).length / rolls.length;
    expect(share).toBeGreaterThan(SYSTEM_FAILURE.radar - 0.03);
    expect(share).toBeLessThan(SYSTEM_FAILURE.radar + 0.03);
  });

  it("breaks the radar only through the forward fuselage, a step at a time", () => {
    for (const part of ["cockpit", "left-wing", "right-wing", "engine", "tail"] as const) {
      const { own } = duelPair("full");
      breakSystems(own, part, 1, 0, 0);
      expect(own.damage.radar).toBe(1);
    }
    let degraded = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { own } = duelPair("full");
      const hit = shootInto(own, "forward-fuselage", seed);
      expect(hit?.subsystem).toBe("forward-fuselage");
      if (own.damage.radar < 1) degraded++;
    }
    expect(degraded).toBeGreaterThan(5);
    expect(degraded).toBeLessThan(40);

    const { own, bandit, state } = duelPair("full");
    expect(own.stores.selected).toBe("aim120c");
    const range = RADARS.f16c.lockRangeM;
    bandit.position.set(0, 3_000, range * 0.75);
    updateRadar(state, own, "arh");
    expect(own.radar?.targetId).toBe(bandit.id);
    breakSystems(own, "forward-fuselage", 1, 0, 0);
    expect(own.damage.radar).toBe(0.5);
    own.radar = {};
    updateRadar(state, own, "arh");
    expect(own.radar?.targetId).toBeUndefined();
    bandit.position.set(0, 3_000, range * 0.4);
    updateRadar(state, own, "arh");
    expect(own.radar?.targetId).toBe(bandit.id);
    own.damage.hitsTaken = 1;
    expect(damageMessage(own)).toContain("Radar damaged");
    breakSystems(own, "forward-fuselage", 1, 0, 0);
    expect(own.damage.radar).toBe(0);
    updateRadar(state, own, "arh");
    expect(own.radar?.targetId).toBeUndefined();
    expect(own.seeker.tone).toBe("off");
    expect(damageMessage(own)).toContain("Radar out");
  });

  it("cuts the stores on the wing that was hit, which stay on but cannot fire", () => {
    const { own, state } = duelPair("fox2");
    expect(own.stores.missiles).toBe(2);
    breakSystems(own, "engine", 1, 0, 0);
    breakSystems(own, "left-wing", 1, 0.95, 0);
    expect(own.stores.inventory!.some(e => e.failed)).toBe(false);
    breakSystems(own, "left-wing", 1, 0, 0);
    const left = own.stores.inventory!.find(e => e.station.startsWith("l"))!;
    expect(left).toMatchObject({ failed: true, remaining: 1 });
    expect(remainingOf(own.stores.inventory!, "aim9m")).toBe(1);
    breakSystems(own, "right-wing", 1, 0, 0);
    expect(failedOf(own.stores.inventory!, "aim9m")).toBe(2);
    own.controls.missile = true;
    expect(launchMissile(state, own, 0.01, () => 1)).toBeUndefined();
    expect(own.stores.inventory!.every(e => e.remaining === 1)).toBe(true);

    const mission = createSortie("f16c");
    const jet = mission.aircraft[0]!;
    const stores = mission.sortie.stores;
    expect(jet.stores.inventory).toBe(stores.inventory);
    breakSystems(jet, "left-wing", 1, 0, 0);
    breakSystems(jet, "right-wing", 1, 0, 0);
    expect(selectStore(stores, 1)).toBe(false);
    expect(missionStation(stores, 1)).toBe("MK 82 FAIL");
    selectStore(stores, "next");
    expect(stores.selected).toBe(0);
    expect(tankFuelKg(stores.inventory)).toBeGreaterThan(0);
  });

  it("blanks the HUD weapon cues after a cockpit hit, with a short notice", () => {
    const { own } = duelPair();
    breakSystems(own, "forward-fuselage", 1, 0.99, 12);
    breakSystems(own, "cockpit", 1, 0.99, 12);
    expect(own.damage.hudFailedAt).toBeUndefined();
    breakSystems(own, "cockpit", 1, 0, 12);
    expect(own.damage.hudFailedAt).toBe(12);
    expect(hudNotice(own, 13)).toBe(true);
    expect(hudNotice(own, 20)).toBe(false);
    own.damage.hitsTaken = 1;
    expect(damageMessage(own)).toContain("HUD degraded");
  });

  it("loses leaking fuel from the external tanks first, and says so", () => {
    const state: SortieState = createSortie("f16c", { preset: "heavy" });
    const jet = state.aircraft[0]!;
    jet.position.set(0, 3_000, 0);
    startInFlight(jet, 220, { headingRad: 0, heightAboveGroundM: 2_900 });
    jet.engine.fuelKg = airframe("f16c").mass.internalFuelKg;
    const internal = jet.engine.fuelKg;
    const tanks = tankFuelKg(state.sortie.stores.inventory);
    expect(tanks).toBeGreaterThan(0);
    const clean = structuredClone(jet.damage);
    jet.damage.fuelLeakKgS = 4;
    jet.damage.hitsTaken = 1;
    const reference = createSortie("f16c", { preset: "heavy" });
    const twin = reference.aircraft[0]!;
    Object.assign(twin, { position: jet.position.clone(), velocity: jet.velocity.clone(), orientation: new Quaternion().copy(jet.orientation) });
    startInFlight(twin, 220, { headingRad: 0, heightAboveGroundM: 2_900 });
    twin.engine.fuelKg = internal;
    twin.damage = clean;
    const before = totalFuelKg(state, jet);
    for (let i = 0; i < 10 * SORTIE_HZ; i++) {
      flyAirframe(jet, 1 / SORTIE_HZ, state.sortie.stores.inventory);
      flyAirframe(twin, 1 / SORTIE_HZ, reference.sortie.stores.inventory);
    }
    expect(jet.engine.fuelKg).toBeCloseTo(internal, 3);
    expect(tankFuelKg(state.sortie.stores.inventory)).toBeLessThan(tanks - 35);
    const lost = before - totalFuelKg(state, jet) - (before - totalFuelKg(reference, twin));
    expect(lost).toBeGreaterThan(38);
    expect(lost).toBeLessThan(42);
    expect(leaking(jet, totalFuelKg(state, jet))).toBe(true);
    expect(damageMessage(jet)).toContain("Fuel leak");
  });
});
