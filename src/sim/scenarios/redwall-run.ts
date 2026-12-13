import type { Scenario } from "./types";

export const redwallRun: Scenario = {
  id: "redwall-run",
  name: "Redwall run",
  summary: "Ten rings up Redwall Canyon, through the gate, against the clock.",
  kind: "Time trial",
  side: "blue",
  start: { base: "ellis", position: "airborne" },
  offer: { ring: { x: 18644, z: 24000, height: 150, heading: 206 } },
  suggested: { aircraft: "f16c", preset: "clean" },
  sides: { corran: "neutral", ellis: "blue", gull: "neutral", skerry: "neutral", ossa: "neutral", varda: "neutral", kell: "neutral", tarn: "neutral" },
  objectives: [
    {
      kind: "gates", label: "Fly the canyon rings", gates: [
        { x: 18042, z: 25206, height: 140 },
        { x: 17250, z: 26789, height: 140 },
        { x: 15974, z: 28084, height: 140 },
        { x: 14365, z: 29068, height: 140 },
        { x: 13285, z: 30048, height: 140 },
        { x: 12423, z: 31235, height: 140 },
        { x: 11110, z: 31858, height: 140 },
        { x: 9853, z: 31379, height: 140 },
        { x: 8544, z: 31639, height: 140 },
        { x: 7294, z: 32299, height: 140 },
      ],
    },
  ],
  timeLimit: 300,
  score: "time",
  end: "Out of the canyon. Clean run.",
};
