import { JevProvider } from "../server/providers/jev";
import { scriptedAgent } from "../server/providers";
import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  sim.attachAgent("blue-1", scriptedAgent("energy-fighter", "blue-1")!);
  sim.attachAgent("red-1", scriptedAgent("basic-pursuit", "red-1")!);
  const provider = new JevProvider();
  const samples: Array<{ t: number; g: number; p: number; m: string; cG: number; cM: number }> = [];
  for (let sample = 0; sample < 14; sample += 1) {
    for (let i = 0; i < 120 * 4; i += 1) sim.step();
    const obs = observationFor(sim.state, "blue-1", neutralMerge, sample);
    provider.reset();
    const decision = await provider.decide(obs);
    const action = decision.action as { maneuver: string; targetG: number; throttleFraction?: number };
    samples.push({
      t: sim.state.time,
      g: action.targetG,
      p: action.throttleFraction ?? -1,
      m: action.maneuver,
      cG: decision.distributions!.find((d) => d.question === "commitment")!.confidence ?? 0,
      cM: decision.distributions!.find((d) => d.question === "manoeuvre")!.confidence ?? 0,
    });
  }
  for (const s of samples) {
    console.log(`t=${s.t.toFixed(0).padStart(3)}s  ${s.m.padEnd(18)} ${s.g.toFixed(1)}g  ${(s.p * 100).toFixed(0).padStart(3)}%  conf m=${s.cM.toFixed(2)} g=${s.cG.toFixed(2)}`);
  }
  const gs = samples.map((s) => s.g);
  const ps = samples.map((s) => s.p);
  const spread = (xs: number[]) => `${Math.min(...xs).toFixed(2)}..${Math.max(...xs).toFixed(2)} mean ${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)}`;
  console.log(`g   ${spread(gs)}`);
  console.log(`pwr ${spread(ps)}`);
  console.log(`manoeuvres: ${[...new Set(samples.map((s) => s.m))].join(", ")}`);
}
main().catch((error) => { console.error(error); process.exit(1); });
