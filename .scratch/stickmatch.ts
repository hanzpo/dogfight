import { JevStickProvider } from "../server/providers/jev-stick";
import { providerAgent, scriptedAgent } from "../server/providers";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import type { AgentObservation } from "../src/sim/telemetry";

class Logged extends JevStickProvider {
  override async decide(observation: AgentObservation, signal?: AbortSignal) {
    const decision = await super.decide(observation, signal);
    const g = observation.relative.gunSolution;
    const r = observation.relative;
    const shoot = decision.distributions?.find((d) => d.question === "fire")?.options
      .find((o) => o.id === "shoot")?.probability ?? 0;
    console.log(
      `t=${observation.simTimeS.toFixed(0).padStart(3)} rng ${r.rangeM.toFixed(0).padStart(5)} ` +
      `miss ${g.predictedMissM.toFixed(0).padStart(5)} | ${decision.rationale} | shoot ${(shoot * 100).toFixed(0)}%`,
    );
    return decision;
  }
}

async function main() {
  const scenario = { ...neutralMerge, maxTime: 40 };
  const sim = new DogfightSimulation(scenario, { decisionIntervalS: Number(process.env["INTERVAL"] ?? 1) });
  sim.attachAgent("blue-1", providerAgent("blue-1", new Logged()));
  sim.attachAgent("red-1", scriptedAgent("energy-fighter", "red-1")!);
  await sim.runHeadless();
  const s = sim.summary();
  console.log(`\nwinner ${s.winnerId ?? "draw"} (${s.reason})`);
  for (const a of s.aircraft) console.log(`  ${a.id}: fired ${a.roundsFired} hits ${a.hitsScored} onTarget ${a.timeOnTargetS.toFixed(1)}s`);
}
main().catch((e) => { console.error(e); process.exit(1); });
