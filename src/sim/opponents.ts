import { Vector3 } from "three";
import type { TacticalAction } from "../agents/action";
import { contextFromState, resolveTactical } from "../agents/autopilot";
import { energyFighterDecision, energyFighterMemory, type EnergyFighterMemory } from "../agents/baselines";
import { clamp } from "../math";
import { createAircraft } from "./aircraft";
import { groundAt } from "./airfield";
import { guidanceOf } from "./missile";
import type { AirframeId } from "./airframes";
import type { Placement } from "./practice";
import { neutralMerge } from "./scenario";
import type { SortieState } from "./sortie";
import { observationFor } from "./telemetry";
import { startInFlight } from "./trim";
import type { AircraftState, ControlInput, Loadout, MatchState, ScenarioConfig } from "./types";

/** A computer-flown enemy in a mission or free flight: it patrols until the pilot comes for it. */
export interface Opponent {
  /** The aircraft's id in `state.aircraft`. */
  id: string;
  /** The free-flight marker that placed it. */
  placement?: Placement;
  /** Centre of the patrol orbit, in world metres. */
  centre: [number, number, number];
  engaged: boolean;
  /** Never turns in: a unit of the pilot's side or of nobody's. */
  passive?: boolean;
  nextDecisionAt: number;
  nextCountermeasureAt: number;
  sequence: number;
  order?: TacticalAction;
  memory: EnergyFighterMemory;
}

/** What the duel pilot is told about the world when it flies in a sortie. */
export const SORTIE_ARENA: ScenarioConfig = { ...neutralMerge, id: "sortie", arenaRadiusM: 200_000 };

const DECISION_S = 0.25;
export const PATROL_RADIUS_M = 2_500;
const PATROL_SPEED_MPS = 190;
/** How close the pilot has to come before a patrol turns in, when nobody has fired yet. */
export const MISSION_ENGAGE_M = 2_500;
export const FREE_FLIGHT_ENGAGE_M = 12_000;
export const DEFAULT_OPPONENT: AirframeId = "mig29a";

export interface OpponentSpec {
  id: string;
  airframe: AirframeId;
  centre: [number, number, number];
  weapons: Loadout;
  /** Where on the orbit it starts, in radians from east. */
  phase?: number;
  placement?: Placement;
}

/** A trimmed aircraft on its patrol orbit, flying round it anticlockwise seen from above. */
export function spawnOpponent(spec: OpponentSpec): { aircraft: AircraftState; opponent: Opponent } {
  const [x, y, z] = spec.centre;
  const phase = spec.phase ?? 0;
  const position = new Vector3(x + PATROL_RADIUS_M * Math.cos(phase), y, z + PATROL_RADIUS_M * Math.sin(phase));
  const aircraft = createAircraft({ id: spec.id, team: "red", position, headingDeg: 0 }, spec.airframe, { weapons: spec.weapons });
  startInFlight(aircraft, PATROL_SPEED_MPS, {
    headingRad: Math.atan2(-Math.sin(phase), Math.cos(phase)),
    heightAboveGroundM: y - groundAt(position.x, position.z),
  });
  return {
    aircraft,
    opponent: {
      id: spec.id,
      ...(spec.placement ? { placement: spec.placement } : {}),
      centre: [...spec.centre],
      engaged: false,
      nextDecisionAt: 0,
      nextCountermeasureAt: 0,
      sequence: 0,
      memory: energyFighterMemory(),
    },
  };
}

const PATROL: TacticalAction = { schema: "tactical", maneuver: "pure_pursuit", targetG: 2.5, throttle: "cruise", fire: false };
const still = new Vector3();

/** Pursues a point a little ahead on the orbit, which flies the aircraft round it. */
function patrol(jet: AircraftState, player: AircraftState, opponent: Opponent): ControlInput {
  const [cx, cy, cz] = opponent.centre;
  const angle = Math.atan2(jet.position.z - cz, jet.position.x - cx) + 0.5;
  const waypoint = new Vector3(cx + PATROL_RADIUS_M * Math.cos(angle), cy, cz + PATROL_RADIUS_M * Math.sin(angle));
  const context = {
    ...contextFromState(jet, player, SORTIE_ARENA.hardDeckAglM),
    opponentPosition: waypoint,
    opponentVelocity: still,
  };
  const throttle = clamp(0.55 + (PATROL_SPEED_MPS - jet.velocity.length()) * 0.02, 0.2, 0.9);
  return resolveTactical({ ...PATROL, throttleFraction: throttle }, context);
}

export function opponentAircraft(state: MatchState, opponent: Opponent) {
  return state.aircraft.find((aircraft) => aircraft.id === opponent.id);
}

/**
 * Sets each opponent's controls for the coming tick. A patrol turns in when
 * the pilot is airborne and either comes close, opens fire, or hits it; then
 * it fights with the duel's own computer pilot until the pilot lands.
 */
function defence(state: SortieState, jet: AircraftState, opponent: Opponent): Pick<ControlInput, "flare" | "chaff"> {
  if (state.time < opponent.nextCountermeasureAt) return {};
  const threat = state.missiles.find(missile => missile.track?.kind === "aircraft" && missile.track.id === jet.id &&
    missile.position.distanceTo(jet.position) < 12_000);
  if (!threat) return {};
  opponent.nextCountermeasureAt = state.time + 0.8;
  return guidanceOf(threat.kind) === "ir" ? { flare:true } : { chaff:true };
}

export function commandOpponents(state: SortieState) {
  const s = state.sortie;
  const player = state.aircraft[0]!;
  const airborne = player.alive && s.phase === "flight";
  const reach = s.freeFlight ? FREE_FLIGHT_ENGAGE_M : MISSION_ENGAGE_M;
  for (const opponent of s.opponents) {
    const jet = opponentAircraft(state, opponent);
    if (!jet?.alive) continue;
    opponent.engaged = !opponent.passive && airborne && (opponent.engaged || s.alarm || jet.lastHit?.by === player.id ||
      jet.position.distanceTo(player.position) < reach);
    if (!opponent.engaged) {
      opponent.order = undefined;
      jet.commandedControls = patrol(jet, player, opponent);
      continue;
    }
    if (!opponent.order || state.time + 1e-9 >= opponent.nextDecisionAt) {
      opponent.nextDecisionAt = state.time + DECISION_S;
      const observation = observationFor(state, opponent.id, SORTIE_ARENA, opponent.sequence++);
      const action = energyFighterDecision(observation, opponent.memory).action;
      if (action.schema === "tactical") opponent.order = action;
    }
    if (opponent.order) jet.commandedControls = resolveTactical(opponent.order, contextFromState(jet, player, SORTIE_ARENA.hardDeckAglM));
    jet.commandedControls = { ...jet.commandedControls, ...defence(state,jet,opponent) };
  }
}
