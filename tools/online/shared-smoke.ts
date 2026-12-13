// Two scripted players share a free flight through a real server.
//
//   npm run check:together                                  # against `npm run dev:online`
//   npm run check:together -- https://dogfight.hanzpo.com   # against a deployment
//
// It makes a room, joins it twice, flies both jets for five seconds, and
// checks each saw the other's flight, the clock agreed, combat switched
// only for the creator, and a hit reached its target. Exits non-zero if
// anything is off.

import { Vector3 } from "three";
import type { SharedServerMessage } from "../../src/net/shared/protocol";
import { SharedFlight } from "../../src/net/shared/session";
import { FLIGHT_DT } from "../../src/sim/config";
import { createFreeFlight, stepSortie } from "../../src/sim/sortie";

const base = process.argv[2] ?? "http://localhost:8788";
const FLY_MS = 5_000;

const { code } = (await (await fetch(`${base}/api/online/shared/rooms`, { method: "POST" })).json()) as { code: string };

function connect(name: string, airframe: string) {
  const query = new URLSearchParams({ name, airframe, base: "main", session: `smoke-${name}-${code}` });
  const ws = new WebSocket(`${base.replace(/^http/, "ws")}/api/online/shared/rooms/${code}/socket?${query}`);
  const seen = { states: 0, hits: 0, rosters: 0 };
  const flight = new SharedFlight((message) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  });
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as SharedServerMessage;
    if (message.type === "state") seen.states += 1;
    if (message.type === "hit") seen.hits += 1;
    if (message.type === "roster") seen.rosters += 1;
    flight.receive(message, performance.now());
  });
  const opened = new Promise<void>((resolve, reject) => {
    ws.addEventListener("open", () => resolve());
    ws.addEventListener("error", () => reject(new Error(`${name} could not connect.`)));
  });
  return { ws, flight, seen, opened, name, airframe };
}

async function until(test: () => boolean, what: string, ms = 10_000): Promise<void> {
  const started = performance.now();
  while (!test()) {
    if (performance.now() - started > ms) throw new Error(`Timed out waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const alpha = connect("Alpha", "f16c");
const bravo = connect("Bravo", "fa18c");
await Promise.all([alpha.opened, bravo.opened]);
await until(() => alpha.flight.roster.length === 2 && bravo.flight.roster.length === 2, "both in the roster");

for (const player of [alpha, bravo]) {
  player.ws.send(JSON.stringify({ type: "profile", name: player.name, airframe: player.airframe, base: "main", flying: true }));
}
bravo.flight.setCombat(true);
await new Promise((resolve) => setTimeout(resolve, 300));
if (alpha.flight.combat) throw new Error("Combat switched by someone who did not make the room.");
alpha.flight.setCombat(true);
await until(() => bravo.flight.combat, "combat on");

const flights = [alpha, bravo].map((player) => {
  const state = createFreeFlight(player.airframe === "fa18c" ? "fa18c" : "f16c", [], undefined, "airborne");
  player.flight.spawn(state, performance.now());
  return { player, state, accumulator: 0 };
});
const started = performance.now();
let last = started;
const level = { pitch: 0, roll: 0, yaw: 0, throttle: 0.85, fire: false };
const timer = setInterval(() => {
  const now = performance.now();
  for (const flight of flights) {
    flight.accumulator += (now - last) / 1000;
    while (flight.accumulator >= FLIGHT_DT) {
      flight.player.flight.beforeTick(flight.state);
      stepSortie(flight.state, level, { gear: false, brake: false });
      flight.player.flight.afterTick(flight.state);
      flight.accumulator -= FLIGHT_DT;
    }
    flight.player.flight.frame(now, flight.state, flight.accumulator, false);
  }
  last = now;
}, 16);

await new Promise((resolve) => setTimeout(resolve, FLY_MS));
alpha.ws.send(JSON.stringify({ type: "hit", to: bravo.flight.you, hit: { k: "gun", part: "tail", energy: 10_000, roll: 0.5 } }));
await until(() => bravo.seen.hits > 0, "the hit");
clearInterval(timer);

const skew = Math.abs(alpha.flight.clock.now(performance.now()) - bravo.flight.clock.now(performance.now()));
const shown = alpha.flight.remotes.get(bravo.flight.you!)!;
const gap = new Vector3().fromArray(bravo.flight.ownState(flights[1]!.state).p).distanceTo(shown.pose.position);
console.log(`room ${code}: Alpha heard ${alpha.seen.states} states, Bravo ${bravo.seen.states}; clocks ${skew.toFixed(0)} ms apart; Bravo drawn ${gap.toFixed(0)} m from where Bravo is`);
for (const player of [alpha, bravo]) player.ws.close();

const problems = [
  alpha.seen.states < (FLY_MS / 50) * 0.6 && "Alpha heard too few states",
  bravo.seen.states < (FLY_MS / 50) * 0.6 && "Bravo heard too few states",
  skew > 50 && "the clocks disagree",
  gap > 200 && "Bravo is drawn far from where Bravo is",
].filter(Boolean);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("ok");
process.exit(0);
