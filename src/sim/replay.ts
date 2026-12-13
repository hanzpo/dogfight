import type { AgentAction } from "../agents/action";
import type { AgentAdapter, AgentDecision, AgentInfo } from "../agents/agent";
import type { AgentObservation } from "./telemetry";
import type { DecisionRecord, MatchSummary } from "./simulation";
import type { MatchState, ScenarioConfig, SeekerTone, SimEvent } from "./types";
import type { StoreId } from "./weapons/catalog";
import { TRACER_TRAIL_SECONDS } from "./tracer";
import { airframe, burnsTracer } from "./airframes";
import { condition, lossKind, type Condition, type LossKind } from "./damage";
import { degrees } from "../math";
import { isMissile, loadInventory, type StationStore } from "./weapons/inventory";
import { duelLoad } from "./weapons/loadouts";

export const REPLAY_FORMAT = "dogfight-replay";
export const REPLAY_VERSION = 4;
/** Version 3 is version 4 without missiles, so it still plays. */
const READABLE_VERSIONS: readonly number[] = [3, 4];

export const SEEKER_TONES: readonly SeekerTone[] = ["off", "search", "growl", "lock"];

export function wingFrame(leadingEdgeRad: number, aileronDroopRad = 0, canardBrake?: number): NonNullable<ReplayAircraftFrame["wing"]> {
  const wing = round<[number, number]>([leadingEdgeRad, aileronDroopRad], 4);
  return canardBrake === undefined ? wing : [...wing, Math.round(canardBrake * 1e4) / 1e4];
}

export interface ReplayAircraftFrame {
  id: string;
  p: [number, number, number];
  q: [number, number, number, number];
  v: [number, number, number];
  /** Actual pitch, roll and yaw actuator positions. Older files omit them. */
  u?: [number, number, number];
  /** Speedbrake travel. Omitted when closed and on older tracks. */
  brake?: number;
  /** Flap extension fraction. Omitted when up and on older tracks. */
  flap?: number;
  /** Symmetric leading edge and aileron droop, radians, then any foreplane brake travel. */
  wing?: [number, number] | [number, number, number];
  /** Switch and active program are separate during overspeed reversion. */
  program?: [number, "AUTO" | "HALF" | "FULL", number?];
  ammo: number;
  health: number;
  d?: Condition;
  loss?: LossKind;
  alive: boolean;
  s: [number, number, number, number, number, number, number];
  /** Missiles left, flares left, seeker tone as an index into `SEEKER_TONES`. */
  m?: [number, number, number];
  c?: number;
  /** What is left on each loaded station, in inventory order; -1 once jettisoned. Older files omit it. */
  r?: number[];
  /** The missile type selected. Older files omit it. */
  w?: StoreId;
}

/**
 * The stores an aircraft carried at a frame. The scenario says what it took
 * off with, as it does for the simulation, and the frame says what is left.
 */
export function replayInventory(scenario: ScenarioConfig, frame: ReplayAircraftFrame): StationStore[] {
  const id = scenario.airframes?.[frame.id] ?? "f16c";
  const inventory = loadInventory(id, duelLoad(id, scenario.weapons ?? (frame.m ? "fox2" : "guns")));
  if (frame.r?.length === inventory.length) {
    inventory.forEach((entry, index) => {
      entry.jettisoned = frame.r![index]! < 0;
      entry.remaining = Math.max(0, frame.r![index]!);
    });
    return inventory;
  }
  let spent = inventory.reduce((sum, entry) => sum + (isMissile(entry.store) ? entry.count : 0), 0) - (frame.m?.[0] ?? 0);
  for (const entry of inventory) {
    if (!isMissile(entry.store)) continue;
    const used = Math.min(entry.remaining, Math.max(0, spent));
    entry.remaining -= used;
    spent -= used;
  }
  return inventory;
}

export interface ReplayFrame {
  tick: number;
  t: number;
  aircraft: ReplayAircraftFrame[];
  projectiles?: Array<[number, number, number, number, number, number]>;
  /** Position, velocity, whether the motor is burning, who fired it (0 blue, 1 red), and the store it was. */
  missiles?: ReplayMissile[];
  flares?: Array<[number, number, number]>;
  chaff?: Array<[number, number, number]>;
}

export type ReplayMissile = [number, number, number, number, number, number, number, number, StoreId?];

export interface ReplayFile {
  format: typeof REPLAY_FORMAT;
  version: 3 | typeof REPLAY_VERSION;
  recordedAt: string;
  scenario: ScenarioConfig;
  agents: Record<string, AgentInfo>;
  frames: ReplayFrame[];
  events: SimEvent[];
  decisions: DecisionRecord[];
  summary?: MatchSummary;
}

export interface RecorderOptions {
  everyTicks?: number;
  includeProjectiles?: boolean;
}

export class ReplayRecorder {
  readonly replay: ReplayFile;
  private readonly everyTicks: number;
  private readonly includeProjectiles: boolean;
  private capturedEvents = 0;

  constructor(scenario: ScenarioConfig, agents: Record<string, AgentInfo>, options: RecorderOptions = {}) {
    this.everyTicks = Math.max(1, options.everyTicks ?? 4);
    this.includeProjectiles = options.includeProjectiles ?? true;
    this.replay = {
      format: REPLAY_FORMAT,
      version: REPLAY_VERSION,
      recordedAt: new Date().toISOString(),
      scenario,
      agents,
      frames: [],
      events: [],
      decisions: [],
    };
  }

  capture(state: MatchState): void {
    this.takeEvents(state);
    const busy = state.projectiles.length || state.missiles.length || state.flares.length || state.chaff.length;
    const interval = busy ? this.everyTicks : this.everyTicks * 2;
    if (state.tick % interval !== 0 && !state.finished) return;
    if (this.replay.frames.at(-1)?.tick === state.tick) return;
    this.pushFrame(state);
  }

  /** A frame of this exact moment, whatever the interval, unless it is already the last one. */
  captureNow(state: MatchState): void {
    this.takeEvents(state);
    if (this.replay.frames.at(-1)?.tick === state.tick) return;
    this.pushFrame(state);
  }

  private takeEvents(state: MatchState): void {
    if (state.events.length > this.capturedEvents) {
      this.replay.events.push(...state.events.slice(this.capturedEvents));
      this.capturedEvents = state.events.length;
    }
  }

  private pushFrame(state: MatchState): void {

    const frame: ReplayFrame = {
      tick: state.tick,
      t: Number(state.time.toFixed(4)),
      aircraft: state.aircraft.map((aircraft) => ({
        id: aircraft.id,
        p: round(aircraft.position.toArray() as [number, number, number], 1),
        q: round(aircraft.orientation.toArray() as [number, number, number, number], 5),
        v: round(aircraft.velocity.toArray() as [number, number, number], 1),
        u: round<[number, number, number]>([aircraft.flcs.pitch, aircraft.flcs.roll, aircraft.flcs.yaw], 3),
        ...(aircraft.airbrakeTicks ? {brake:aircraft.airbrakeTicks} : {}),
        ...(aircraft.flcs.leadingEdgeRad !== undefined
          ? { wing: wingFrame(aircraft.flcs.leadingEdgeRad,aircraft.flcs.aileronDroopRad,aircraft.flcs.canardBrake) } : {}),
        ...(aircraft.flcs.flapMode ? { program: [aircraft.flcs.flapSetting ?? 0,aircraft.flcs.flapMode,
          ...(aircraft.flcs.approachTrimRad !== undefined ? [Number(aircraft.flcs.approachTrimRad.toFixed(4))] : [])] as
          ReplayAircraftFrame["program"] } : {}),
        ...(aircraft.flcs.flapFraction ? { flap: Math.round(aircraft.flcs.flapFraction * 1000) / 1000 } : {}),
        ammo: aircraft.ammo,
        health: Number(aircraft.damage.integrity.toFixed(3)),
        alive: aircraft.alive,
        d: condition(aircraft.damage),
        loss: lossKind(aircraft),
        s: [
          Number(degrees(aircraft.aoaRad).toFixed(2)),
          Number(aircraft.loadFactor.toFixed(2)),
          Number(aircraft.engine.fuelKg.toFixed(1)),
          Number(aircraft.controls.throttle.toFixed(3)),
          aircraft.engine.afterburner ? 1 : 0,
          aircraft.flcs.limiterActive ? 1 : 0,
          aircraft.flcs.departed ? 1 : 0,
        ],
        ...(aircraft.stores.missileStations
          ? {
              m: [
                aircraft.stores.missiles,
                aircraft.stores.flares,
                SEEKER_TONES.indexOf(aircraft.seeker.tone),
              ] as [number, number, number],
            }
          : {}),
        ...(aircraft.stores.chaff ? { c: aircraft.stores.chaff } : {}),
        ...(aircraft.stores.inventory?.length
          ? { r: aircraft.stores.inventory.map((entry) => (entry.jettisoned ? -1 : entry.remaining)) }
          : {}),
        ...(aircraft.stores.selected ? { w: aircraft.stores.selected } : {}),
      })),
    };
    if (state.missiles.length) {
      frame.missiles = state.missiles.map((missile) => {
        const shooter = state.aircraft.find((aircraft) => aircraft.id === missile.ownerId);
        return [
          ...round(missile.position.toArray() as [number, number, number], 1),
          ...round(missile.velocity.toArray() as [number, number, number], 1),
          missile.motorRemainingS > 0 ? 1 : 0,
          shooter?.team === "red" ? 1 : 0,
          ...(missile.store ? [missile.store] : []),
        ] as ReplayMissile;
      });
    }
    if (state.flares.length) {
      frame.flares = state.flares.map((flare) => round(flare.position.toArray() as [number, number, number], 1));
    }
    if (state.chaff.length) {
      frame.chaff = state.chaff.map((cloud) => round(cloud.position.toArray() as [number, number, number], 1));
    }
    if (this.includeProjectiles && state.projectiles.length) {
      const guns = new Map(state.aircraft.map((aircraft) => [aircraft.id, airframe(aircraft.airframe).gun]));
      frame.projectiles = state.projectiles.filter((shot) => {
        const gun = guns.get(shot.ownerId);
        return !gun || burnsTracer(gun, shot.id, shot.age);
      }).map((shot) => {
        const speed = shot.velocity.length();
        const trail = Math.min(TRACER_TRAIL_SECONDS * speed, speed * shot.age);
        const direction = shot.velocity.clone().divideScalar(Math.max(speed, 1e-6));
        const tail = shot.position.clone().addScaledVector(direction, -trail);
        return [
          ...(round(tail.toArray() as [number, number, number], 1) as [number, number, number]),
          ...(round(shot.position.toArray() as [number, number, number], 1) as [number, number, number]),
        ] as [number, number, number, number, number, number];
      });
    }
    this.replay.frames.push(frame);
  }

  finish(decisions: DecisionRecord[], summary: MatchSummary): void {
    this.replay.decisions = decisions;
    this.replay.summary = summary;
  }

  toJSON(): string {
    return JSON.stringify(this.replay);
  }

  toBlob(): Blob {
    return new Blob([this.toJSON()], { type: "application/json" });
  }
}

function round<T extends number[]>(values: T, digits: number): T {
  const factor = 10 ** digits;
  return values.map((value) => Math.round(value * factor) / factor) as T;
}

export class ReplayAgent implements AgentAdapter {
  readonly info: AgentInfo;
  private index = 0;
  private readonly actions: AgentAction[];

  constructor(
    public readonly id: string,
    replay: ReplayFile,
    aircraftId: string,
  ) {
    this.info = replay.agents[aircraftId] ?? {
      name: "replay",
      provider: "replay",
      model: "replay",
      policyVersion: "1",
      schema: "tactical",
    };
    this.actions = replay.decisions
      .filter((decision) => decision.aircraftId === aircraftId)
      .sort((a, b) => a.sequence - b.sequence)
      .map((decision) => decision.action);
  }

  reset(): void {
    this.index = 0;
  }

  async decide(_observation: AgentObservation): Promise<AgentDecision> {
    const action = this.actions[this.index] ?? this.actions[this.actions.length - 1];
    this.index += 1;
    return {
      action: action ?? { schema: "tactical", maneuver: "level", targetG: 1, throttle: "mil", fire: false },
      rationale: "replayed",
    };
  }
}

/**
 * Checks the shape, not just the label.
 *
 * Anyone can hand this a file. It used to accept anything carrying the right
 * format tag, so a truncated or hand-edited replay passed and the player then
 * died reading `frames.length` -- a blank page, with nothing said about why.
 */
export function parseReplay(text: string): ReplayFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file is not a replay: it is not even JSON.");
  }

  const replay = parsed as Partial<ReplayFile>;
  if (!replay || typeof replay !== "object" || replay.format !== REPLAY_FORMAT) {
    throw new Error("That file is not a dogfight replay.");
  }
  if (!READABLE_VERSIONS.includes(replay.version as number)) {
    throw new Error(`This replay is version ${String(replay.version)}; this build reads version ${REPLAY_VERSION}.`);
  }
  if (!Array.isArray(replay.frames) || replay.frames.length === 0) {
    throw new Error("This replay has no frames in it; it was probably cut short while being saved.");
  }
  for (const [name, value] of [
    ["decisions", replay.decisions],
    ["events", replay.events],
  ] as const) {
    if (!Array.isArray(value)) throw new Error(`This replay is missing its ${name}.`);
  }
  if (!replay.scenario || !replay.agents) throw new Error("This replay does not say what was flown.");
  return replay as ReplayFile;
}
