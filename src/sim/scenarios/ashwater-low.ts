import type { Scenario } from "./types";

export const ashwaterLow: Scenario = {
  id: "ashwater-low",
  name: "Ashwater low level",
  summary: "Up the river under 150 m, beneath the bridge, to the dam.",
  kind: "Low level",
  side: "blue",
  start: { base: "skerry", position: "airborne" },
  offer: { ring: { x: 5200, z: -11400, height: 120, heading: 108 } },
  suggested: { aircraft: "f16c", preset: "clean" },
  sides: { corran: "neutral", ellis: "neutral", gull: "neutral", skerry: "blue", ossa: "neutral", varda: "neutral", kell: "neutral", tarn: "neutral" },
  objectives: [
    { kind: "reach", label: "Enter the Ashwater", x: 5600, z: -11250, radius: 700, below: 150 },
    { kind: "reach", label: "Under the Ashwater bridge", x: 9920, z: -9342, radius: 160, below: 55 },
    { kind: "reach", label: "Ashwater Dam", x: 13500, z: -9450, radius: 450, below: 330 },
  ],
  timeLimit: 240,
  ceiling: 150,
  score: "time",
  end: "At the dam, under the radar the whole way.",
};
