import { ashwaterLow } from "./ashwater-low";
import { calderDuel } from "./calder-duel";
import { ferryKell } from "./ferry-kell";
import { gullScramble } from "./gull-scramble";
import { kellColumn } from "./kell-column";
import { ossaStrike } from "./ossa-strike";
import { redwallRun } from "./redwall-run";
import { straitPatrol } from "./strait-patrol";
import { tarnShortField } from "./tarn-short-field";
import type { Scenario } from "./types";
import { vardaApproach } from "./varda-approach";

export const SCENARIOS: readonly Scenario[] = [
  redwallRun, ashwaterLow, vardaApproach, tarnShortField, ferryKell,
  gullScramble, straitPatrol, calderDuel, kellColumn, ossaStrike,
];

export function scenarioById(id: string | null | undefined): Scenario | undefined {
  return SCENARIOS.find(scenario => scenario.id === id);
}

export type { Scenario } from "./types";
