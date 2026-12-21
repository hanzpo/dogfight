import { neutralMerge, scenarioSet } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";
import { terrainHeight } from "../src/sim/terrain";
import { scriptedAgent } from "../server/providers";

const problems = new Map<string, number>();
const note = (what: string) => problems.set(what, (problems.get(what) ?? 0) + 1);

function checkFinite(value: unknown, path: string): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) note(`non-finite ${path}`);
  } else if (Array.isArray(value)) {
    value.forEach((entry, index) => checkFinite(entry, `${path}[]`));
  } else if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) checkFinite(entry, `${path}.${key}`);
  }
}

async function main() {
  const pairs = [
    ["energy-fighter", "basic-pursuit"],
    ["basic-pursuit", "energy-fighter"],
    ["energy-fighter", "energy-fighter"],
    ["basic-pursuit", "basic-pursuit"],
  ] as const;

  let matches = 0;
  for (const scenario of scenarioSet(6, { ...neutralMerge, maxTime: 180 })) {
    for (const [blueKind, redKind] of pairs) {
      const sim = new DogfightSimulation(scenario, { decisionIntervalS: 1 });
      sim.attachAgent("blue-1", scriptedAgent(blueKind, "blue-1")!);
      sim.attachAgent("red-1", scriptedAgent(redKind, "red-1")!);
      await sim.runHeadless();
      matches += 1;

      const state = sim.state;
      for (const aircraft of state.aircraft) {
        checkFinite(aircraft.position.toArray(), "position");
        checkFinite(aircraft.velocity.toArray(), "velocity");
        checkFinite([aircraft.loadFactor, aircraft.aoaRad, aircraft.massKg], "derived");
        const ground = terrainHeight(aircraft.position.x, aircraft.position.z);
        if (aircraft.alive && aircraft.position.y < ground - 1) note("live aircraft below the ground");
        if (aircraft.massKg <= 0) note("non-positive mass");
        if (aircraft.engine.fuelKg < -1) note("negative fuel");
        if (aircraft.ammo < 0) note("negative ammunition");
      }
      checkFinite(observationFor(state, "blue-1", scenario, 0), "observation");

      const summary = sim.summary();
      if (!state.finished) note("match did not finish");
      if (!summary.reason) note("finished with no reason");
      if (summary.winnerId && !state.aircraft.some((a) => a.id === summary.winnerId)) note("winner is not an aircraft");
      if (summary.durationS > scenario.maxTime + 1) note("ran past the time limit");
      for (const entry of summary.aircraft) {
        if (entry.hitsScored > entry.roundsFired) note("more hits than rounds fired");
        if (entry.ammoRemaining < 0) note("negative ammunition in the summary");
      }
    }
  }
  console.log(`${matches} matches`);
  console.log(problems.size ? [...problems].map(([k, n]) => `${n}x ${k}`).join("\n") : "no invariant broken");
}
main().catch((e) => { console.error(e); process.exit(1); });
