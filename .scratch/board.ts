import { createStore } from "../server/store";
async function main() {
  const store = createStore();
  for (const row of await store.leaderboard(["model", "scripted", "human"])) {
    console.log(
      `${row.name.padEnd(18)} ${row.wins}W-${row.losses}L  fired ${String(row.roundsFired).padStart(5)} hits ${String(row.hitsScored).padStart(3)} onTarget ${row.timeOnTargetS.toFixed(1)}s`,
    );
  }
  store.close();
}
main();
