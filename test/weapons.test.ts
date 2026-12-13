import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS, COMBAT_AIRFRAME_IDS } from "../src/sim/airframes";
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
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { BASE } from "../src/sim/airfield";
import { SORTIE_HZ } from "../src/sim/runway";
import { weaponCueMarkup } from "../src/ui/weaponCues";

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
    for (const id of COMBAT_AIRFRAME_IDS) {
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

describe("ground attack", () => {
  function run(mode: "ccip" | "ccrp", heightM: number) {
    const target = { id: 1, x: BASE.x, z: -12_000, kind: "Bullseye" as const, height: 0 };
    const state = createFreeFlight("f16c", [target], { preset: "strike" }, "airborne");
    const s = state.sortie;
    const jet = state.aircraft[0]!;
    const mark = s.vehicles[0]!;
    jet.position.set(mark.x, mark.y + heightM, mark.z + 7_000);
    jet.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    jet.velocity.set(0, 0, -230);
    jet.angularVelocity.set(0, 0, 0);
    s.stores.mode = mode;
    const controls = { ...jet.controls, throttle: 0.8 };
    stepSortie(state, controls, { gear: false, brake: false, selection: 1 });
    if (mode === "ccrp") s.stores.designation = [mark.x, mark.y, mark.z];
    let released = -1;
    for (let i = 0; i < 60 * SORTIE_HZ && mark.cleared === undefined; i++) {
      let fire = mode === "ccrp";
      if (mode === "ccip" && released < 0) {
        const impact = predictImpact(jet.position, jet.velocity, { kind: "bomb", store: STORES.mk82 });
        if (impact && impact.point.z <= mark.z) {
          fire = true;
          released = i;
        }
      }
      stepSortie(state, { ...controls, fire }, { gear: false, brake: false });
    }
    return { state, mark };
  }

  it("destroys a target with a bomb released when the CCIP pipper reaches it", () => {
    const { state, mark } = run("ccip", 1_200);
    expect(state.events.some((event) => event.type === "item-released")).toBe(true);
    expect(mark.cleared).toBeDefined();
  });

  it("releases on its own over a CCRP designation and hits it", () => {
    const { state, mark } = run("ccrp", 1_500);
    expect(state.events.filter((event) => event.type === "item-released")).toHaveLength(1);
    expect(mark.cleared).toBeDefined();
  });

  it("leaves a bomb released too low unarmed", () => {
    const { state, mark } = run("ccip", 25);
    expect(state.events.some((event) => event.detail?.includes("dud"))).toBe(true);
    expect(mark.cleared).toBeUndefined();
  });
});

describe("HUD weapon cues", () => {
  const project = (own: { position: Vector3 }) => (point: Vector3) => {
    const d = point.clone().sub(own.position);
    return { x: 0.5 + d.x / Math.max(1, -d.z), y: 0.5 - d.y / Math.max(1, -d.z), behind: d.z >= 0 };
  };

  function diving() {
    const state = createFreeFlight("f16c", [], { preset: "cas" }, "airborne");
    const jet = state.aircraft[0]!;
    jet.position.set(0, 1_500, 0);
    jet.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    jet.velocity.set(0, -60, -220);
    return { state, jet };
  }

  it("shows a CCIP pipper with a fall line for bombs and without one for rockets", () => {
    const { state, jet } = diving();
    state.sortie.stores.selected = 2;
    const bombs = weaponCueMarkup({ state, own: jet, project: project(jet), width: 800, height: 600 });
    expect(bombs.markup).toContain("ccip-pipper");
    expect(bombs.markup).toContain("fall-line");
    expect(bombs.readout).toMatch(/^CCIP /);
    state.sortie.stores.selected = 1;
    const rockets = weaponCueMarkup({ state, own: jet, project: project(jet), width: 800, height: 600 });
    expect(rockets.markup).toContain("ccip-pipper");
    expect(rockets.markup).not.toContain("fall-line");
  });

  it("draws each aircraft's own bomb sight", () => {
    const sight = (id: "f16c" | "fa18c" | "su27s" | "m2000c") => {
      const state = createFreeFlight(id, [], { preset: "strike" }, "airborne");
      const jet = state.aircraft[0]!;
      jet.position.set(0, 1_500, 0);
      jet.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
      jet.velocity.set(0, -60, -220);
      state.sortie.stores.selected = 1;
      return weaponCueMarkup({ state, own: jet, project: project(jet), width: 800, height: 600 }).markup;
    };
    expect(sight("f16c")).toMatch(/<circle class="ccip-pipper"[^>]* r="5.5"/);
    expect(sight("fa18c")).toMatch(/<path class="ccip-pipper"/);
    expect(sight("fa18c")).toContain("fall-line");
    expect(sight("m2000c")).toMatch(/<path class="ccip-pipper"/);
    expect(sight("su27s")).toMatch(/<circle class="ccip-pipper"[^>]* r="12"/);
    expect(sight("su27s")).not.toContain("fall-line");
  });

  it("holds a bomb sight that falls below the glass at its edge with a delay cue", () => {
    const { state, jet } = diving();
    state.sortie.stores.selected = 2;
    const input = { state, own: jet, project: project(jet), width: 800, height: 600 };
    const open = weaponCueMarkup({ ...input, field: { rx: 4000, ry: 3000 } });
    expect(open.markup).not.toContain("delay-cue");
    const tight = weaponCueMarkup({ ...input, field: { rx: 60, ry: 40 } });
    expect(tight.markup).toContain("delay-cue");
    expect(tight.markup).toContain("ccip-held");
    const at = /class="ccip-pipper" cx="([\d.]+)" cy="([\d.]+)"/.exec(tight.markup)!;
    expect(Math.hypot((Number(at[1]) - 400) / 60, (Number(at[2]) - 300) / 40)).toBeLessThanOrEqual(1);
  });

  it("asks for a designation in CCRP, then shows the steering line and release cue", () => {
    const { state, jet } = diving();
    const stores = state.sortie.stores;
    stores.selected = 2;
    stores.mode = "ccrp";
    expect(weaponCueMarkup({ state, own: jet, project: project(jet), width: 800, height: 600 }).readout).toBe("CCRP DESIG");
    stores.designation = [0, 0, -9_000];
    const cue = weaponCueMarkup({ state, own: jet, project: project(jet), width: 800, height: 600 });
    expect(cue.markup).toContain("target-diamond");
    expect(cue.markup).toContain("steering-line");
    expect(cue.readout).toMatch(/^REL/);
  });

  it("boxes the target the radar holds", () => {
    const sim = new DogfightSimulation({ ...neutralMerge, startSeparationM: 20_000, weapons: "full", airframes: { "blue-1": "f15c", "red-1": "f16c" } });
    const blue = sim.state.aircraft[0]!;
    blue.radar = { targetId: "red-1" };
    const flipped = (point: Vector3) => {
      const d = point.clone().sub(blue.position);
      return { x: 0.5, y: 0.5, behind: d.z <= 0 };
    };
    expect(weaponCueMarkup({ state: sim.state, own: blue, project: flipped, width: 800, height: 600 }).markup).toContain("lock-box");
  });
});
