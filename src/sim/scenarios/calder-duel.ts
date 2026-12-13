import type { Scenario } from "./types";

export const calderDuel: Scenario = {
  id: "calder-duel",
  name: "Calder duel",
  summary: "Guns only, one on one, over the crater of Mount Calder.",
  kind: "Dogfight",
  side: "blue",
  start: { base: "skerry", position: "airborne" },
  offer: { ring: { x: -19000, z: -7200, height: 2500, heading: 270 } },
  suggested: { aircraft: "f16c", preset: "clean" },
  sides: { corran: "neutral", ellis: "neutral", gull: "neutral", skerry: "blue", ossa: "neutral", varda: "neutral", kell: "neutral", tarn: "neutral" },
  patrols: [
    { id: "calder-1", side: "red", airframe: "su27s", weapons: "guns", x: -26500, z: -7200, height: 2000 },
  ],
  objectives: [
    { kind: "destroy", label: "Shoot down the Su-27", units: ["calder-1"] },
  ],
  timeLimit: 360,
  score: "time",
  end: "Splash one over Mount Calder.",
};
