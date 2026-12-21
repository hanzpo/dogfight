import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  const outcomes: Record<string, number> = {};
  for (let round = 0; round < 40; round += 1) {
    for (let i = 0; i < 120 * 2; i += 1) sim.step();
    const observation = observationFor(sim.state, "blue-1", neutralMerge, round);
    const replies = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const response = await fetch("https://dogfight.hanzpo.com/api/decide", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "jev", observation }),
        });
        if (response.ok) return "ok";
        return `${response.status}: ${((await response.json()) as { error?: string }).error ?? ""}`.slice(0, 90);
      }),
    );
    for (const reply of replies) outcomes[reply] = (outcomes[reply] ?? 0) + 1;
  }
  console.log(outcomes);
}
main();
