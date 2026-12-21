import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

async function main() {
  const sim = new DogfightSimulation(neutralMerge);
  for (let i = 0; i < 120 * 10; i += 1) sim.step();
  const observation = observationFor(sim.state, "blue-1", neutralMerge, 1);
  const codes: Record<number, number> = {};
  for (let round = 0; round < 4; round += 1) {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        fetch("https://dogfight.hanzpo.com/api/decide", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "jev", observation }),
        }).then(async (r) => ({ status: r.status, body: r.status === 200 ? "" : (await r.text()).slice(0, 200) })),
      ),
    );
    for (const r of results) {
      codes[r.status] = (codes[r.status] ?? 0) + 1;
      if (r.status !== 200) console.log(r.status, r.body);
    }
  }
  console.log(codes);
}
main();
