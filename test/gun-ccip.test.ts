import { Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { surfaceHeight } from "../src/sim/weapons/ballistics";
import { gunImpact, weaponCueMarkup } from "../src/ui/weaponCues";

function dive() {
  const state = createFreeFlight("f16c", [], { preset: "clean" }, "airborne");
  const jet = state.aircraft[0]!;
  const pitch = -20 * Math.PI / 180;
  jet.orientation.copy(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -pitch));
  const nose = new Vector3(0, 0, 1).applyQuaternion(jet.orientation);
  if (nose.y > 0) jet.orientation.copy(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch));
  jet.velocity.copy(new Vector3(0, 0, 1).applyQuaternion(jet.orientation)).multiplyScalar(220);
  jet.position.y = surfaceHeight(jet.position.x, jet.position.z) + 700;
  jet.heightAboveGroundM = 700;
  return { state, jet };
}

it("puts the gun pipper where the rounds meet the ground", () => {
  const { state, jet } = dive();
  const predicted = gunImpact(jet)!;
  expect(predicted.y).toBeCloseTo(surfaceHeight(predicted.x, predicted.z), 0);
  const range = predicted.distanceTo(jet.position);
  expect(range).toBeGreaterThan(900);
  expect(range).toBeLessThan(3_500);

  const idle = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: true };
  const last = new Map<number, Vector3>();
  for (let i = 0; i < 60 && !state.projectiles.length; i++) stepSortie(state, idle, { gear: false, brake: false });
  const first = new Set(state.projectiles.map(shot => shot.id));
  expect(first.size).toBeGreaterThan(0);
  for (let i = 0; i < 1_200 && state.projectiles.some(shot => first.has(shot.id)); i++) {
    for (const shot of state.projectiles) if (first.has(shot.id)) last.set(shot.id, shot.position.clone());
    stepSortie(state, { ...idle, fire: false }, { gear: false, brake: false });
  }
  const landed = [...last.values()][0]!;
  expect(landed.distanceTo(predicted)).toBeLessThan(range * .08);

  const cue = weaponCueMarkup({ state: dive().state, own: dive().jet, project: () => ({ x: .5, y: .6, behind: false }), width: 800, height: 600 });
  expect(cue.markup).toContain("ccip-pipper");
  expect(cue.readout).toMatch(/^GUN \d\.\d$/);
});

it("shows no gun pipper on the ground or when the rounds burn out first", () => {
  const { jet } = dive();
  jet.heightAboveGroundM = 2;
  expect(gunImpact(jet)).toBeUndefined();
  const high = dive().jet;
  high.orientation.identity();
  high.position.y += 6_000;
  high.heightAboveGroundM += 6_000;
  expect(gunImpact(high)).toBeUndefined();
});
