import { JevProvider } from "../server/providers/jev";
import { providerAgent, scriptedAgent } from "../server/providers";
import { neutralMerge, scenarioSet } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";

async function run(intervalS: number, matches: number) {
  let wins = 0;
  let hits = 0;
  let fired = 0;
  let onTarget = 0;
  let worstStep = 0;
  let flips = 0;
  let seconds = 0;

  for (const base of scenarioSet(matches, { ...neutralMerge, maxTime: 100 })) {
    const sim = new DogfightSimulation(base, { decisionIntervalS: intervalS });
    sim.attachAgent("blue-1", providerAgent("blue-1", new JevProvider()));
    sim.attachAgent("red-1", scriptedAgent("energy-fighter", "red-1")!);
    let previous = { pitch: 0, roll: 0, yaw: 0 };
    let ticks = 0;
    await sim.runHeadless((state) => {
      const blue = state.aircraft.find((a) => a.id === "blue-1")!;
      const now = blue.controls;
      if (ticks > 0) {
        worstStep = Math.max(worstStep, Math.abs(now.roll - previous.roll), Math.abs(now.pitch - previous.pitch));
        if (Math.sign(now.roll) !== Math.sign(previous.roll) && Math.abs(now.roll) > 0.15) flips += 1;
      }
      previous = { pitch: now.pitch, roll: now.roll, yaw: now.yaw };
      ticks += 1;
    });
    const stats = sim.agentStats()["blue-1"]!;
    if (stats.failures) console.log(`   (${stats.failures} failed decisions of ${stats.decisions + stats.failures}, ${stats.averageLatencyMs.toFixed(0)} ms avg)`);
    const s = sim.summary();
    const blue = s.aircraft.find((a) => a.id === "blue-1")!;
    if (s.winnerId === "blue-1") wins += 1;
    hits += blue.hitsScored;
    fired += blue.roundsFired;
    onTarget += blue.timeOnTargetS;
    seconds += s.durationS;
  }

  console.log(
    `tac ${intervalS.toFixed(2)}s  ${wins}W-${matches - wins}L  ` +
      `hits ${String(hits).padStart(2)}/${String(fired).padStart(4)} (${fired ? ((hits / fired) * 100).toFixed(1) : "0.0"}%)  ` +
      `on-target ${onTarget.toFixed(1)}s  | flips/min ${((flips / seconds) * 60).toFixed(1)}  worst step ${worstStep.toFixed(2)}`,
  );
}

run(Number(process.argv[2]), Number(process.argv[3] ?? 4)).catch((e) => { console.error(e); process.exit(1); });
