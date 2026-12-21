import { JevProvider } from "../server/providers/jev";
import { JevStickProvider } from "../server/providers/jev-stick";
import { providerAgent, scriptedAgent } from "../server/providers";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import type { ModelProvider } from "../server/providers/types";

/**
 * How violently the controls move, sampled every tick.
 *
 * `flips` counts how often the roll command changes sign, which is what a
 * sudden bank one way and then the other looks like from outside. `step` is the
 * largest single-tick jump in any axis: a real pilot's hand cannot teleport, so
 * anything near 1 is a discontinuity rather than a manoeuvre.
 */
async function measure(name: string, make: () => ModelProvider, intervalS: number, seconds = 90) {
  const scenario = { ...neutralMerge, maxTime: seconds };
  const sim = new DogfightSimulation(scenario, { decisionIntervalS: intervalS });
  sim.attachAgent("blue-1", providerAgent("blue-1", make()));
  sim.attachAgent("red-1", scriptedAgent("energy-fighter", "red-1")!);

  let previous = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
  let flips = 0;
  let biggestStep = 0;
  let totalMotion = 0;
  let ticks = 0;
  await sim.runHeadless((state) => {
    const blue = state.aircraft.find((a) => a.id === "blue-1");
    if (!blue) return;
    const now = blue.controls;
    const step = Math.max(
      Math.abs(now.pitch - previous.pitch),
      Math.abs(now.roll - previous.roll),
      Math.abs(now.yaw - previous.yaw),
    );
    if (ticks > 0) {
      biggestStep = Math.max(biggestStep, step);
      totalMotion += step;
      if (Math.sign(now.roll) !== Math.sign(previous.roll) && Math.abs(now.roll) > 0.15) flips += 1;
    }
    previous = { ...now };
    ticks += 1;
  });

  const s = sim.summary();
  const blue = s.aircraft.find((a) => a.id === "blue-1")!;
  console.log(
    `${name.padEnd(28)} flips/min ${((flips / seconds) * 60).toFixed(1).padStart(5)}  ` +
      `worst step ${biggestStep.toFixed(2)}  motion/s ${((totalMotion / seconds)).toFixed(2).padStart(5)}  ` +
      `| ${s.winnerId === "blue-1" ? "WIN " : s.winnerId ? "loss" : "draw"} on-target ${blue.timeOnTargetS.toFixed(1)}s hits ${blue.hitsScored}`,
  );
}

async function main() {
  const which = process.argv[2] ?? "all";
  if (which === "all" || which === "tactical") {
    await measure("manoeuvres, 1.0 s", () => new JevProvider(), 1);
  }
  if (which === "all" || which === "stick") {
    await measure("stick, 1.0 s", () => new JevStickProvider(), 1);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
