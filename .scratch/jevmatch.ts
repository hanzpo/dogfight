import { JevProvider } from "../server/providers/jev";
import { providerAgent, scriptedAgent } from "../server/providers";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import type { AgentObservation } from "../src/sim/telemetry";

/** Wraps Jev so each decision can be printed beside the picture it answered. */
class Logged extends JevProvider {
  override async decide(observation: AgentObservation, signal?: AbortSignal) {
    const decision = await super.decide(observation, signal);
    const a = decision.action as { maneuver?: string; targetG?: number; throttleFraction?: number; fire?: boolean };
    const g = observation.relative.gunSolution;
    const r = observation.relative;
    const fire = decision.distributions?.find((d) => d.question === "fire")?.options
      .find((o) => o.id === "shoot")?.probability ?? 0;
    console.log(
      `t=${observation.simTimeS.toFixed(0).padStart(3)} ` +
      `rng ${r.rangeM.toFixed(0).padStart(5)} aot ${r.angleOffTailDeg.toFixed(0).padStart(4)} ` +
      `ata ${r.antennaTrainAngleDeg.toFixed(0).padStart(4)} ` +
      `miss ${g.predictedMissM.toFixed(0).padStart(5)} ` +
      `| ${(a.maneuver ?? "?").padEnd(17)} ${a.targetG?.toFixed(1)}g ${((a.throttleFraction ?? 0) * 100).toFixed(0).padStart(3)}% ` +
      `shoot ${(fire * 100).toFixed(0).padStart(3)}%${a.fire ? " FIRE" : ""}`,
    );
    return decision;
  }
}

async function main() {
  const scenario = { ...neutralMerge, maxTime: 90 };
  const sim = new DogfightSimulation(scenario, { decisionIntervalS: 1 });
  sim.attachAgent("blue-1", providerAgent("blue-1", new Logged()));
  sim.attachAgent("red-1", scriptedAgent("energy-fighter", "red-1")!);
  await sim.runHeadless();
  const summary = sim.summary();
  console.log(`\nwinner ${summary.winnerId ?? "draw"} (${summary.reason}) after ${summary.durationS.toFixed(0)}s`);
  console.log(JSON.stringify(summary.agents, null, 1).slice(0, 1400));
}
main().catch((e) => { console.error(e); process.exit(1); });
