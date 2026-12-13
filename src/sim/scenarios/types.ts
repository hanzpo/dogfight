import type { AirframeId } from "../airframes";
import type { StartPosition } from "../flight-start";
import type { RoadVehicle } from "../sortie";
import type { Loadout } from "../types";
import type { Side } from "../world";

export type Point = readonly [x: number, z: number];
export type GroundKind = RoadVehicle["kind"];

/** A ring in the air: height above the ground at its centre. */
export interface Gate {
  x: number;
  z: number;
  height: number;
}

/** Vehicles parked at fixed points, each facing `heading` degrees. */
export interface GroundGroup {
  id: string;
  side: Side;
  units: ReadonlyArray<{ kind: GroundKind; x: number; z: number; heading?: number }>;
}

/** Vehicles that drive in line from `from` to `to`, `spacing` metres apart. */
export interface Column {
  id: string;
  side: Side;
  kinds: readonly GroundKind[];
  from: Point;
  to: Point;
  speed: number;
  spacing: number;
  /** Fails the scenario when the lead vehicle arrives. */
  arrival?: string;
}

/** A computer-flown patrol: an orbit centred `height` metres above the ground. */
export interface Patrol {
  id: string;
  side: Side;
  airframe: AirframeId;
  weapons: Loadout;
  x: number;
  z: number;
  height: number;
  phase?: number;
  /** The orbit starts here and moves to (x, z) at `speed`. */
  inbound?: { x: number; z: number; speed: number };
}

export type Objective =
  | { kind: "destroy"; label: string; units: readonly string[] }
  | { kind: "reach"; label: string; x: number; z: number; radius: number; below?: number }
  | { kind: "gates"; label: string; gates: readonly Gate[] }
  | { kind: "land"; label: string; base: string }
  | { kind: "refuel"; label: string }
  | { kind: "survive"; label: string; seconds: number };

/** Offered on the ground at a base, or in a ring to fly through on a compass heading. */
export type Offer = { base: string } | { ring: Gate & { heading: number } };

export interface Scenario {
  id: string;
  name: string;
  summary: string;
  /** The kind of flying, in a word or two. */
  kind: string;
  side: Exclude<Side, "neutral">;
  start: { base: string; position: StartPosition };
  offer: Offer;
  suggested: { aircraft: AirframeId; preset: string };
  /** Internal fuel at the start, as a fraction. */
  fuel?: number;
  sides: Readonly<Record<string, Side>>;
  ground?: readonly GroundGroup[];
  columns?: readonly Column[];
  patrols?: readonly Patrol[];
  objectives: readonly Objective[];
  timeLimit?: number;
  /** Highest the pilot may fly above the ground once the first objective is done. */
  ceiling?: number;
  score: "time" | "landing";
  end: string;
}
