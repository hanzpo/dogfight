import { describe, expect, it } from "vitest";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { groundAt } from "../src/sim/airfield";
import { DAM_WORKS } from "../src/sim/landmarks";
import { DAM } from "../src/sim/landforms";
import { obstacles, solidEntry } from "../src/sim/obstacles";
import { TERRAIN_GRID_STEP_M as STEP } from "../src/sim/terrain";
import { damGeometry } from "../src/viewer/dam";

const mesh = new Mesh(damGeometry(), new MeshBasicMaterial());
const ray = new Raycaster();
const down = new Vector3(0, -1, 0);

/** The first drawn surface straight down from high above. */
function drawn(x: number, z: number) {
  ray.set(new Vector3(x, 600, z), down);
  return ray.intersectObject(mesh, false)[0]?.point.y;
}

/** What the aircraft hits: the ground or the water, or a solid standing above them. */
function solid(x: number, z: number) {
  const top = new Vector3(x, 600, z), bottom = new Vector3(x, -50, z);
  let y = groundAt(x, z);
  for (const s of obstacles().near(x - .1, -50, z - .1, x + .1, 600, z + .1, [])) {
    const t = solidEntry(s, top, bottom);
    if (t <= 1) y = Math.max(y, 600 - 650 * t);
  }
  return y;
}

describe("Ashwater Dam", () => {
  it("draws the downstream face on the collision surface, with no gap", () => {
    const { spillway } = DAM_WORKS;
    let checked = 0;
    for (let z = DAM.z0 + 3; z < DAM.z1 - 3; z += 37) {
      if (Math.abs(z - spillway.z0) < 3 || Math.abs(z - spillway.z1) < 3) continue;
      for (let x = DAM.x - STEP + 2; x < DAM.x - 10; x += 23) {
        const face = drawn(x, z);
        expect(face, `face at ${x}, ${z}`).toBeDefined();
        const y = Math.max(face!, groundAt(x, z)), ground = solid(x, z);
        expect(y, `gap at ${x}, ${z}`).toBeGreaterThanOrEqual(ground);
        expect(y - ground, `lift at ${x}, ${z}`).toBeLessThan(1.2);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(400);
  });

  it("draws every solid of the crest, the spillway and the intake tower", () => {
    const [z0, z1] = DAM_WORKS.ends;
    let checked = 0;
    for (let z = z0 + .5; z < z1; z += 11.3) {
      for (let x = DAM.x - 9; x < DAM.x + 80; x += 1.7) {
        const y = Math.max(drawn(x, z) ?? -Infinity, groundAt(x, z));
        expect(y, `gap at ${x}, ${z}`).toBeGreaterThanOrEqual(solid(x, z) - .05);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5000);
  });

  it("holds the lake well above the river", () => {
    const lake = DAM.x + 200, river = DAM.x - STEP - 200;
    expect(DAM.surface).toBeGreaterThan(DAM_WORKS.road - 6);
    expect(DAM.surface).toBeLessThan(DAM_WORKS.road);
    expect(groundAt(lake, -9450)).toBeLessThan(DAM.surface - 20);
    expect(groundAt(river, -9450)).toBe(0);
  });

  it("buries both ends of the crest in the valley walls", () => {
    for (const z of DAM_WORKS.ends) {
      for (const dx of [DAM_WORKS.crest.x0, DAM_WORKS.crest.x1]) {
        expect(groundAt(DAM.x + dx, z)).toBeGreaterThan(DAM_WORKS.road);
      }
    }
  });
});
