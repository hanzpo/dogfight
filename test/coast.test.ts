import { expect, it } from "vitest";
import { DogfightSimulation } from "../src/sim/simulation";
import { neutralMerge } from "../src/sim/scenario";
import { bodyAxes } from "../src/sim/flight-model";
import { snapshotFromMatch } from "../src/viewer";

it("keeps the winner flying after the result without changing it", () => {
  const sim = new DogfightSimulation(neutralMerge);
  const [own, bandit] = sim.state.aircraft;
  bandit!.position.copy(own!.position).addScaledVector(bodyAxes(own!.orientation).nose, 350);
  bandit!.orientation.copy(own!.orientation);
  bandit!.velocity.copy(own!.velocity);
  const controls = { pitch: 0, roll: 0, yaw: 0, throttle: .7, fire: true };
  for (let i = 0; i < 400 && !sim.state.finished; i++) {
    sim.setHumanControls("blue-1", controls);
    sim.step();
  }
  expect(sim.state.finished).toBe(true);
  const { winnerId, finishReason, time } = sim.state;
  const start = own!.position.clone();
  expect(sim.step().time).toBe(time);
  for (let i = 0; i < 240; i++) {
    sim.setHumanControls("blue-1", { ...controls, fire: false });
    sim.coast();
  }
  expect(sim.state.time).toBeGreaterThan(time + 1.9);
  expect(own!.position.distanceTo(start)).toBeGreaterThan(300);
  expect(own!.alive).toBe(true);
  expect(sim.state).toMatchObject({ finished: true, winnerId, finishReason });
  expect(snapshotFromMatch(sim.state).time).toBe(sim.state.time);
});
