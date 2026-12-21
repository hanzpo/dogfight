import { SCRIPTED_INFO } from "../src/agents/agent";
import { SqliteStore, competitorFor } from "../server/store";

function summary(winnerId: string | undefined) {
  return {
    scenarioId: "s", seed: 1, durationS: 60, winnerId, reason: "opponent destroyed",
    aircraft: [
      { id: "blue-1", team: "blue", alive: winnerId === "blue-1", health: 1, hitsTaken: 0, hitsScored: 4, roundsFired: 100, ammoRemaining: 411, fuelRemainingKg: 900, timeOnTargetS: 2, timeInControlZoneS: 10 },
      { id: "red-1", team: "red", alive: winnerId === "red-1", health: 0, hitsTaken: 4, hitsScored: 0, roundsFired: 20, ammoRemaining: 491, fuelRemainingKg: 900, timeOnTargetS: 0, timeInControlZoneS: 1 },
    ],
    agents: {
      "blue-1": { decisions: 60, failures: 0, timeouts: 0, averageLatencyMs: 1, maxLatencyMs: 2, costUsd: 0, inputTokens: 0, outputTokens: 0 },
      "red-1": { decisions: 60, failures: 0, timeouts: 0, averageLatencyMs: 1, maxLatencyMs: 2, costUsd: 0, inputTokens: 0, outputTokens: 0 },
    },
  };
}

async function main() {
  const store = new SqliteStore(":memory:");
  const jev = competitorFor(SCRIPTED_INFO("jev"));
  // Self-play: the same competitor on both sides, which is how the merge was
  // checked for fairness in the first place.
  for (let match = 0; match < 6; match += 1) {
    await store.recordMatch({
      id: `self-${match}`,
      summary: summary(match % 2 ? "red-1" : "blue-1"),
      competitors: { "blue-1": jev, "red-1": jev },
      origin: "headless",
      verified: true,
    });
  }
  const board = await store.leaderboard(["scripted"]);
  for (const row of board) {
    console.log(`${row.name}: rating ${row.rating.toFixed(1)} ${row.wins}W-${row.losses}L-${row.draws}D matches ${row.matches} fired ${row.roundsFired}`);
  }
  console.log("rows:", board.length);
  store.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
