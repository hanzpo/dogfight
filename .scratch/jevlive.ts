import { JevProvider } from "../server/providers/jev";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";
import { buildBriefing } from "../server/prompt";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  for (let i = 0; i < 120 * 15; i += 1) sim.step();
  const obs = observationFor(sim.state, "blue-1", neutralMerge, 3);
  console.log("---- state ----");
  console.log(buildBriefing(obs, false));
  console.log("---- decision ----");
  const provider = new JevProvider();
  const started = Date.now();
  const decision = await provider.decide(obs);
  console.log(`${Date.now() - started} ms`);
  console.log(decision.rationale);
  console.log(JSON.stringify(decision.action));
  console.log(JSON.stringify(decision.distributions, null, 1));
}
main().catch((error) => { console.error(error); process.exit(1); });
