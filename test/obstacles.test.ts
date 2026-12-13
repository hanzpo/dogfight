import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import { bodyAxes } from "../src/sim/flight-model";
import { BASE, fieldElevation, groundAt, HANGAR } from "../src/sim/airfield";
import { baseLayout, BRIDGES, footing, townBuildings, turbines } from "../src/sim/landmarks";
import { obstacles, solidEntry } from "../src/sim/obstacles";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { baseById, LANDMARKS, toWorld } from "../src/sim/world";

const STRUCK = "Flew into a structure.";
const level = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: false };
const switches = { gear: false, brake: false };

/** Level flight from `from` toward `to`, at the speed of the airborne start. */
function fly(from: Vector3, to: Vector3, seconds?: number) {
  const state = createFreeFlight("f16c", [], { preset: "clean" }, "airborne");
  const jet = state.aircraft[0]!;
  const nose = bodyAxes(jet.orientation).nose.setY(0).normalize();
  const turn = new Quaternion().setFromUnitVectors(nose, to.clone().sub(from).setY(0).normalize());
  jet.orientation.premultiply(turn);
  jet.velocity.applyQuaternion(turn);
  jet.position.copy(from);
  const time = seconds ?? from.distanceTo(to) / jet.velocity.length();
  for (let i = 0; i < time * SORTIE_HZ && !state.finished; i++) stepSortie(state, level, switches);
  return state;
}

function struck(state: SortieState, target: Vector3, within: number) {
  expect(state.finishReason).toBe(STRUCK);
  const jet = state.aircraft[0]!;
  expect(Math.hypot(jet.position.x - target.x, jet.position.z - target.z)).toBeLessThan(within);
}

/** A run in at `height`, from the side where the ground stays well below. */
function runIn(x: number, z: number, y: number, distance = 450) {
  const target = new Vector3(x, y, z);
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    const from = new Vector3(x + Math.cos(a) * distance, y, z + Math.sin(a) * distance);
    let clear = true;
    for (let t = 0; t <= 1 && clear; t += .02) {
      const p = from.clone().lerp(target, t);
      if (p.distanceTo(target) < 40) break;
      clear = groundAt(p.x, p.z) < Math.max(y - 25, 1);
    }
    if (clear) return { from, target };
  }
  throw new Error("no clear run in at " + x + ", " + z);
}

describe("structures on the map", () => {
  it("keeps the per-step query empty away from structures", () => {
    const index = obstacles();
    expect(index.solids.length).toBeGreaterThan(400);
    const out: never[] = [];
    const start = performance.now();
    for (let i = 0; i < 20_000; i++) index.near(-30000 + i, 1000, 5000, -29950 + i, 1100, 5050, out);
    expect(performance.now() - start).toBeLessThan(150);
  });

  it("finds the entry point of a segment in a box and a cylinder", () => {
    const [box] = obstacles().near(BASE.x + HANGAR.x - 1, BASE.height + 5, BASE.z - 1, BASE.x + HANGAR.x + 1, BASE.height + 6, BASE.z + 1, []);
    expect(box).toBeDefined();
    const t = solidEntry(box!, new Vector3(BASE.x, BASE.height + 5, BASE.z), new Vector3(BASE.x + 400, BASE.height + 5, BASE.z));
    expect(t * 400).toBeCloseTo(HANGAR.x - 27.3, 3);
  });

  for (const { mark, layout } of BRIDGES) {
    it("leaves the open span clear under " + mark.name, () => {
      const perpendicular = new Vector3(-layout.across.z, 0, layout.across.x);
      let centre: Vector3, height: number;
      if (layout.arch) {
        centre = new Vector3(mark.x, 0, mark.z);
        const floor = fieldElevation(mark.x, mark.z);
        height = floor + (layout.rib[12]!.y - floor) * .45;
      } else {
        const [p, q] = layout.piers.filter(p => p.ground < 0).slice(0, 2);
        centre = new Vector3((p!.x + q!.x) / 2, 0, (p!.z + q!.z) / 2);
        height = 34;
      }
      centre.y = height;
      const from = centre.clone().addScaledVector(perpendicular, -500);
      const to = centre.clone().addScaledVector(perpendicular, 500);
      for (let t = 0; t <= 1; t += .01) {
        const p = from.clone().lerp(to, t);
        expect(groundAt(p.x, p.z)).toBeLessThan(height - 15);
      }
      const state = fly(from, to);
      expect(state.finished).toBe(false);
      expect(state.aircraft[0]!.position.distanceTo(centre)).toBeGreaterThan(400);
    });
  }

  it("crashes into a bridge deck and a pier", () => {
    const { mark, layout } = BRIDGES.find(b => !b.layout.arch)!;
    const perpendicular = new Vector3(-layout.across.z, 0, layout.across.x);
    const deck = new Vector3(mark.x, layout.deck + .5, mark.z);
    struck(fly(deck.clone().addScaledVector(perpendicular, -400), deck), deck, 30);
    const pier = layout.piers.find(p => p.ground < 0)!;
    const foot = new Vector3(pier.x, 34, pier.z);
    struck(fly(foot.clone().addScaledVector(perpendicular, -400), foot), foot, 30);
  });

  it("crashes into the arch of the canyon bridge", () => {
    const { layout } = BRIDGES.find(b => b.layout.arch)!;
    const rib = layout.rib[6]!;
    const perpendicular = new Vector3(-layout.across.z, 0, layout.across.x);
    const target = new Vector3(rib.x, rib.y, rib.z);
    struck(fly(target.clone().addScaledVector(perpendicular, -400), target), target, 30);
  });

  const single = (kind: string) => LANDMARKS.find(mark => mark.kind === kind)!;

  it("crashes into a mast, the lighthouse, a turbine tower, the platform and a ship", () => {
    const mast = single("mast");
    const lighthouse = single("lighthouse");
    const turbine = turbines(single("windfarm"))[0]!;
    const platform = single("platform");
    const ship = single("ship");
    const targets: [x: number, z: number, y: number, size: number][] = [
      [mast.x, mast.z, footing(mast.x, mast.z, 4) + 100, 12],
      [lighthouse.x, lighthouse.z, footing(lighthouse.x, lighthouse.z, 6) + 22, 15],
      [turbine.x, turbine.z, turbine.y + 50, 12],
      [platform.x, platform.z, 30, 50],
      [ship.x, ship.z, 5, 75],
    ];
    for (const [x, z, y, size] of targets) {
      const { from, target } = runIn(x, z, y);
      struck(fly(from, target), target, size);
    }
  });

  it("crashes into a town building", () => {
    const tallest = townBuildings(single("town")).reduce((a, b) => b.tall > a.tall ? b : a);
    const { from, target } = runIn(tallest.x, tallest.z, tallest.base + tallest.tall * .6, 300);
    struck(fly(from, target), target, 40);
  });

  it("crashes into hangars at the main base and at an outstation", () => {
    const main = new Vector3(BASE.x + HANGAR.x, BASE.height + 7, BASE.z + HANGAR.pitch * 3);
    struck(fly(main.clone().setX(BASE.x - 300), main), main, 40);
    const gull = baseById("gull");
    const spot = baseLayout(gull).hangars[0]!;
    const centre = toWorld(gull, spot.u, spot.v), runway = toWorld(gull, -250, spot.v);
    const target = new Vector3(centre.x, gull.height + 7, centre.z);
    struck(fly(new Vector3(runway.x, gull.height + 7, runway.z), target), target, 40);
  });

  it("lets a jet taxi into an open hangar at the main base", () => {
    const bay = HANGAR.pitch * HANGAR.open[0]!;
    const inside = new Vector3(BASE.x + HANGAR.x, BASE.height + 4, BASE.z + bay);
    const index = obstacles();
    const solids = index.near(inside.x - 30, inside.y - 3, inside.z - 4, inside.x + 30, inside.y + 3, inside.z + 4, []);
    const door = new Vector3(BASE.x + 150, inside.y, inside.z);
    expect(solids.every(solid => solidEntry(solid, door, inside) === Infinity)).toBe(true);
  });
});
