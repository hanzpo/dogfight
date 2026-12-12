import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { createAircraft } from "../src/sim/aircraft";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { STORES } from "../src/sim/weapons/catalog";
import { hardpoints } from "../src/sim/weapons/hardpoints";
import { loadInventory, missileTypes } from "../src/sim/weapons/inventory";
import { PRESETS, validLoad } from "../src/sim/weapons/loadouts";
import { predictImpact, solveRelease } from "../src/sim/weapons/ballistics";
import { inNotch } from "../src/sim/weapons/radar";
import type { ControlInput } from "../src/sim/types";

describe("loadouts", () => {
  it.each(AIRFRAME_IDS)("%s presets only use stations and stores the aircraft has", (id) => {
    for (const preset of PRESETS[id]) {
      expect(validLoad(id, preset.load), preset.id).toEqual(preset.load);
      for (const [station, entry] of Object.entries(preset.load)) {
        const mirror = hardpoints(id).find((point) => point.id === station)?.mirror;
        if (mirror) expect(preset.load[mirror], `${preset.id} ${station}`).toEqual(entry);
      }
    }
  });

  it("keeps the duel loadouts to short-range missiles", () => {
    for (const id of AIRFRAME_IDS) {
      const jet = createAircraft({ id: "a", team: "blue", position: new Vector3(), headingDeg: 0 }, id, { weapons: "fox2" });
      expect(jet.stores.missiles).toBe(2);
      expect(jet.stores.inventory!.every((entry) => STORES[entry.store].kind === "missile")).toBe(true);
    }
  });

  it("fires each type from its own stations and steps to the next type", () => {
    const jet = createAircraft({ id: "a", team: "blue", position: new Vector3(), headingDeg: 0 }, "f16c", { weapons: "full" });
    const inventory = loadInventory("f16c", PRESETS.f16c[0]!.load);
    expect(jet.stores.inventory).toEqual(inventory);
    expect(jet.stores.selected).toBe("aim120c");
    expect(jet.stores.missiles).toBe(4);
  });
});

function fly(throttle = 0.9): ControlInput {
  return { pitch: 0, roll: 0, yaw: 0, throttle, fire: false };
}

describe("radar missiles", () => {
  function duel(shooter: "f15c" | "mig29a", weapons: "full", separationM: number) {
    return new DogfightSimulation({
      ...neutralMerge,
      startSeparationM: separationM,
      weapons,
      airframes: { "blue-1": shooter, "red-1": "f16c" },
    });
  }

  it("locks a target on the nose and kills it with an AIM-120", () => {
    const sim = duel("f15c", "full", 25_000);
    const blue = sim.state.aircraft[0]!;
    const red = sim.state.aircraft[1]!;
    red.stores.inventory = [];
    red.stores.missiles = 0;
    const missileType = missileTypes(blue.stores.inventory!).indexOf("aim120c");
    let fired = false;
    for (let i = 0; i < 60 * 60 && !sim.state.finished; i++) {
      const pickle = !fired && blue.seeker.tone === "lock" && blue.stores.selected === "aim120c";
      if (pickle) fired = true;
      sim.setHumanControls(blue.id, { ...fly(), missileType, missile: pickle });
      sim.setHumanControls(red.id, fly());
      sim.step();
    }
    expect(fired).toBe(true);
    const launch = sim.state.events.find((event) => event.type === "missile-launch");
    expect(launch?.detail).toMatch(/AIM-120C, locked/);
    expect(sim.state.events.some((event) => event.type === "missile-active")).toBe(true);
    expect(red.alive).toBe(false);
  });

  function semiActive(turnAway: boolean) {
    const sim = duel("mig29a", "full", 20_000);
    const blue = sim.state.aircraft[0]!;
    const red = sim.state.aircraft[1]!;
    red.stores.inventory = [];
    red.stores.missiles = 0;
    const missileType = missileTypes(blue.stores.inventory!).indexOf("r27r");
    let launchedAt = -1;
    for (let i = 0; i < 60 * 50 && !sim.state.finished; i++) {
      const pickle = launchedAt < 0 && blue.seeker.tone === "lock" && blue.stores.selected === "r27r";
      if (pickle) launchedAt = i;
      const turning = turnAway && launchedAt >= 0 && i > launchedAt + 60;
      sim.setHumanControls(blue.id, { ...fly(), roll: turning ? 1 : 0, pitch: turning ? 1 : 0, missileType, missile: pickle });
      sim.setHumanControls(red.id, fly());
      sim.step();
    }
    expect(launchedAt).toBeGreaterThanOrEqual(0);
    expect(sim.state.events.find((event) => event.type === "missile-launch")?.detail).toMatch(/R-27R/);
    return red.alive;
  }

  it("guides a semi-active missile while the launcher holds the lock", () => {
    expect(semiActive(false)).toBe(false);
  });

  it("stops guiding a semi-active missile when the launcher turns away", () => {
    expect(semiActive(true)).toBe(true);
  });

  it("hides a target flying across the beam below the radar", () => {
    const jet = createAircraft({ id: "a", team: "red", position: new Vector3(0, 1_000, 10_000), headingDeg: 90 }, "f16c");
    jet.velocity.set(250, 0, 0);
    expect(inNotch(new Vector3(0, 6_000, 0), jet)).toBe(true);
    expect(inNotch(new Vector3(0, 0, 0), jet)).toBe(false);
    jet.velocity.set(0, 0, -250);
    expect(inNotch(new Vector3(0, 6_000, 0), jet)).toBe(false);
  });
});

describe("bomb fall", () => {
  const ground = () => 0;

  it("drops a slick bomb short of a vacuum fall and a retarded one shorter still", () => {
    const at = new Vector3(0, 1_000, 0);
    const velocity = new Vector3(0, 0, 220);
    const vacuum = 220 * Math.sqrt((2 * 1_000) / 9.80665);
    const slick = predictImpact(at, velocity, { kind: "bomb", store: STORES.mk82 }, { ground })!;
    const retarded = predictImpact(at, velocity, { kind: "bomb", store: STORES.mk82se }, { ground })!;
    expect(slick.point.z).toBeLessThan(vacuum);
    expect(slick.point.z).toBeGreaterThan(vacuum * 0.9);
    expect(retarded.point.z).toBeLessThan(slick.point.z * 0.8);
    expect(retarded.timeS).toBeGreaterThan(slick.timeS);
  });

  it("counts down to release and steers onto a target off the track", () => {
    const at = new Vector3(0, 1_500, 0);
    const velocity = new Vector3(0, 0, 230);
    const target = new Vector3(-150, 0, 6_000);
    const solution = solveRelease(at, velocity, { kind: "bomb", store: STORES.mk82 }, target)!;
    const short = predictImpact(at, velocity, { kind: "bomb", store: STORES.mk82 })!;
    expect(solution.alongTrackM).toBeCloseTo(6_000 - short.point.z, 0);
    expect(solution.crossTrackM).toBeCloseTo(150, 0);
    expect(solution.timeToReleaseS).toBeGreaterThan(0);
  });

  it("flies a rocket along its launch line faster than a bomb falls", () => {
    const rocket = STORES.lau68.rocket;
    const at = new Vector3(0, 600, 0);
    const dive = new Vector3(0, -0.34, 0.94).multiplyScalar(220);
    const shot = predictImpact(at, dive.clone().add(dive.clone().setLength(40)), { kind: "rocket", rocket }, { ground })!;
    const bomb = predictImpact(at, dive, { kind: "bomb", store: STORES.mk82 }, { ground })!;
    expect(shot.timeS).toBeLessThan(bomb.timeS);
    expect(Math.abs(shot.point.z - 600 / 0.36)).toBeLessThan(250);
  });
});
