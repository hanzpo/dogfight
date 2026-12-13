import type { Scenario } from "./types";

export const tarnShortField: Scenario = {
  id: "tarn-short-field",
  name: "Tarn short field",
  summary: "Put it down on the 1,200 m strip at Tarn and stop. Scored on the touchdown.",
  kind: "Landing",
  side: "blue",
  start: { base: "tarn", position: "final" },
  offer: { base: "tarn" },
  suggested: { aircraft: "f5e", preset: "clean" },
  sides: { corran: "neutral", ellis: "neutral", gull: "neutral", skerry: "neutral", ossa: "neutral", varda: "neutral", kell: "neutral", tarn: "blue" },
  objectives: [
    { kind: "land", label: "Land and stop at Tarn", base: "tarn" },
  ],
  timeLimit: 240,
  score: "landing",
  end: "Stopped on the strip at Tarn.",
};
