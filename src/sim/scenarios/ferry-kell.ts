import type { Scenario } from "./types";

export const ferryKell: Scenario = {
  id: "ferry-kell",
  name: "Ferry to Kell Road",
  summary: "Low on fuel. Refuel on an apron on the way, then land at Kell Road.",
  kind: "Ferry",
  side: "blue",
  start: { base: "ellis", position: "runway" },
  offer: { base: "ellis" },
  suggested: { aircraft: "f16c", preset: "clean" },
  fuel: 0.08,
  sides: { corran: "blue", ellis: "blue", gull: "neutral", skerry: "blue", ossa: "neutral", varda: "neutral", kell: "blue", tarn: "neutral" },
  objectives: [
    { kind: "refuel", label: "Stop on an apron to refuel" },
    { kind: "land", label: "Land and stop at Kell Road", base: "kell" },
  ],
  timeLimit: 720,
  score: "time",
  end: "Delivered to Kell Road.",
};
