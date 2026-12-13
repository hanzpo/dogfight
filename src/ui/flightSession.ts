import type { Loadout, MatchState } from "../sim/types";
import type { AirframeId } from "../sim/airframes";
import { duelScenario } from "../sim/scenario";
import { steeringToCarrier, type Sortie } from "../sim/sortie";
import { CARRIER_NAME } from "../sim/carrier-layout";

export interface Series {
  won: number;
  lost: number;
  drawn: number;
}

export const EMPTY_SERIES: Series = {won:0, lost:0, drawn:0};

/** Keep the standard air start, rules and full flight model. Quick rounds
 * shorten only the initial distance and stay off the ranked ladder. */
export function localDuel(load: Loadout, mine: AirframeId, theirs: AirframeId, quick: boolean, livery?: string) {
  return {
    ...duelScenario(load),
    ...(quick ? {id:"air-quake", startSeparationM:4_000} : {}),
    airframes: {"blue-1":mine,"red-1":theirs},
    ...(livery ? { liveries: { "blue-1": livery } } : {}),
  };
}

export function includeResult(series: Series, state: MatchState | undefined): Series {
  if (!state?.finished || state.sortie) return series;
  const result = !state.winnerId ? "drawn" : state.winnerId === "blue-1" ? "won" : "lost";
  return {...series, [result]:series[result] + 1};
}

export function clockTime(seconds: number) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2,"0");
}

export function emptyPractice(s?: Sortie) {
  return !!s?.freeFlight && !s.vehicles.some(v => v.kind !== "Ring" && v.cleared === undefined);
}

export function progress(s: Sortie) {
  if (s.freeFlight) {
    const {hits, rings} = s.freeFlight;
    const total = s.vehicles.length;
    const left = s.vehicles.filter(v => v.cleared === undefined).length;
    if (total && left) return (total-left) + " / " + total + " markers";
    if (hits || rings) return hits + " hits · " + rings + " rings";
    return "";
  }
  const done = s.vehicles.filter(v => v.cleared !== undefined).length;
  if (done < s.vehicles.length) return done + " / " + s.vehicles.length + " cleared";
  return "Land and stop on " + (steeringToCarrier(s) ? CARRIER_NAME : "a runway");
}
