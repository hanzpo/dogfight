import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  for (let i = 0; i < 120 * 10; i += 1) sim.step();
  const observation = observationFor(sim.state, "blue-1", neutralMerge, 1);
  const response = await fetch("https://dogfight.hanzpo.com/api/decide", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "jev", observation }),
  });
  console.log(response.status, (await response.text()).slice(0, 600));
}
main();
