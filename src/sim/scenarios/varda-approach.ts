import type { Scenario } from "./types";

export const vardaApproach: Scenario = {
  id: "varda-approach",
  name: "Varda valley approach",
  summary: "Down the valley through two rings, then land at the mountain strip.",
  kind: "Mountain approach",
  side: "blue",
  start: { base: "ossa", position: "airborne" },
  offer: { ring: { x: -22795, z: 29114, height: 160, heading: 92 } },
  suggested: { aircraft: "f16c", preset: "clean" },
  sides: { corran: "neutral", ellis: "neutral", gull: "neutral", skerry: "neutral", ossa: "neutral", varda: "blue", kell: "neutral", tarn: "neutral" },
  objectives: [
    {
      kind: "gates", label: "Valley rings", gates: [
        { x: -20097, z: 29208, height: 150 },
        { x: -17598, z: 29295, height: 140 },
      ],
    },
    { kind: "land", label: "Land and stop at Varda", base: "varda" },
  ],
  timeLimit: 360,
  score: "landing",
  end: "Down and stopped at Varda.",
};
