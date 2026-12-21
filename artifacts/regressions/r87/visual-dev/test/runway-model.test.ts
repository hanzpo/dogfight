import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  advanceGear, gearExtension, GEAR_TICKS, contactPhase, recovered, SORTIE_HZ, type Phase,
} from "../src/sim/runway";
import { createUndercarriage } from "../src/sim/landing-gear";

const bits = [false, true];
const phases: Phase[] = ["departure", "flight", "rollout"];

// Flight, departure and rollout are observations. No throttle, speed, pitch
// or button is allowed to nominate a phase.
it("derives flight only from contact and cannot award recovery on the initial roll", () => {
  for (const phase of phases) {
    assert.equal(contactPhase(phase, false), "flight");
    assert.equal(contactPhase(phase, true), phase === "departure" ? "departure" : "rollout");
    for (const speed of [0, .099, .1, 50]) for (const clear of bits) for (const onStrip of bits) {
      assert.equal(recovered(phase, onStrip, speed, clear), phase === "rollout" && speed < .1 && clear && onStrip);
    }
  }
});

it("checks every gear position, direction, switch input and phase", () => {
  assert.equal(GEAR_TICKS, 204);
  assert.equal(GEAR_TICKS / SORTIE_HZ, 1.7);
  for (let ticks = 0; ticks <= GEAR_TICKS; ticks++) {
    for (const down of bits) for (const toggle of bits) for (const phase of phases) {
      const gear = { gearDown: down, gearTicks: ticks };
      advanceGear(gear, phase, toggle);
      const extending = phase === "flight" && toggle ? !down : down;
      const endpoint: number = extending ? GEAR_TICKS : 0;
      const distance = Math.abs(ticks - endpoint);
      assert.equal(gear.gearDown, extending);
      assert.equal(Math.abs(gear.gearTicks - endpoint), Math.max(distance - 1, 0));
      assert(gearExtension(gear) >= 0 && gearExtension(gear) <= 1);
      assert(Number.isInteger(gear.gearTicks));
    }
  }
});

// Exhaust the discrete graph until no new configurations are reachable.
// Either contact or separation is possible at any tick. Surface contact
// with unlocked gear is terminal, checked separately in the dynamics tests.
it("every reachable nonterminal ground state has fully extended gear", () => {
  type Node = { phase: Phase; gearTicks: number; gearDown: boolean };
  const seen = new Set<string>();
  const pending: Node[] = [{ phase: "departure", ...createUndercarriage() }];
  while (pending.length) {
    const node = pending.pop()!;
    const key = [node.phase, node.gearTicks, node.gearDown].join("/");
    if (seen.has(key)) continue;
    seen.add(key);
    assert(seen.size <= phases.length * 2 * (GEAR_TICKS + 1));
    if (node.phase !== "flight") assert(node.gearDown && node.gearTicks === GEAR_TICKS, key);
    for (const toggle of bits) for (const loaded of bits) {
      const gear = { gearTicks: node.gearTicks, gearDown: node.gearDown };
      advanceGear(gear, node.phase, toggle);
      if (loaded && gear.gearTicks !== GEAR_TICKS) continue;
      pending.push({ phase: contactPhase(node.phase, loaded), ...gear });
    }
  }
  assert.equal(seen.size, 2 + GEAR_TICKS * 2);
  assert(seen.has("flight/0/false"));
  assert(seen.has("rollout/204/true"));
});

