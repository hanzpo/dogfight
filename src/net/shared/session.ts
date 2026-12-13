import { Quaternion, Vector3 } from "three";
import { createAircraft } from "../../sim/aircraft";
import { airframe, burnsTracer, missileSpec, muzzleFor, type AirframeId, type MissileId } from "../../sim/airframes";
import { atmosphere } from "../../sim/atmosphere";
import { kineticEnergyJ } from "../../sim/ballistics";
import { FLIGHT_DT } from "../../sim/config";
import { wingFrame } from "../../sim/replay";
import {
  applyBlast, applyHit, breakSystems, condition, hitSeverity, hitVolumesFor, lossKind, systemRoll,
  type Condition,
} from "../../sim/damage";
import { falling, type FlightItem } from "../../sim/flight-items";
import { bodyAxes } from "../../sim/flight-model";
import { fireGun, stepProjectiles } from "../../sim/gun";
import { markKinematic } from "../../sim/kinematic";
import { createUndercarriage } from "../../sim/landing-gear";
import { missileName } from "../../sim/missile";
import { Random } from "../../sim/random";
import { GEAR_TICKS, gearExtension } from "../../sim/runway";
import type { SortieState } from "../../sim/sortie";
import { terrainHeight } from "../../sim/terrain";
import { baseById, toWorld } from "../../sim/world";
import { CARRIER_ID } from "../../sim/carrier-layout";
import { TRACER_TRAIL_SECONDS } from "../../sim/tracer";
import type { AircraftState, MatchState } from "../../sim/types";
import { STORES, type StoreId } from "../../sim/weapons/catalog";
import { stepBody } from "../../sim/weapons/ballistics";
import { viewerStations } from "../../viewer/stores";
import type { RemoteGear } from "../../viewer/remote";
import type { ViewerAircraft, ViewerSnapshot } from "../../viewer/types";
import { RoomClock } from "./clock";
import { INTERPOLATION_DELAY_MS, RemoteTrack, type Pose } from "./interpolation";
import {
  SEND_EVERY_MS, serverMessage,
  type FlightEvent, type FlightState, type HitReport, type RosterEntry, type SharedClientMessage,
} from "./protocol";
import { followRoomClock, joinRoomClock } from "./world-clock";

export const RESPAWN_MS = 4_000;
/** A jet nobody has heard from for this long is taken off the screen. */
export const STALE_MS = 5_000;
/** How far apart, one behind the other, jets that start in the air start. */
const SPREAD_M = 400;
const RUNWAY_SPREAD_M = 60;
const PING_EVERY_MS = 1_000;
/** A dead jet's wreck is still sent, but seldom. */
const WRECK_EVERY_MS = 1_000;
/** How far the flight's own clock may stray from the room's before it is put back. */
const CLOCK_SLACK_MS = 100;
const PREFIX = "net-";
const COSMETIC_ID = 1_000_000_000;
const MAX_EVENTS = 64;
/** A gun hit claimed from further than any round flies is not believed. */
const GUN_REACH_M = 5_000;

const scratch = new Vector3();
const offset = new Vector3();
const right = new Vector3();
const up = new Vector3();
const nose = new Vector3();
const otherRight = new Vector3();
const otherUp = new Vector3();
const otherNose = new Vector3();
const centre = new Vector3();
const otherCentre = new Vector3();
const segment = new Vector3();

export interface Remote {
  id: string;
  localId: string;
  entry: RosterEntry;
  track: RemoteTrack;
  heardAt: number;
  /** The jet as the local simulation sees it in a fight: placed every tick, never flown. */
  puppet: AircraftState;
  /** The same jet firing its gun where nothing can be hit, for its tracers. */
  gunner: AircraftState;
  view: ViewerAircraft & { position: [number, number, number]; orientation: [number, number, number, number] };
  gear: RemoteGear;
  stations?: ViewerAircraft["stations"];
  pose: Pose;
  events: FlightEvent[];
  missiles: Map<number, [number, number, number]>;
  velocity: [number, number, number];
  current?: FlightState;
}

function round(value: number, places: number): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

function triple(vector: { x: number; y: number; z: number }, places: number): [number, number, number] {
  return [round(vector.x, places), round(vector.y, places), round(vector.z, places)];
}

/** The body axes, right, up and nose, without making new vectors. */
function axesOf(orientation: Quaternion, r: Vector3, u: Vector3, n: Vector3): void {
  r.set(-1, 0, 0).applyQuaternion(orientation);
  u.set(0, 1, 0).applyQuaternion(orientation);
  n.set(0, 0, 1).applyQuaternion(orientation);
}

function storeRadius(store: StoreId): number {
  const entry = STORES[store];
  return entry.kind === "bomb" ? entry.lethalRadiusM : entry.kind === "rockets" ? entry.rocket.lethalRadiusM : 0;
}

function storeName(store: StoreId): string {
  const entry = STORES[store];
  return entry.kind === "rockets" ? entry.rocket.name : entry.name;
}

function placeJet(jet: AircraftState, pose: Pose, current: FlightState): void {
  jet.position.copy(pose.position);
  jet.orientation.copy(pose.orientation);
  jet.velocity.copy(pose.velocity);
  jet.angularVelocity.fromArray(current.w);
}

/** The puppet's damage and life put back to what its owner last said, in place. */
function settleCondition(jet: AircraftState, current: FlightState): void {
  const damage = jet.damage;
  const parts = damage.subsystems;
  const c = current.c;
  damage.integrity = current.i;
  damage.hitsTaken = c ? 1 : 0;
  damage.pilotIncapacitated = false;
  damage.radar = 1;
  damage.hudFailedAt = undefined;
  parts["left-wing"] = c ? c[0] : 1;
  parts["right-wing"] = c ? c[1] : 1;
  parts.tail = c ? c[2] : 1;
  parts.engine = c ? c[3] : 1;
  parts["forward-fuselage"] = c ? c[4] : 1;
  parts.cockpit = c ? c[5] : 1;
  damage.fuelLeakKgS = c ? c[6] : 0;
  damage.fire = c ? c[7] : 0;
  jet.alive = current.alive;
  jet.destroyedBy = jet.destroyedReason = jet.destroyedWeapon = jet.lastHit = undefined;
}

/**
 * Jets that start in the air start one behind the other, by seat, and jets
 * lined up on a runway one ahead of the other, so nobody starts inside anybody.
 */
function spreadStart(state: SortieState, seat: number): void {
  const jet = state.aircraft[0]!;
  if (seat <= 0) return;
  const s = state.sortie;
  if (jet.velocity.lengthSq() < 1) {
    if (s.carrier?.onDeck || s.homeBase === CARRIER_ID) return;
    const base = baseById(s.homeBase);
    const line = toWorld(base, 0, base.halfLength - 110);
    if (Math.hypot(jet.position.x - line.x, jet.position.z - line.z) > 5) return;
    jet.position.addScaledVector(scratch.set(0, 0, 1).applyQuaternion(jet.orientation).setY(0).normalize(), RUNWAY_SPREAD_M * seat);
    return;
  }
  scratch.copy(jet.velocity).normalize();
  jet.position.addScaledVector(scratch, -SPREAD_M * seat);
  jet.position.y += SPREAD_M * seat * Math.tan((3 * Math.PI) / 180);
}

function puppetFor(id: string, frame: AirframeId): AircraftState {
  const jet = createAircraft({ id, team: "red", position: new Vector3(), headingDeg: 0 }, frame, { weapons: "guns" });
  jet.stores.missiles = 0;
  jet.stores.missileStations = 0;
  jet.stores.flares = 0;
  jet.stores.chaff = 0;
  return jet;
}

/**
 * This player's side of a shared free flight. The flight itself is the
 * ordinary single-player one; this sits beside it. It tells the room where
 * the jet is and what it fires, draws the others where the room says they
 * are, and in a fight lets the local weapons see and hit them.
 *
 * Nothing here knows about sockets or frames: messages come in through
 * `receive`, time through every call, so a test can fly a session in memory.
 */
export class SharedFlight {
  readonly clock = new RoomClock();
  you?: string;
  code?: string;
  open = false;
  host?: string;
  combat = false;
  roster: RosterEntry[] = [];
  error?: string;
  readonly remotes = new Map<string, Remote>();
  /** The flight being flown, once it has started. */
  flight?: SortieState;
  displayTime = 0;
  /** Set when the roster changes, for the page to pick up. */
  rosterVersion = 0;

  private life = 0;
  private pings = new Map<number, number>();
  private pingId = 0;
  private lastPingAt = -Infinity;
  private lastSentAt = -Infinity;
  private lastFrameAt?: number;
  private storesKey = "";
  private eventMark = 0;
  private itemMark = 0;
  private flareMark = 0;
  private chaffMark = 0;
  private wasAlive = true;
  private collidedWith?: string;
  private settled = false;
  private readonly ownMissiles = new Map<number, { kind: MissileId; store?: StoreId; position: Vector3 }>();
  private readonly ownItems = new Map<number, { store: StoreId; position: Vector3 }>();
  private readonly cosmetic: MatchState = {
    time: 0, tick: 0, aircraft: [], projectiles: [], missiles: [], flares: [], chaff: [], events: [], finished: false,
  };
  private readonly items: FlightItem[] = [];
  private readonly rng = new Random(0x5ea7);
  private cosmeticId = COSMETIC_ID;
  private impacts: Array<[number, number, number, number?]> = [];
  private bursts: NonNullable<ViewerSnapshot["bursts"]> = [];
  private decorated?: { snapshot: ViewerSnapshot; aircraft: number; tracers: number; missiles: number; items: number };

  constructor(
    private readonly send: (message: SharedClientMessage) => void,
    private readonly random: () => number = Math.random,
  ) {}

  get isHost(): boolean {
    return this.you !== undefined && this.host === this.you;
  }

  /** A message from the room, checked field by field before anything uses it. */
  receive(raw: unknown, localNow: number): void {
    const parsed = serverMessage.safeParse(raw);
    if (!parsed.success) return;
    const message = parsed.data;
    switch (message.type) {
      case "welcome":
        this.you = message.you;
        this.clock.start(message.time, localNow);
        this.applyRoster(message);
        break;
      case "roster":
        this.applyRoster(message);
        break;
      case "state": {
        const remote = this.remotes.get(message.from);
        const [x, y, z, w] = message.state.q;
        const norm = Math.hypot(x, y, z, w);
        if (!remote || norm < 0.9 || norm > 1.1) return;
        if (remote.track.push(message.state)) remote.heardAt = localNow;
        break;
      }
      case "stores": {
        const remote = this.remotes.get(message.from);
        if (remote) remote.stations = viewerStations(message.stations);
        break;
      }
      case "event": {
        const remote = this.remotes.get(message.from);
        if (!remote) return;
        remote.events.push(message.event);
        if (remote.events.length > MAX_EVENTS) remote.events.shift();
        break;
      }
      case "hit": {
        const remote = this.remotes.get(message.from);
        if (remote) this.takeHit(remote, message.hit);
        break;
      }
      case "collide": {
        const remote = this.remotes.get(message.from);
        if (remote) this.collide(remote);
        break;
      }
      case "pong": {
        const sentAt = this.pings.get(message.id);
        this.pings.delete(message.id);
        if (sentAt !== undefined) this.clock.pong(sentAt, message.time, localNow);
        break;
      }
      case "error":
        this.error = message.message;
        break;
    }
  }

  private applyRoster(message: { code: string; public: boolean; host?: string; combat: boolean; players: RosterEntry[] }): void {
    this.code = message.code;
    this.open = message.public;
    this.host = message.host;
    this.combat = message.combat;
    this.roster = message.players;
    this.rosterVersion += 1;
    const present = new Set<string>();
    for (const entry of message.players) {
      if (entry.id === this.you) continue;
      present.add(entry.id);
      const known = this.remotes.get(entry.id);
      if (known && known.entry.airframe === entry.airframe) {
        known.entry = entry;
        known.view.livery = entry.livery;
        continue;
      }
      this.remotes.set(entry.id, this.makeRemote(entry, known));
    }
    for (const id of this.remotes.keys()) if (!present.has(id)) this.remotes.delete(id);
  }

  private makeRemote(entry: RosterEntry, previous?: Remote): Remote {
    const localId = PREFIX + entry.id;
    const gear: RemoteGear = { ...createUndercarriage() };
    return {
      id: entry.id,
      localId,
      entry,
      track: previous?.track ?? new RemoteTrack(),
      heardAt: previous?.heardAt ?? -Infinity,
      puppet: (() => {
        const jet = puppetFor(localId, entry.airframe);
        markKinematic(jet);
        jet.ammo = 0;
        return jet;
      })(),
      gunner: puppetFor(localId, entry.airframe),
      view: {
        id: localId,
        team: "blue",
        airframe: entry.airframe,
        livery: entry.livery,
        position: [0, 0, 0],
        orientation: [0, 0, 0, 1],
        alive: true,
        velocity: [0, 0, 0],
        angularVelocity: [0, 0, 0],
        surfaces: { pitch: 0, roll: 0, yaw: 0, flapFraction: 0 },
        gear,
      },
      gear,
      stations: previous?.stations,
      pose: { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() },
      events: [],
      missiles: new Map(),
      velocity: [0, 0, 0],
    };
  }

  /** Pings the room every second: the clock, and proof this player is still here. */
  heartbeat(localNow: number): void {
    if (localNow - this.lastPingAt < PING_EVERY_MS) return;
    this.lastPingAt = localNow;
    this.pings.set(++this.pingId, localNow);
    if (this.pings.size > 10) this.pings.delete(this.pings.keys().next().value!);
    this.send({ type: "ping", id: this.pingId });
  }

  setCombat(on: boolean): void {
    if (this.isHost && !this.open) this.send({ type: "combat", on });
  }

  /** Remote jets that should be on screen now. */
  others(localNow: number): Remote[] {
    return [...this.remotes.values()].filter((remote) => this.visible(remote, localNow));
  }

  private visible(remote: Remote, localNow: number): boolean {
    return remote.entry.flying && !remote.track.empty && localNow - remote.heardAt < STALE_MS;
  }

  /** A new flight, or the same one again after a loss: on the room's clock, and a fresh life. */
  spawn(state: SortieState, localNow: number): void {
    joinRoomClock(state, this.clock.now(localNow));
    spreadStart(state, Number(this.you?.slice(1) ?? 1) - 1);
    this.flight = state;
    this.life += 1;
    this.eventMark = state.events.length;
    this.itemMark = this.flareMark = this.chaffMark = state.sortie.shotSequence;
    this.wasAlive = true;
    this.collidedWith = undefined;
    this.settled = false;
    this.storesKey = "";
    this.lastSentAt = -Infinity;
    this.ownMissiles.clear();
    this.ownItems.clear();
  }

  /** Where the other jets are for the tick about to be flown, and the fight's view of them. */
  beforeTick(state: SortieState): void {
    const time = (state.time + FLIGHT_DT) * 1000 - INTERPOLATION_DELAY_MS;
    const now = this.lastFrameAt ?? 0;
    for (const remote of this.remotes.values()) {
      const shown = this.visible(remote, now);
      const current = shown ? this.place(remote, time) : undefined;
      remote.current = current;
      if (current) this.fireCosmetic(remote, current);
      this.drainEvents(remote, time, state);
    }
    this.seatPuppets(state, now);
    this.flyCosmetic();
    this.trackOwn(state);
  }

  private place(remote: Remote, time: number): FlightState | undefined {
    const pose = remote.track.sample(time, remote.pose);
    const current = remote.track.stateAt(time);
    if (!pose || !current) return undefined;
    placeJet(remote.puppet, pose, current);
    placeJet(remote.gunner, pose, current);
    const puppet = remote.puppet;
    puppet.engine.power = current.pw;
    puppet.engine.afterburner = current.ab;
    puppet.controls.throttle = current.th;
    puppet.mach = pose.velocity.length() / atmosphere(pose.position.y).speedOfSoundMps;
    settleCondition(puppet, current);
    remote.gunner.ammo = current.ammo;
    return current;
  }

  /** In a fight, the other jets are in the local world as targets; otherwise they are only drawn. */
  private seatPuppets(state: SortieState, now: number): void {
    const aircraft = state.aircraft;
    let kept = 0;
    for (let index = 0; index < aircraft.length; index += 1) {
      const jet = aircraft[index]!;
      if (jet.id.startsWith(PREFIX)) {
        const remote = this.remotes.get(jet.id.slice(PREFIX.length));
        if (!this.combat || !remote || remote.puppet !== jet || !this.visible(remote, now) || !remote.current?.alive) continue;
      }
      aircraft[kept++] = jet;
    }
    aircraft.length = kept;
    if (!this.combat) return;
    for (const remote of this.remotes.values()) {
      if (!remote.current?.alive || !this.visible(remote, now)) continue;
      if (!aircraft.includes(remote.puppet)) aircraft.push(remote.puppet);
    }
  }

  private fireCosmetic(remote: Remote, current: FlightState): void {
    const gunner = remote.gunner;
    gunner.alive = current.alive;
    fireGun(this.cosmetic, gunner, FLIGHT_DT, this.rng, () => ++this.cosmeticId, current.gun && current.alive);
    gunner.pendingShot = false;
  }

  private flyCosmetic(): void {
    const world = this.cosmetic;
    world.events.length = 0;
    if (world.projectiles.length) stepProjectiles(world, FLIGHT_DT, this.rng);
    world.events.length = 0;
    let kept = 0;
    for (const item of this.items) {
      item.previousPosition.copy(item.position);
      stepBody(item, falling(item), FLIGHT_DT);
      item.age += FLIGHT_DT;
      if (item.age < 90 && item.position.y > terrainHeight(item.position.x, item.position.z)) this.items[kept++] = item;
    }
    this.items.length = kept;
  }

  /** Their events, each when the jet on screen reaches the moment it happened. */
  private drainEvents(remote: Remote, time: number, state?: SortieState): void {
    while (remote.events.length && remote.events[0]!.t <= time) {
      const event = remote.events.shift()!;
      switch (event.e) {
        case "flare": {
          const list = event.chaff ? state?.chaff : state?.flares;
          list?.push({
            id: ++this.cosmeticId, ownerId: remote.localId,
            position: new Vector3().fromArray(event.p), velocity: new Vector3().fromArray(event.v), age: 0,
          });
          break;
        }
        case "release": {
          const kind = STORES[event.store].kind === "rockets" ? "rocket" : "bomb";
          if (STORES[event.store].kind !== "rockets" && STORES[event.store].kind !== "bomb") break;
          const position = new Vector3().fromArray(event.p);
          this.items.push({
            id: ++this.cosmeticId, kind, store: event.store, position, previousPosition: position.clone(),
            velocity: new Vector3().fromArray(event.v), age: 0,
          });
          break;
        }
        case "boom": {
          this.impacts.push([event.p[0], event.p[1], event.p[2], event.r]);
          let nearest = -1;
          let distance = 60;
          for (let index = 0; index < this.items.length; index += 1) {
            const gap = this.items[index]!.position.distanceTo(scratch.fromArray(event.p));
            if (gap < distance) {
              distance = gap;
              nearest = index;
            }
          }
          if (nearest >= 0) this.items.splice(nearest, 1);
          break;
        }
        case "crash":
          this.impacts.push([event.p[0], event.p[1], event.p[2], 18]);
          break;
      }
    }
  }

  private trackOwn(state: SortieState): void {
    const jet = state.aircraft[0]!;
    this.ownMissiles.clear();
    for (const missile of state.missiles) {
      if (missile.ownerId !== jet.id) continue;
      this.ownMissiles.set(missile.id, {
        kind: missile.kind, ...(missile.store ? { store: missile.store } : {}), position: missile.position.clone(),
      });
    }
    this.ownItems.clear();
    for (const item of state.sortie.items) this.ownItems.set(item.id, { store: item.store, position: item.position.clone() });
  }

  /** What the tick just flown did to the others, and what they should see of it. */
  afterTick(state: SortieState): void {
    const jet = state.aircraft[0]!;
    if (this.combat) this.strikeInFlight(state);
    for (let index = this.eventMark; index < state.events.length; index += 1) {
      const event = state.events[index]!;
      if (event.actorId !== jet.id) continue;
      const target = event.targetId?.startsWith(PREFIX) ? this.remotes.get(event.targetId.slice(PREFIX.length)) : undefined;
      if (event.type === "hit" && target && event.subsystem) {
        const energy = Number.parseFloat(event.detail ?? "") * 1000;
        this.report(target, { k: "gun", part: event.subsystem, energy: Number.isFinite(energy) ? Math.max(0, energy) : 0, roll: this.random() });
      } else if (event.type === "missile-detonation" && target && event.position) {
        this.reportMissile(state, target, event.position);
      } else if (event.type === "detonation" && event.position) {
        this.reportGround(state, event.position);
        this.send({ type: "event", event: { e: "boom", t: state.time * 1000, p: event.position.map((value) => round(value, 1)) as [number, number, number], r: Math.min(1_000, event.radiusM ?? 10) } });
      }
    }
    this.eventMark = state.events.length;
    this.announce(state);
    this.checkCollisions(state);
    this.restore();
    if (state.finished && !this.settled) this.settle(state);
  }

  private report(remote: Remote, hit: HitReport): void {
    if (this.combat) this.send({ type: "hit", to: remote.id, hit });
  }

  private bodyOffset(remote: Remote, burst: readonly number[]): [number, number, number] {
    axesOf(remote.puppet.orientation, right, up, nose);
    offset.fromArray(burst).sub(remote.puppet.position);
    return [round(offset.dot(right), 2), round(offset.dot(up), 2), round(offset.dot(nose), 2)];
  }

  private reportMissile(state: SortieState, remote: Remote, burst: readonly number[]): void {
    let best: { kind: MissileId; store?: StoreId } | undefined;
    let distance = Infinity;
    for (const [id, missile] of this.ownMissiles) {
      if (state.missiles.some((flying) => flying.id === id)) continue;
      const gap = missile.position.distanceTo(scratch.fromArray(burst));
      if (gap < distance) {
        distance = gap;
        best = missile;
      }
    }
    if (!best) return;
    this.report(remote, {
      k: "blast", missile: best.kind, ...(best.store ? { store: best.store } : {}), offset: this.bodyOffset(remote, burst), roll: this.random(),
    });
  }

  private reportGround(state: SortieState, burst: readonly number[]): void {
    if (!this.combat) return;
    let store: StoreId | undefined;
    let distance = Infinity;
    for (const [id, item] of this.ownItems) {
      if (state.sortie.items.some((flying) => flying.id === id)) continue;
      const gap = item.position.distanceTo(scratch.fromArray(burst));
      if (gap < distance) {
        distance = gap;
        store = item.store;
      }
    }
    if (!store) return;
    const radius = storeRadius(store);
    for (const remote of this.remotes.values()) {
      if (!remote.current?.alive) continue;
      const hull = hitVolumesFor(airframe(remote.entry.airframe)).hullRadiusM;
      if (remote.puppet.position.distanceTo(scratch.fromArray(burst)) > radius + hull) continue;
      this.report(remote, { k: "blast", store, offset: this.bodyOffset(remote, burst), roll: this.random() });
    }
  }

  /** A bomb or rocket of ours that passed through another jet goes off there. */
  private strikeInFlight(state: SortieState): void {
    const items = state.sortie.items;
    const jet = state.aircraft[0]!;
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index]!;
      for (const remote of this.remotes.values()) {
        if (!remote.current?.alive) continue;
        const hull = hitVolumesFor(airframe(remote.entry.airframe)).hullRadiusM;
        segment.copy(item.position).sub(item.previousPosition);
        const length = Math.max(segment.lengthSq(), 1e-9);
        const along = Math.max(0, Math.min(1, offset.copy(remote.puppet.position).sub(item.previousPosition).dot(segment) / length));
        scratch.copy(item.previousPosition).addScaledVector(segment, along);
        if (scratch.distanceTo(remote.puppet.position) > hull) continue;
        items.splice(index, 1);
        state.events.push({
          time: state.time, type: "detonation", actorId: jet.id, position: scratch.toArray() as [number, number, number],
          detail: storeName(item.store), radiusM: storeRadius(item.store),
        });
        break;
      }
    }
  }

  /** Releases, flares and chaff of ours since the last tick, and our own loss. */
  private announce(state: SortieState): void {
    const jet = state.aircraft[0]!;
    const t = state.time * 1000;
    for (const item of state.sortie.items) {
      if (item.id <= this.itemMark) continue;
      this.itemMark = item.id;
      this.send({ type: "event", event: { e: "release", t, id: item.id, store: item.store, p: triple(item.position, 2), v: triple(item.velocity, 2) } });
    }
    for (const [list, chaff] of [[state.flares, false], [state.chaff, true]] as const) {
      let mark = chaff ? this.chaffMark : this.flareMark;
      for (const flare of list) {
        if (flare.ownerId !== jet.id || flare.id <= mark) continue;
        mark = flare.id;
        this.send({ type: "event", event: { e: "flare", t, chaff, p: triple(flare.position, 2), v: triple(flare.velocity, 2) } });
      }
      if (chaff) this.chaffMark = mark;
      else this.flareMark = mark;
    }
    if (this.wasAlive && !jet.alive) {
      this.wasAlive = false;
      this.send({ type: "event", event: { e: "crash", t, p: triple(jet.position, 1) } });
    }
  }

  private checkCollisions(state: SortieState): void {
    const jet = state.aircraft[0]!;
    if (!jet.alive || state.finished || this.collidedWith || state.sortie.weightOnWheels) return;
    const mine = hitVolumesFor(airframe(jet.airframe));
    axesOf(jet.orientation, right, up, nose);
    for (const remote of this.remotes.values()) {
      if (!remote.current?.alive || remote.current.wc.some((compression) => compression > 0)) continue;
      const theirs = hitVolumesFor(airframe(remote.entry.airframe));
      const other = remote.puppet;
      if (other.position.distanceTo(jet.position) > mine.hullRadiusM + theirs.hullRadiusM) continue;
      axesOf(other.orientation, otherRight, otherUp, otherNose);
      let touching = false;
      for (const a of mine.volumes) {
        centre.copy(jet.position).addScaledVector(right, a.offset[0]).addScaledVector(up, a.offset[1]).addScaledVector(nose, a.offset[2]);
        for (const b of theirs.volumes) {
          otherCentre.copy(other.position)
            .addScaledVector(otherRight, b.offset[0]).addScaledVector(otherUp, b.offset[1]).addScaledVector(otherNose, b.offset[2]);
          if (centre.distanceTo(otherCentre) < a.radiusM + b.radiusM) touching = true;
        }
      }
      if (!touching) continue;
      this.send({ type: "collide", to: remote.id });
      this.collide(remote);
      return;
    }
  }

  private collide(remote: Remote): void {
    const state = this.flight;
    const jet = state?.aircraft[0];
    if (!state || !jet?.alive || state.finished || this.collidedWith) return;
    this.collidedWith = remote.entry.name;
    jet.lastHit = undefined;
    jet.damage.integrity = 0;
  }

  /** After the fight has had its way with the puppets, back to what their owners say. */
  private restore(): void {
    for (const remote of this.remotes.values()) {
      const current = remote.current;
      if (!current) continue;
      settleCondition(remote.puppet, current);
    }
  }

  private settle(state: SortieState): void {
    this.settled = true;
    const jet = state.aircraft[0]!;
    if (this.collidedWith) {
      state.finishReason = `Collided with ${this.collidedWith}.`;
      return;
    }
    const by = jet.destroyedBy?.startsWith(PREFIX) ? this.remotes.get(jet.destroyedBy.slice(PREFIX.length)) : undefined;
    if (by) state.finishReason = `Shot down by ${by.entry.name}.`;
  }

  /** Another player's round, missile, rocket or bomb, through the same damage code a local one uses. */
  private takeHit(remote: Remote, hit: HitReport): void {
    const state = this.flight;
    const jet = state?.aircraft[0];
    if (!this.combat || !state || !jet?.alive || state.finished) return;
    const volumes = hitVolumesFor(airframe(jet.airframe)).volumes;
    const by = remote.localId;
    if (hit.k === "gun") {
      if (remote.puppet.position.distanceTo(jet.position) > GUN_REACH_M) return;
      const gun = airframe(remote.entry.airframe).gun;
      const volume = volumes.find((candidate) => candidate.subsystem === hit.part);
      if (!volume) return;
      const fraction = Math.min(1.2, hit.energy / kineticEnergyJ(gun.muzzleVelocityMps, gun));
      applyHit(jet.damage, volume, fraction, hit.roll, gun.damageScale);
      breakSystems(jet, hit.part, hitSeverity(fraction, gun.damageScale), systemRoll(hit.roll), state.time);
      jet.lastHit = { kind: "gun", name: gun.name, by, time: state.time };
      state.events.push({ time: state.time, type: "hit", actorId: by, targetId: jet.id, subsystem: hit.part, detail: `${Math.round(hit.energy / 1000)} kJ` });
      return;
    }
    const radius = hit.missile ? missileSpec(hit.missile).lethalRadiusM : hit.store ? storeRadius(hit.store) : 0;
    const hull = hitVolumesFor(airframe(jet.airframe)).hullRadiusM;
    if (!radius || Math.hypot(...hit.offset) > radius + hull) return;
    const axes = bodyAxes(jet.orientation);
    const burst = jet.position.clone()
      .addScaledVector(axes.right, hit.offset[0]).addScaledVector(axes.up, hit.offset[1]).addScaledVector(axes.nose, hit.offset[2]);
    const loss = applyBlast(
      jet.damage, burst, jet.position, axes.right, axes.up, axes.nose, radius, hit.roll, volumes,
      (volume, severity, index) => breakSystems(jet, volume.subsystem, severity, systemRoll(hit.roll, index + 1), state.time),
    );
    if (loss <= 0) return;
    const name = hit.missile ? missileName({ kind: hit.missile, ...(hit.store ? { store: hit.store } : {}) }) : storeName(hit.store!);
    jet.lastHit = { kind: "missile", name, by, time: state.time };
    state.events.push({ time: state.time, type: "hit", actorId: by, targetId: jet.id, detail: `${name} blast`, position: burst.toArray() as [number, number, number] });
  }

  /**
   * Once a frame: keeps the flight on the room's clock, sends where the jet
   * is about twenty times a second, and moves the others along.
   */
  frame(localNow: number, state: SortieState | undefined, accumulatorS: number, paused: boolean): void {
    this.heartbeat(localNow);
    const seconds = this.lastFrameAt === undefined ? 0 : Math.min(0.1, (localNow - this.lastFrameAt) / 1000);
    this.lastFrameAt = localNow;
    for (const remote of this.remotes.values()) remote.track.decay(seconds);
    const roomNow = this.clock.now(localNow);
    const running = !!state && state === this.flight && !paused && !state.finished;
    if (running && Math.abs((state.time + accumulatorS) * 1000 - roomNow) > CLOCK_SLACK_MS) {
      followRoomClock(state, roomNow - accumulatorS * 1000);
    }
    this.displayTime = running ? (state.time + accumulatorS) * 1000 - INTERPOLATION_DELAY_MS : roomNow - INTERPOLATION_DELAY_MS;
    if (!running) for (const remote of this.remotes.values()) this.drainEvents(remote, this.displayTime);
    if (!state || state !== this.flight || paused) return;
    const every = state.finished ? WRECK_EVERY_MS : SEND_EVERY_MS;
    if (localNow - this.lastSentAt < every) return;
    this.lastSentAt = localNow;
    this.sendStores(state);
    this.send({ type: "state", state: this.ownState(state) });
  }

  private sendStores(state: SortieState): void {
    const inventory = state.sortie.stores.inventory;
    let key = "";
    for (const entry of inventory) key += `${entry.station}${entry.remaining}${entry.jettisoned ? "j" : ""},`;
    if (key === this.storesKey) return;
    this.storesKey = key;
    this.send({
      type: "stores",
      stations: inventory.slice(0, 16).map((entry) => ({
        station: entry.station, store: entry.store, count: Math.min(64, entry.count), remaining: Math.min(64, entry.remaining),
        ...(entry.jettisoned ? { jettisoned: true } : {}),
      })),
    });
  }

  ownState(state: SortieState): FlightState {
    const jet = state.aircraft[0]!;
    const s = state.sortie;
    const loss = lossKind(jet);
    const damage = condition(jet.damage);
    const wheel = (index: number) => round(((s.wheelAngle[index] ?? 0) % (2 * Math.PI)), 3);
    return {
      t: round(state.time * 1000, 1),
      life: this.life,
      p: triple(jet.position, 2),
      q: [round(jet.orientation.x, 5), round(jet.orientation.y, 5), round(jet.orientation.z, 5), round(jet.orientation.w, 5)],
      v: triple(jet.velocity, 2),
      w: triple(jet.angularVelocity, 3),
      s: [round(jet.flcs.pitch, 3), round(jet.flcs.roll, 3), round(jet.flcs.yaw, 3), round(Math.min(1, Math.max(0, jet.flcs.flapFraction ?? 0)), 3)],
      ...(jet.flcs.leadingEdgeRad !== undefined
        ? {wing:wingFrame(jet.flcs.leadingEdgeRad,jet.flcs.aileronDroopRad,jet.flcs.canardBrake)} : {}),
      th: round(Math.min(1, Math.max(0, jet.controls.throttle)), 3),
      pw: round(Math.min(2, Math.max(0, jet.engine.power)), 3),
      ab: jet.engine.afterburner,
      g: round(Math.min(1, Math.max(0, gearExtension(s))), 3),
      wc: [round(s.compression[0] ?? 0, 3), round(s.compression[1] ?? 0, 3), round(s.compression[2] ?? 0, 3)],
      wa: [wheel(0), wheel(1), wheel(2)],
      sr: round(Math.max(-4, Math.min(4, s.steering)), 3),
      br: Math.min(1_000, Math.max(0, Math.round(jet.airbrakeTicks))),
      ...(s.carrier && jet.airframe === "fa18c" ? { hk: round(s.carrier.hookAngle, 3) } : {}),
      gun: jet.alive && jet.roundsThisBurst > 0,
      ammo: Math.min(10_000, Math.max(0, jet.ammo)),
      i: round(Math.min(1, Math.max(0, jet.damage.integrity)), 3),
      ...(damage ? { c: damage.map((value, index) => round(index < 6 ? Math.min(1, Math.max(0, value)) : Math.min(1e3, Math.max(-1e3, value)), 3)) as Condition } : {}),
      fuel: round(Math.min(1e5, Math.max(0, jet.engine.fuelKg)), 0),
      alive: jet.alive,
      ...(loss ? { loss } : {}),
      m: state.missiles.filter((missile) => missile.ownerId === jet.id).slice(0, 8).map((missile) => ({
        id: missile.id % 1e9, k: missile.kind, ...(missile.store ? { st: missile.store } : {}),
        p: triple(missile.position, 1), v: triple(missile.velocity, 1), motor: missile.motorRemainingS > 0,
      })),
    };
  }

  /**
   * The other jets and what they fire, added to the frame the viewer draws.
   * The same snapshot may come back while the flight is still, so what was
   * added last time is taken off first.
   */
  decorate(snapshot: ViewerSnapshot, localNow: number): void {
    const fresh = this.decorated?.snapshot !== snapshot;
    const items = snapshot.sortie?.items;
    if (!fresh && this.decorated) {
      snapshot.aircraft.length = this.decorated.aircraft;
      snapshot.tracers.length = this.decorated.tracers;
      if (snapshot.missiles) snapshot.missiles.length = this.decorated.missiles;
      if (items) items.length = this.decorated.items;
    } else {
      let kept = 0;
      for (const aircraft of snapshot.aircraft) if (!aircraft.id.startsWith(PREFIX)) snapshot.aircraft[kept++] = aircraft;
      snapshot.aircraft.length = kept;
      this.decorated = {
        snapshot, aircraft: kept, tracers: snapshot.tracers.length, missiles: snapshot.missiles?.length ?? 0, items: items?.length ?? 0,
      };
    }
    const time = this.displayTime;
    const dead = this.flight?.finished === true;
    for (const remote of this.remotes.values()) {
      if (!this.visible(remote, localNow)) continue;
      const pose = remote.track.sample(time, remote.pose);
      const current = remote.track.stateAt(time);
      if (!pose || !current) continue;
      this.fill(remote, pose, current, dead);
      snapshot.aircraft.push(remote.view);
      this.addMissiles(snapshot, remote, current, time);
    }
    for (const shot of this.cosmetic.projectiles) {
      const owner = this.remotes.get(shot.ownerId.slice(PREFIX.length));
      if (!owner || !burnsTracer(airframe(owner.entry.airframe).gun, shot.id, shot.age)) continue;
      const speed = shot.velocity.length();
      const trail = Math.min(TRACER_TRAIL_SECONDS * speed, speed * shot.age) / Math.max(speed, 1e-6);
      snapshot.tracers.push({
        from: [shot.position.x - shot.velocity.x * trail, shot.position.y - shot.velocity.y * trail, shot.position.z - shot.velocity.z * trail],
        to: [shot.position.x, shot.position.y, shot.position.z],
      });
    }
    if (items) for (const item of this.items) items.push(item);
    if (fresh && (this.impacts.length || this.bursts.length)) {
      snapshot.impacts = [...(snapshot.impacts ?? []), ...this.impacts];
      snapshot.bursts = [...(snapshot.bursts ?? []), ...this.bursts.map((burst) => ({ ...burst, time: snapshot.time }))];
      this.impacts = [];
      this.bursts = [];
    }
  }

  private fill(remote: Remote, pose: Pose, current: FlightState, dead: boolean): void {
    const view = remote.view;
    const frame = airframe(remote.entry.airframe);
    pose.position.toArray(view.position);
    pose.orientation.toArray(view.orientation);
    view.team = this.combat ? "red" : "blue";
    view.alive = current.alive;
    view.afterburner = current.ab;
    view.enginePower = current.pw;
    view.integrity = current.i;
    view.fuelKg = current.fuel;
    view.condition = current.c as Condition | undefined;
    view.loss = current.loss;
    view.velocity = dead ? undefined : (pose.velocity.toArray(remote.velocity) as [number, number, number]);
    if (view.angularVelocity) {
      view.angularVelocity[0] = current.w[0];
      view.angularVelocity[1] = current.w[1];
      view.angularVelocity[2] = current.w[2];
    }
    view.airbrakeTicks = current.br;
    const surfaces = view.surfaces!;
    surfaces.pitch = current.s[0];
    surfaces.roll = current.s[1];
    surfaces.yaw = current.s[2];
    surfaces.flapFraction = current.s[3];
    surfaces.leadingEdgeRad = current.wing?.[0];
    surfaces.aileronDroopRad = current.wing?.[1];
    surfaces.canardBrake = current.wing?.[2];
    view.muzzle = current.gun && current.alive ? muzzleFor(frame, current.ammo + 1) : undefined;
    view.stations = remote.stations;
    const gear = remote.gear;
    gear.gearTicks = current.g * GEAR_TICKS;
    gear.gearDown = current.g > 0.5;
    for (let index = 0; index < 3; index += 1) {
      gear.compression[index] = current.wc[index]!;
      gear.wheelAngle[index] = current.wa[index]!;
    }
    gear.steering = current.sr;
    gear.hook = current.hk;
  }

  private addMissiles(snapshot: ViewerSnapshot, remote: Remote, current: FlightState, time: number): void {
    const ahead = Math.max(0, time - current.t) / 1000;
    const seen = remote.missiles;
    const list = (snapshot.missiles ??= []);
    const slot = Number(remote.id.slice(1)) || 0;
    for (const missile of current.m) {
      const position: [number, number, number] = [
        missile.p[0] + missile.v[0] * ahead, missile.p[1] + missile.v[1] * ahead, missile.p[2] + missile.v[2] * ahead,
      ];
      seen.set(missile.id, position);
      list.push({
        id: COSMETIC_ID + slot * 10_000_000 + (missile.id % 10_000_000), position, velocity: missile.v, motor: missile.motor,
        kind: missile.k, ...(missile.st ? { store: missile.st } : {}),
      });
    }
    for (const [id, position] of seen) {
      if (current.m.some((missile) => missile.id === id)) continue;
      seen.delete(id);
      if (this.nearAnyJet(position, 60)) this.bursts.push({ position, time: 0, kind: "warhead" });
    }
  }

  private nearAnyJet(position: readonly number[], metres: number): boolean {
    scratch.fromArray(position);
    const jet = this.flight?.aircraft[0];
    if (jet && jet.position.distanceTo(scratch) < metres) return true;
    for (const remote of this.remotes.values()) if (remote.pose.position.distanceTo(scratch) < metres) return true;
    return false;
  }

  /** The others as the page lists them: name, jet and distance, nearest first. */
  listing(localNow: number): Array<{ id: string; name: string; airframe: AirframeId; distanceM?: number; flying: boolean }> {
    const jet = this.flight?.aircraft[0];
    return this.roster.filter((entry) => entry.id !== this.you).map((entry) => {
      const remote = this.remotes.get(entry.id);
      const shown = remote && this.visible(remote, localNow);
      return {
        id: entry.id,
        name: entry.name,
        airframe: entry.airframe,
        flying: !!shown,
        ...(shown && jet ? { distanceM: remote.pose.position.distanceTo(jet.position) } : {}),
      };
    }).sort((a, b) => (a.distanceM ?? Infinity) - (b.distanceM ?? Infinity));
  }

  /** The others on the flight map: where each is, which way it points, and its name. */
  marks(own?: AircraftState): Array<{ x: number; z: number; heading: number; name: string }> {
    const now = this.lastFrameAt ?? 0;
    const marks: Array<{ x: number; z: number; heading: number; name: string }> = [];
    for (const remote of this.remotes.values()) {
      if (!this.visible(remote, now) || !remote.view.alive) continue;
      nose.set(0, 0, 1).applyQuaternion(remote.pose.orientation);
      marks.push({ x: remote.pose.position.x, z: remote.pose.position.z, heading: (Math.atan2(nose.x, -nose.z) * 180) / Math.PI, name: remote.entry.name });
    }
    if (own) marks.sort((a, b) => Math.hypot(a.x - own.position.x, a.z - own.position.z) - Math.hypot(b.x - own.position.x, b.z - own.position.z));
    return marks;
  }
}

