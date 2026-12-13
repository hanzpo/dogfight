import { useEffect, useMemo, useRef, useState } from "react";
import { Quaternion, Vector3 } from "three";
import { atmosphere } from "../../sim/atmosphere";
import { AIRBRAKE_TICKS, MISSILE } from "../../sim/config";
import { airframe } from "../../sim/airframes";
import { isMissile, missileStore, missileTypes } from "../../sim/weapons/inventory";
import { readCondition } from "../../sim/damage";
import { createFlcsState } from "../../sim/flcs";
import { commandedPower, stepEngine, type EngineState } from "../../sim/engine";
import { heightAboveGround } from "../../sim/terrain";
import { replayInventory, SEEKER_TONES, type ReplayAircraftFrame, type ReplayFile, type ReplayFrame } from "../../sim/replay";
import type { AircraftState, FlareState, MatchState, MissileState } from "../../sim/types";
import { burstsFrom, railsLoaded, type ViewerSnapshot } from "../../viewer";
import { viewerStations } from "../../viewer/stores";
import { clamp, lerp, radians } from "../../math";

const UI_REFRESH_MS = 100;

/** `startAt` is where playback begins each time a replay is loaded, in seconds from its start. */
export function useReplayPlayback(replay: ReplayFile | undefined, startAt = 0) {
  const [time, setTime] = useState(0);
  const [state, setState] = useState<MatchState>();
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const last = useRef(performance.now());
  const clock = useRef(0);
  const lastUiUpdate = useRef(0);
  const snapshotRef = useRef<ViewerSnapshot>(undefined);
  const stateRef = useRef<MatchState>(undefined);

  const duration = useMemo(() => replay?.frames.at(-1)?.t ?? 0, [replay]);

  useEffect(() => {
    const start = Math.max(0, Math.min(startAt, replay?.frames.at(-1)?.t ?? 0));
    clock.current = start;
    setTime(start);
    setState(undefined);
    setPlaying(true);
  }, [replay, startAt]);

  const seek = (value: number) => {
    clock.current = value;
    setTime(value);
  };

  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      const delta = Math.min((now - last.current) / 1000, 0.25);
      last.current = now;
      if (playing && duration > 0) {
        clock.current = Math.min(duration, clock.current + delta * speed);
      }
      snapshotRef.current = sampleAt(replay, clock.current);
      stateRef.current = replay ? rebuildState(replay, clock.current) : undefined;
      if (now - lastUiUpdate.current >= UI_REFRESH_MS) {
        lastUiUpdate.current = now;
        setTime(clock.current);
        setState(stateRef.current);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, duration, replay]);

  return { snapshotRef, stateRef, state, time, setTime: seek, duration, playing, setPlaying, speed, setSpeed };
}

export function sampleAt(replay: ReplayFile | undefined, time: number): ViewerSnapshot | undefined {
  if (!replay?.frames.length) return undefined;
  const { current, next, blend, index: currentIndex } = bracket(replay, time);

  const window = 0.2;
  const positions = new Map(current.aircraft.map((aircraft) => [aircraft.id, aircraft.p]));
  const impacts = replay.events
    .filter(
      (event) =>
        (event.type === "hit" || event.type === "kill" || event.type === "ground-impact") &&
        Math.abs(event.time - time) < window,
    )
    .map((event) => positions.get(event.targetId ?? event.actorId ?? ""))
    .filter((position): position is [number, number, number] => position !== undefined);

  return {
    time,
    impacts,
    aircraft: current.aircraft.map((aircraft, index) => {
      const later = next.aircraft[index] ?? aircraft;
      const frame = airframe(replay.scenario.airframes?.[aircraft.id]);
      const inventory = replayInventory(replay.scenario, aircraft);
      return {
        id: aircraft.id,
        team: aircraft.id.startsWith("red") ? ("red" as const) : ("blue" as const),
        airframe: frame.id,
        livery: replay.scenario.liveries?.[aircraft.id],
        position: lerp3(aircraft.p, later.p, blend),
        airbrakeTicks: travelAt(aircraft.brake, later.brake, blend, AIRBRAKE_TICKS),
        surfaces: surfacesAt(aircraft, later, blend),
        orientation: slerpish(aircraft.q, later.q, blend),
        alive: aircraft.alive,
        integrity: aircraft.health,
        fuelKg: aircraft.s?.[2],
        condition: aircraft.d,
        loss: aircraft.loss,
        velocity: aircraft.v,
        afterburner: (aircraft.s?.[4] ?? 0) === 1,
        enginePower: enginePowerAt(replay, currentIndex, aircraft.id, time),
        rails: railsLoaded(missileCount(inventory), aircraft.m?.[0] ?? 0),
        stations: viewerStations(inventory),
      };
    }),
    tracers: (current.projectiles ?? []).map((segment) => ({
      from: [segment[0], segment[1], segment[2]] as [number, number, number],
      to: [segment[3], segment[4], segment[5]] as [number, number, number],
    })),
    // Carried forward along their velocity rather than blended: the frames
    // are a few hundredths of a second apart and a missile does not turn much
    // in that, while missiles appearing and vanishing between frames would
    // pair the wrong ones up.
    missiles: (current.missiles ?? []).map(([x, y, z, vx, vy, vz, motor, , store], index) => {
      const ahead = time - current.t;
      return {
        id: index,
        position: [x + vx * ahead, y + vy * ahead, z + vz * ahead] as [number, number, number],
        velocity: [vx, vy, vz] as [number, number, number],
        motor: motor === 1,
        ...(store ? { store } : {}),
      };
    }),
    flares: current.flares ?? [],
    chaff: current.chaff ?? [],
    bursts: burstsFrom(replay.events.filter((event) => Math.abs(event.time - time) < window)),
  };
}

// Five of the slowest spool time constants.
const SPOOL_HISTORY_S = 7;

const SPOOL_STEP_S = 1 / 60;

/**
 * Frames keep the throttle, not the spooled power. Run the engine's own
 * spool over the frames before `time`, with the throttle interpolated
 * between frames, from a settled engine a few time constants earlier.
 */
function enginePowerAt(replay: ReplayFile, index: number, id: string, time: number): number {
  const frames = replay.frames;
  const spec = airframe(replay.scenario.airframes?.[id]).engine;
  let first = index;
  while (first > 0 && frames[index]!.t - frames[first - 1]!.t < SPOOL_HISTORY_S) first -= 1;
  const own = (k: number) => frames[k]!.aircraft.find((aircraft) => aircraft.id === id);
  const engine: EngineState = { power: commandedPower(own(first)?.s[3] ?? 0, spec), fuelKg: 0, thrustN: 0, fuelFlowKgS: 0, afterburner: false };
  for (let k = first; k <= index; k += 1) {
    const aircraft = own(k);
    const later = own(Math.min(k + 1, frames.length - 1)) ?? aircraft;
    const span = (frames[k + 1]?.t ?? frames[k]!.t) - frames[k]!.t;
    const until = (k < index ? frames[k + 1]!.t : time) - frames[k]!.t;
    if (!aircraft || !later || !(until > 0)) continue;
    engine.fuelKg = aircraft.s[2];
    const health = aircraft.d ? aircraft.d[3] : 1;
    const steps = Math.ceil(until / SPOOL_STEP_S);
    for (let step = 0; step < steps; step += 1) {
      const middle = (step + .5) * until / steps;
      const throttle = span > 0 ? lerp(aircraft.s[3], later.s[3], Math.min(1, middle / span)) : aircraft.s[3];
      stepEngine(engine, throttle, 0, 0, until / steps, spec, health);
    }
  }
  return engine.power;
}

function bracket(replay: ReplayFile, time: number): { current: ReplayFrame; next: ReplayFrame; blend: number; index: number } {
  const frames = replay.frames;
  let low = 0;
  let high = frames.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (frames[middle]!.t < time) low = middle + 1;
    else high = middle;
  }
  const index = frames[low]!.t <= time ? low : Math.max(0, low - 1);
  const current = frames[index]!;
  const next = frames[Math.min(index + 1, frames.length - 1)]!;
  const span = next.t - current.t;
  return { current, next, blend: span > 1e-6 ? Math.min(1, Math.max(0, (time - current.t) / span)) : 0, index };
}

export function rebuildState(replay: ReplayFile, time: number): MatchState {
  const { current, next, blend } = bracket(replay, time);
  const frameOf = (id: string) => replay.scenario.airframes?.[id] ?? "f16c";
  return {
    time,
    tick: current.tick,
    finished: false,
    events: replay.events.filter((event) => event.time <= time),
    projectiles: [],
    missiles: (current.missiles ?? []).map(
      ([x, y, z, vx, vy, vz, motor, team, store], index): MissileState => ({
        id: index,
        kind: missileStore(store)?.missile ?? airframe(frameOf(team === 1 ? "red-1" : "blue-1")).missile,
        ...(store ? { store } : {}),
        ownerId: team === 1 ? "red-1" : "blue-1",
        position: new Vector3(x, y, z),
        previousPosition: new Vector3(x, y, z),
        velocity: new Vector3(vx, vy, vz),
        age: 0,
        motorRemainingS: motor === 1 ? MISSILE.burnS : 0,
        massKg: MISSILE.launchMassKg,
        flaresSeen: [],
        chaffSeen: [],
      }),
    ),
    flares: (current.flares ?? []).map(
      ([x, y, z], index): FlareState => ({
        id: index,
        ownerId: "",
        position: new Vector3(x, y, z),
        velocity: new Vector3(),
        age: 0,
      }),
    ),
    chaff: (current.chaff ?? []).map(
      ([x, y, z], index): FlareState => ({
        id: index,
        ownerId: "",
        position: new Vector3(x, y, z),
        velocity: new Vector3(),
        age: 0,
      }),
    ),
    aircraft: current.aircraft.map((frame, index) => {
      const later = next.aircraft[index] ?? frame;
      const [aoaDeg, loadFactor, fuelKg, throttle, afterburner, limiter, departed] = frame.s ?? [
        0, 1, 0, 0, 0, 0, 0,
      ];
      const [missiles, flares, tone] = frame.m ?? [0, 0, 0];
      const position = new Vector3(...lerp3(frame.p, later.p, blend));
      const velocity = new Vector3(...lerp3(frame.v, later.v, blend));
      const air = atmosphere(position.y);

      const spec = airframe(frameOf(frame.id));
      const inventory = replayInventory(replay.scenario, frame);
      const aircraft: AircraftState = {
        id: frame.id,
        team: frame.id.startsWith("red") ? "red" : "blue",
        airframe: spec.id,
        livery: replay.scenario.liveries?.[frame.id],
        position,
        velocity,
        acceleration: new Vector3(),
        orientation: new Quaternion(...slerpish(frame.q, later.q, blend)),
        angularVelocity: new Vector3(),
        controls: { pitch: 0, roll: 0, yaw: 0, throttle, fire: false },
        commandedControls: { pitch: 0, roll: 0, yaw: 0, throttle, fire: false },
        airbrakeTicks: travelAt(frame.brake, later.brake, blend, AIRBRAKE_TICKS),
        flcs: { ...createFlcsState(), ...surfacesAt(frame, later, blend), limiterActive: limiter === 1, departed: departed === 1 },
        engine: {
          power: throttle,
          fuelKg,
          thrustN: 0,
          fuelFlowKgS: 0,
          afterburner: afterburner === 1,
        },
        massKg: spec.mass.emptyKg + fuelKg,
        aoaRad: radians(aoaDeg),
        sideslipRad: 0,
        loadFactor,
        mach: velocity.length() / air.speedOfSoundMps,
        specificExcessPowerMps: 0,
        heightAboveGroundM: heightAboveGround(position.x, position.y, position.z),
        ammo: frame.ammo,
        gunAccumulator: 0,
        gunSpin: 0,
        roundsThisBurst: 0,
        stores: {
          missileStations: missileCount(inventory),
          inventory,
          selected: frame.w ?? missileTypes(inventory)[0],
          missiles,
          flares,
          chaff: frame.c ?? 0,
          missileHeld: false,
          jettisonHeld: false,
          flareHeld: false,
          chaffHeld: false,
          salvoRemaining: 0,
          salvoTimerS: 0,
          launchCooldownS: 0,
        },
        seeker: { tone: SEEKER_TONES[tone] ?? "off", signal: 0, flaresSeen: [] },
        damage: readCondition(frame.d, frame.health),
        alive: frame.alive,
      };
      return aircraft;
    }),
  };
}

function missileCount(inventory: ReturnType<typeof replayInventory>) {
  return inventory.reduce((sum, entry) => sum + (isMissile(entry.store) ? entry.count : 0), 0);
}

function travelAt(from: number | undefined, to: number | undefined, blend: number, limit: number, lower = 0) {
  const travel = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? clamp(value, lower, limit) : 0;
  return lerp(travel(from), travel(to), blend);
}

function surfacesAt(current: ReplayAircraftFrame, next: ReplayAircraftFrame, blend: number) {
  if (!current.u) return;
  const [pitch, roll, yaw] = lerp3(current.u, next.u ?? current.u, blend);
  if (![pitch, roll, yaw].every(v => Number.isFinite(v) && Math.abs(v) <= 1)) return;
  const program = current.program;
  return {
    pitch, roll, yaw, flapFraction: travelAt(current.flap,next.flap,blend,1),
    ...(current.wing ? {
      leadingEdgeRad: travelAt(current.wing[0],next.wing?.[0],blend,radians(34),-radians(2)),
      aileronDroopRad: travelAt(current.wing[1],next.wing?.[1],blend,radians(42)),
      ...(current.wing[2] !== undefined ? {canardBrake: travelAt(current.wing[2],next.wing?.[2],blend,1)} : {}),
    } : {}),
    ...(program ? {flapSetting:program[0],flapMode:program[1],
      ...(program[2] !== undefined ? {approachTrimRad:program[2]} : {})} : {}),
  };
}

function lerp3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function slerpish(
  a: [number, number, number, number],
  b: [number, number, number, number],
  t: number,
): [number, number, number, number] {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  const out: [number, number, number, number] = [
    a[0] + (b[0] * sign - a[0]) * t,
    a[1] + (b[1] * sign - a[1]) * t,
    a[2] + (b[2] * sign - a[2]) * t,
    a[3] + (b[3] * sign - a[3]) * t,
  ];
  const length = Math.hypot(...out) || 1;
  return [out[0] / length, out[1] / length, out[2] / length, out[3] / length];
}
