import type { Condition, LossKind } from "../sim/damage";
import type { SurfacePosition } from "./flight-surfaces";
import type { AirframeId } from "../sim/airframes";

export interface ViewerAircraft {
  id: string;
  team: "blue" | "red";
  /** Which aeroplane to draw; an F-16 when not said. */
  airframe?: AirframeId;
  livery?: string;
  position: [number, number, number];
  orientation: [number, number, number, number];
  alive: boolean;
  afterburner?: boolean;
  /** Spooled engine power: idle 0, military 1, maximum 2. Sets the nozzle opening. */
  enginePower?: number;
  integrity?: number;
  fuelKg?: number;
  condition?: Condition;
  loss?: LossKind;
  /** Only for an incapacitated pilot. Forked on entry to the external view. */
  disabled?: Readonly<import("../sim/types").AircraftState>;
  velocity?: [number, number, number];
  angularVelocity?: [number, number, number];
  surfaces?: SurfacePosition;
  airbrakeTicks?: number;
  /** One entry for each fitted mount. False means it is now empty. */
  rails?: boolean[];
  /** The gun muzzle that fired last, on the model, while the gun is firing. */
  muzzle?: readonly [number, number, number];
  /** What hangs on each loaded station; replaces the rails when given. */
  stations?: import("./stores").ViewerStation[];
  /** Another player's undercarriage; only theirs carry one here. */
  gear?: import("./remote").RemoteGear;
}

export interface ViewerTracer {
  from: [number, number, number];
  to: [number, number, number];
}

export interface ViewerMissile {
  /** Stable while it flies, so its smoke trail joins up from frame to frame. */
  id: number;
  position: [number, number, number];
  velocity: [number, number, number];
  /** Burning motors trail smoke; a coasting missile is all but invisible. */
  motor: boolean;
  kind?: import("../sim/airframes").MissileId;
  store?: import("../sim/weapons/catalog").StoreId;
}

export interface ViewerBurst {
  position: [number, number, number];
  /** When it went off, which is also what makes it one burst rather than several. */
  time: number;
  /** A warhead, or a missile that ran out of everything and self-destructed. */
  kind: "warhead" | "self-destruct";
}

export interface ViewerSnapshot {
  sortie?: import("../sim/sortie").Sortie;
  aircraft: ViewerAircraft[];
  tracers: ViewerTracer[];
  /** Impacts recorded since the previous snapshot. */
  /** Where rounds struck. A fourth number is the lethal radius of a warhead that went off there. */
  impacts?: Array<[number, number, number, number?]>;
  /** The world moves on after the result, so every lost aircraft falls as a wreck. */
  coasting?: boolean;
  missiles?: ViewerMissile[];
  flares?: Array<[number, number, number]>;
  chaff?: Array<[number, number, number]>;
  /** Missile bursts near the present; the viewer draws each one once. */
  bursts?: ViewerBurst[];
  /** Simulated time, so effects age independently of the frame rate. */
  time: number;
}
