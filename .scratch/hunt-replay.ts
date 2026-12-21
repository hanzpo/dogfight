import { ReplayRecorder } from "../src/sim/replay";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { scriptedAgent } from "../server/providers";

function nonFinite(value: unknown, path: string, found: string[]): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) found.push(`${path} = ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((entry, index) => nonFinite(entry, `${path}[${index}]`, found));
  } else if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) nonFinite(entry, `${path}.${key}`, found);
  }
}

async function main() {
  const scenario = { ...neutralMerge, maxTime: 40 };
  const sim = new DogfightSimulation(scenario, { decisionIntervalS: 1 });
  const blue = scriptedAgent("energy-fighter", "blue-1")!;
  const red = scriptedAgent("basic-pursuit", "red-1")!;
  sim.attachAgent("blue-1", blue);
  sim.attachAgent("red-1", red);
  const recorder = new ReplayRecorder(scenario, { "blue-1": blue.info, "red-1": red.info });
  await sim.runHeadless((state) => recorder.capture(state));
  recorder.finish(sim.decisions, sim.summary());

  const json = recorder.toJSON();
  const found: string[] = [];
  nonFinite(JSON.parse(json), "replay", found);
  console.log("non-finite in replay:", found.length ? found.slice(0, 8) : "none");

  const reparsed = JSON.parse(json);
  console.log("round-trips identically:", JSON.stringify(reparsed) === json);
  console.log("frames:", reparsed.frames?.length, "decisions:", reparsed.decisions?.length);
  console.log("size:", (json.length / 1024).toFixed(0), "KiB");
}
main().catch((e) => { console.error(e); process.exit(1); });
