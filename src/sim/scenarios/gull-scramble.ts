import type { Scenario } from "./types";

export const gullScramble: Scenario = {
  id: "gull-scramble",
  name: "Gull Point scramble",
  summary: "From the ramp, get up and stop two jets inbound from the sea.",
  kind: "Scramble",
  side: "blue",
  start: { base: "gull", position: "ramp" },
  offer: { base: "gull" },
  suggested: { aircraft: "f16c", preset: "strike" },
  sides: { corran: "neutral", ellis: "blue", gull: "blue", skerry: "neutral", ossa: "neutral", varda: "neutral", kell: "neutral", tarn: "neutral" },
  patrols: [
    { id: "gull-1", side: "red", airframe: "mig29a", weapons: "single", x: 24300, z: -15200, height: 2500, phase: 0, inbound: { x: 34000, z: -4000, speed: 100 } },
    { id: "gull-2", side: "red", airframe: "mig29a", weapons: "single", x: 24300, z: -15200, height: 2900, phase: Math.PI, inbound: { x: 34000, z: -4000, speed: 100 } },
  ],
  objectives: [
    { kind: "destroy", label: "Stop the inbound pair", units: ["gull-1", "gull-2"] },
  ],
  timeLimit: 420,
  score: "time",
  end: "Gull Point is safe.",
};
