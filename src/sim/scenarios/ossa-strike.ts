import type { Scenario } from "./types";

export const ossaStrike: Scenario = {
  id: "ossa-strike",
  name: "Ossa Flats strike",
  summary: "Hit the armour parked at Ossa Flats under a red patrol, then come home.",
  kind: "Strike",
  side: "blue",
  start: { base: "corran", position: "runway" },
  offer: { base: "corran" },
  suggested: { aircraft: "f16c", preset: "strike" },
  sides: { corran: "blue", ellis: "neutral", gull: "neutral", skerry: "neutral", ossa: "red", varda: "red", kell: "neutral", tarn: "neutral" },
  ground: [
    {
      id: "ossa-armour", side: "red", units: [
        { kind: "Tank", x: -20276, z: 16432, heading: 160 },
        { kind: "Tank", x: -20245, z: 16516, heading: 160 },
        { kind: "Tank", x: -20215, z: 16601, heading: 160 },
        { kind: "Tank", x: -20184, z: 16685, heading: 160 },
      ],
    },
    {
      id: "ossa-defence", side: "red", units: [
        { kind: "AAA", x: -20191, z: 16433, heading: 250 },
        { kind: "SAM", x: -20119, z: 16630, heading: 250 },
      ],
    },
  ],
  patrols: [
    { id: "ossa-cap", side: "red", airframe: "mig29a", weapons: "fox2", x: -20300, z: 16600, height: 2500 },
  ],
  objectives: [
    { kind: "destroy", label: "Destroy the parked armour", units: ["ossa-armour"] },
    { kind: "land", label: "Land and stop at Corran", base: "corran" },
  ],
  timeLimit: 600,
  score: "time",
  end: "Armour destroyed and home at Corran.",
};
