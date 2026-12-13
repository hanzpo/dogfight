import type { Scenario } from "./types";

export const straitPatrol: Scenario = {
  id: "strait-patrol",
  name: "Strait patrol",
  summary: "Hold the water south of Skerry. Two red jets are on their way.",
  kind: "Patrol",
  side: "blue",
  start: { base: "skerry", position: "runway" },
  offer: { base: "skerry" },
  suggested: { aircraft: "f16c", preset: "strike" },
  sides: { corran: "blue", ellis: "neutral", gull: "neutral", skerry: "blue", ossa: "neutral", varda: "neutral", kell: "red", tarn: "red" },
  patrols: [
    { id: "strait-1", side: "red", airframe: "mig29a", weapons: "fox2", x: -5500, z: -20500, height: 3000, phase: 0, inbound: { x: -4000, z: -34000, speed: 110 } },
    { id: "strait-2", side: "red", airframe: "mig29a", weapons: "fox2", x: -5500, z: -20500, height: 3400, phase: Math.PI, inbound: { x: -4000, z: -34000, speed: 110 } },
  ],
  objectives: [
    { kind: "reach", label: "Patrol point over the strait", x: -5500, z: -20000, radius: 3000 },
    { kind: "destroy", label: "Stop the two red jets", units: ["strait-1", "strait-2"] },
  ],
  timeLimit: 480,
  score: "time",
  end: "The strait is clear.",
};
