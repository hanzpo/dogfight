import type { RigidBody } from "./rigid-body";
import type { Vector3 } from "three";
import type { EngineState } from "./engine";
import type { FlcsState } from "./flcs";
import type { AirframeId, MissileId } from "./airframes";
import type { StoreId } from "./weapons/catalog";
import type { StationStore } from "./weapons/inventory";

export type Team = "blue" | "red";

export interface ControlInput {
  pitch: number;
  roll: number;
  yaw: number;
  throttle: number;
  /** Hold to extend the aerodynamic brake, release to retract it. */
  airbrake?: boolean;
  /** One selector detent or a tap on the single cycling touch control. */
  flapStep?: 1 | -1 | "cycle";
  /** Momentary trim hat. Positive biases nose up. */
  pitchTrim?: 1 | -1;
  fire: boolean;
  /** Missile pickle. It launches on the press, not while held. */
  missile?: boolean;
  /** Countermeasure release. One press dispenses one salvo. */
  flare?: boolean;
  chaff?: boolean;
  radarMode?: boolean;
  /** Which of the missile types still loaded the pickle fires, in load order. */
  missileType?: number;
  /** Drops the tanks on the press, and the bombs and rockets on the next. */
  jettison?: boolean;
}

export const LOADOUT_IDS = ["guns", "single", "fox2", "full"] as const;
export type Loadout = (typeof LOADOUT_IDS)[number];

/**
 * What the missile's seeker is telling the pilot, as the tone in the headset.
 *
 * `search` is the seeker looking at nothing; `growl` is heat in the field of
 * view but not enough to hold; `lock` is a track the missile will launch on.
 */
export type SeekerTone = "off" | "search" | "growl" | "lock";

export interface SeekerState {
  tone: SeekerTone;
  targetId?: string;
  /** Signal over lock threshold, so 1 is just enough to hold a track. */
  signal: number;
  /** Flares already judged, so each one gets one chance to pull the track. */
  flaresSeen: number[];
}

export interface StoresState {
  /** How many rails were loaded at the start; zero in a guns-only fight. */
  missileStations: number;
  missiles: number;
  flares: number;
  chaff: number;
  missileHeld: boolean;
  flareHeld: boolean;
  chaffHeld: boolean;
  jettisonHeld: boolean;
  salvoRemaining: number;
  salvoTimerS: number;
  chaffSalvoRemaining?: number;
  chaffSalvoTimerS?: number;
  launchCooldownS: number;
  /** What hangs on each station, when the jet was loaded from a preset. */
  inventory?: StationStore[];
  /** The missile type the pickle fires. */
  selected?: StoreId;
}

export type RadarMode = "search" | "combat";

export interface RadarState {
  targetId?: string;
  mode?: RadarMode;
  modeHeld?: boolean;
  /** Why the last lock broke, for the HUD. */
  broke?: "notch" | "gimbal" | "range";
}

export type Subsystem = "cockpit" | "forward-fuselage" | "left-wing" | "right-wing" | "engine" | "tail";

export interface DamageState {
  integrity: number;
  subsystems: Record<Subsystem, number>;
  fuelLeakKgS: number;
  fire: number;
  pilotIncapacitated: boolean;
  hitsTaken: number;
  /** Fire-control radar: 1 working, 0.5 at half its lock range, 0 out. */
  radar: number;
  /** When a cockpit hit took the weapon symbology off the HUD. */
  hudFailedAt?: number;
}

export interface AircraftState extends RigidBody {
  id: string;
  team: Team;
  airframe: AirframeId;
  livery?: string;
  /** Where the stick and throttle actually are. */
  controls: ControlInput;
  /**
   * Where whoever is flying wants them.
   *
   * The two are separate because a hand cannot teleport. An agent that answers
   * once a second used to have its command applied as a step, which showed up
   * as the aeroplane snapping into a bank and snapping back out of it -- and in
   * one tick the control could move full scale, which no pilot and no actuator
   * can do.
   */
  commandedControls: ControlInput;
  flcs: FlcsState;
  /** Actual actuator travel from 0 to AIRBRAKE_TICKS. */
  airbrakeTicks: number;
  engine: EngineState;
  massKg: number;
  aoaRad: number;
  sideslipRad: number;
  loadFactor: number;
  mach: number;
  specificExcessPowerMps: number;
  heightAboveGroundM: number;
  ammo: number;
  gunAccumulator: number;
  /** A tap shorter than one simulated cycle still produces its first shot. */
  pendingShot?: boolean;
  gunSpin: number;
  roundsThisBurst: number;
  stores: StoresState;
  seeker: SeekerState;
  radar?: RadarState;
  damage: DamageState;
  /** Physical availability. Leaving the competition never damages the aircraft. */
  alive: boolean;
  forfeitReason?: "left the arena" | "hard deck violation";
  destroyedBy?: string;
  destroyedReason?: string;
  /** The last weapon to do it damage: what gets the credit if the damage kills it later. */
  lastHit?: WeaponHit;
  /** The weapon that brought it down, when one did. */
  destroyedWeapon?: WeaponHit;
}

export interface WeaponHit {
  kind: "gun" | "missile";
  /** The gun's or the missile's name, such as "R-73". */
  name: string;
  /** Who fired it. */
  by: string;
  time: number;
}

export interface ProjectileState {
  id: number;
  ownerId: string;
  position: Vector3;
  previousPosition: Vector3;
  velocity: Vector3;
  age: number;
}

export type MissileTrack = { kind: "aircraft"; id: string } | { kind: "flare"; id: number };

export interface MissileState {
  id: number;
  kind: MissileId;
  name?: string;
  store?: StoreId;
  ownerId: string;
  position: Vector3;
  previousPosition: Vector3;
  velocity: Vector3;
  age: number;
  motorRemainingS: number;
  massKg: number;
  track?: MissileTrack;
  flaresSeen: number[];
  chaffSeen: number[];
  chaffedUntilAge?: number;
  /** For a radar missile: the target's last place and motion the launcher sent it. */
  uplink?: { position: Vector3; velocity: Vector3; time: number };
  /** An active radar missile flying on its own seeker. */
  active?: boolean;
}

export interface FlareState {
  id: number;
  ownerId: string;
  position: Vector3;
  velocity: Vector3;
  age: number;
}

export type ChaffState = FlareState;

export type SimEventType =
  | "gun-fired"
  | "item-released"
  | "scene-impact"
  | "detonation"
  | "hit"
  | "kill"
  | "timeout"
  | "ground-impact"
  | "departure"
  | "recovery"
  | "bingo-fuel"
  | "jettison"
  | "winchester"
  | "missile-launch"
  | "missile-decoyed"
  | "missile-active"
  | "missile-lost"
  | "missile-detonation"
  | "missile-expired"
  | "flares"
  | "chaff";

export interface SimEvent {
  time: number;
  type: SimEventType;
  actorId?: string;
  targetId?: string;
  subsystem?: Subsystem;
  detail?: string;
  /** Where it happened, for events that are a place rather than an aircraft. */
  position?: [number, number, number];
  /** Lethal radius of a warhead that went off here. */
  radiusM?: number;
}

export interface MatchState {
  sortie?: import("./sortie").Sortie;
  time: number;
  tick: number;
  aircraft: AircraftState[];
  projectiles: ProjectileState[];
  missiles: MissileState[];
  flares: FlareState[];
  chaff: ChaffState[];
  events: SimEvent[];
  finished: boolean;
  winnerId?: string;
  finishReason?: string;
}

export interface ScenarioConfig {
  id: string;
  seed: number;
  fixedDt: number;
  maxTime: number;
  originLatitudeDeg: number;
  originLongitudeDeg: number;
  startAltitudeM: number;
  startSpeedMps: number;
  startSeparationM: number;
  startLateralOffsetM: number;
  startAltitudeSplitM: number;
  startHeadingCrossingDeg: number;
  hardDeckAglM: number;
  arenaRadiusM: number;
  /** Guns only unless said otherwise, which is what every benchmark was flown with. */
  weapons?: Loadout;
  /** Which aeroplane each seat flies, by aircraft id; an F-16 wherever it is not said. */
  airframes?: Partial<Record<string, AirframeId>>;
  /** Paint is seat-specific, including when both pilots fly the same model. */
  liveries?: Partial<Record<string, string>>;
}
