import type { Scenario } from "./types";

export const kellColumn: Scenario = {
  id: "kell-column",
  name: "Kell Road column",
  summary: "Stop six vehicles on the highway before they reach the strip.",
  kind: "Ground attack",
  side: "blue",
  start: { base: "kell", position: "runway" },
  offer: { base: "kell" },
  suggested: { aircraft: "f16c", preset: "cas" },
  sides: { corran: "neutral", ellis: "neutral", gull: "neutral", skerry: "neutral", ossa: "neutral", varda: "neutral", kell: "blue", tarn: "red" },
  columns: [
    {
      id: "kell-column", side: "red", kinds: ["AAA", "Tank", "Tank", "SAM", "Tank", "Tank"],
      from: [-13605, -23858], to: [-19201, -23663], speed: 12, spacing: 45,
      arrival: "The column reached Kell Road.",
    },
  ],
  objectives: [
    { kind: "destroy", label: "Stop the column", units: ["kell-column"] },
  ],
  score: "time",
  end: "The column is stopped short of the strip.",
};
