import { neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { observationFor } from "../src/sim/telemetry";

function nonFinite(value: unknown, path: string, out: string[]): void {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) out.push(`${path} = ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => nonFinite(entry, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) nonFinite(entry, `${path}.${key}`, out);
  }
}

const sim = new DogfightSimulation(neutralMerge);
const found = new Set<string>();
for (let tick = 0; tick < 120 * 120; tick += 1) {
  // A human who never touches anything: stick centred, throttle closed.
  sim.setHumanControls("blue-1", { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false });
  sim.step();
  if (tick % 30) continue;
  for (const id of ["blue-1", "red-1"]) {
    const out: string[] = [];
    nonFinite(observationFor(sim.state, id, neutralMerge, tick), `obs(${id})`, out);
    for (const entry of out) found.add(`t=${sim.state.time.toFixed(0)}s ${entry}`);
  }
}
console.log(found.size ? [...found].slice(0, 20).join("\n") : "all finite");
