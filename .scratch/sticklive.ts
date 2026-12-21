import { JevStickProvider } from "../server/providers/jev-stick";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  const provider = new JevStickProvider();
  for (let sample = 0; sample < 6; sample += 1) {
    for (let i = 0; i < 120 * 5; i += 1) sim.step();
    const obs = observationFor(sim.state, "blue-1", neutralMerge, sample);
    const started = Date.now();
    const decision = await provider.decide(obs);
    console.log(`${String(Date.now() - started).padStart(4)} ms  ${decision.rationale}`);
  }
  const last = await provider.decide(observationFor(sim.state, "blue-1", neutralMerge, 99));
  console.log(JSON.stringify(last.distributions?.[0], null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
