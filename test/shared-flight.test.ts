import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { RoomClock } from "../src/net/shared/clock";
import {
  INTERPOLATION_DELAY_MS, RemoteTrack, SNAP_M, type Pose,
} from "../src/net/shared/interpolation";
import {
  MAX_MESSAGE_CHARS, MAX_PLAYERS, type FlightState, type RosterEntry, type SharedClientMessage, type SharedServerMessage,
} from "../src/net/shared/protocol";
import {
  AWAY_GRACE_MS, RATE_BURST, ROOM_FULL, SharedRoom, SILENT, SILENT_FOR_MS, type SharedConnection,
} from "../src/net/shared/room";
import { SharedFlight } from "../src/net/shared/session";
import { FLIGHT_DT } from "../src/sim/config";
import { DEFAULT_MISSION } from "../src/sim/loadout";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";

class Socket implements SharedConnection {
  sent: SharedServerMessage[] = [];
  closed?: number;
  send(message: SharedServerMessage) {
    this.sent.push(message);
  }
  close(code?: number) {
    this.closed = code ?? 1000;
  }
  of<T extends SharedServerMessage["type"]>(type: T) {
    return this.sent.filter((message): message is Extract<SharedServerMessage, { type: T }> => message.type === type);
  }
}

const T0 = Date.UTC(2026, 11, 1);

function flightState(time: number, position: readonly number[], options: Partial<FlightState> = {}): FlightState {
  return {
    t: time, life: 1, p: [position[0]!, position[1]!, position[2]!], q: [0, 0, 0, 1], v: [0, 0, 200], w: [0, 0, 0],
    s: [0, 0, 0, 0], th: 0.8, pw: 0.8, ab: false, g: 0, wc: [0, 0, 0], wa: [0, 0, 0], sr: 0, br: 0,
    gun: false, ammo: 500, i: 1, fuel: 3000, alive: true, m: [], ...options,
  };
}

describe("a shared free-flight room", () => {
  const join = (room: SharedRoom, name: string, now = T0, session?: string) => {
    const socket = new Socket();
    const id = room.join(socket, { name, airframe: "f16c", base: "main", ...(session ? { session } : {}) }, now);
    return { socket, id };
  };

  it("welcomes players, lists them for everyone and lets them leave", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo", T0 + 500);
    expect([a.id, b.id]).toEqual(["p1", "p2"]);
    const welcome = b.socket.of("welcome")[0]!;
    expect(welcome.time).toBe(500);
    expect(welcome.host).toBe("p1");
    expect(a.socket.of("roster").at(-1)!.players.map((player) => player.name)).toEqual(["Alpha", "Bravo"]);
    room.receive(b.socket, JSON.stringify({ type: "leave" }), T0 + 1_000);
    expect(b.socket.closed).toBe(1000);
    expect(a.socket.of("roster").at(-1)!.players.map((player) => player.id)).toEqual(["p1"]);
  });

  it("says so when it is full", () => {
    const room = new SharedRoom("K7QMX", T0);
    for (let index = 0; index < MAX_PLAYERS; index += 1) join(room, `P${index}`);
    const late = join(room, "Late");
    expect(late.id).toBeUndefined();
    expect(late.socket.of("error")[0]!.message).toBe("This room is full.");
    expect(late.socket.closed).toBe(ROOM_FULL);
  });

  it("keeps a seat through a short drop, and gives it up after the grace", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha", T0, "tab-a");
    const b = join(room, "Bravo", T0, "tab-b");
    room.disconnect(a.socket, T0 + 1_000);
    expect(b.socket.of("roster").at(-1)!.players.find((player) => player.id === "p1")!.connected).toBe(false);
    const back = join(room, "Alpha", T0 + 5_000, "tab-a");
    expect(back.id).toBe("p1");
    expect(room.hostId).toBe("p1");
    room.disconnect(back.socket, T0 + 6_000);
    room.advance(T0 + 6_000 + AWAY_GRACE_MS + 1);
    expect(room.size).toBe(1);
    expect(room.hostId).toBe("p2");
  });

  it("drops a player it has not heard from", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo");
    room.receive(b.socket, JSON.stringify({ type: "ping", id: 1 }), T0 + SILENT_FOR_MS - 10);
    room.advance(T0 + SILENT_FOR_MS + 1);
    expect(a.socket.closed).toBe(SILENT);
    expect(b.socket.closed).toBeUndefined();
  });

  it("relays a flight to the others only, and holds a flood to the rate", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo");
    const text = JSON.stringify({ type: "state", state: flightState(1_000, [0, 1_000, 0]) });
    room.receive(a.socket, text, T0);
    expect(b.socket.of("state")).toHaveLength(1);
    expect(b.socket.of("state")[0]!.from).toBe("p1");
    expect(a.socket.of("state")).toHaveLength(0);
    for (let index = 0; index < 500; index += 1) room.receive(a.socket, text, T0 + 1);
    expect(b.socket.of("state").length).toBeLessThanOrEqual(RATE_BURST + 1);
    expect(b.socket.of("state").length).toBeGreaterThan(RATE_BURST - 5);
  });

  it("lets only the creator of a private room switch combat on", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo");
    room.receive(b.socket, JSON.stringify({ type: "combat", on: true }), T0);
    expect(room.combatOn).toBe(false);
    room.receive(a.socket, JSON.stringify({ type: "combat", on: true }), T0);
    expect(room.combatOn).toBe(true);
    expect(b.socket.of("roster").at(-1)!.combat).toBe(true);
    const open = new SharedRoom("public", T0, true);
    const c = join(open, "Charlie");
    open.receive(c.socket, JSON.stringify({ type: "combat", on: true }), T0);
    expect(open.combatOn).toBe(false);
    expect(open.hostId).toBeUndefined();
  });

  it("passes on hits only in combat, and collisions always", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo");
    const hit = JSON.stringify({ type: "hit", to: "p2", hit: { k: "gun", part: "engine", energy: 50_000, roll: 0.5 } });
    room.receive(a.socket, hit, T0);
    expect(b.socket.of("hit")).toHaveLength(0);
    room.receive(a.socket, JSON.stringify({ type: "collide", to: "p2" }), T0);
    expect(b.socket.of("collide")).toHaveLength(1);
    room.receive(a.socket, JSON.stringify({ type: "combat", on: true }), T0);
    room.receive(a.socket, hit, T0);
    expect(b.socket.of("hit")).toHaveLength(1);
    room.receive(a.socket, JSON.stringify({ type: "hit", to: "p1", hit: { k: "gun", part: "engine", energy: 1, roll: 0 } }), T0);
    room.receive(a.socket, JSON.stringify({ type: "hit", to: "p9", hit: { k: "gun", part: "engine", energy: 1, roll: 0 } }), T0);
    expect(a.socket.of("hit")).toHaveLength(0);
  });

  it("ignores malformed, oversized and out-of-range messages", () => {
    const room = new SharedRoom("K7QMX", T0);
    const a = join(room, "Alpha");
    const b = join(room, "Bravo");
    const before = b.socket.sent.length;
    const bad = [
      "{", "null", "42", JSON.stringify({ type: "nope" }),
      JSON.stringify({ type: "state", state: { ...flightState(0, [0, 0, 0]), p: [1e99, 0, 0] } }),
      JSON.stringify({ type: "state", state: { ...flightState(0, [0, 0, 0]), q: ["x", 0, 0, 1] } }),
      JSON.stringify({ type: "state", state: { ...flightState(0, [0, 0, 0]), m: Array(9).fill({ id: 1, k: "aim9m", p: [0, 0, 0], v: [0, 0, 0], motor: true }) } }),
      JSON.stringify({ type: "stores", stations: Array(17).fill({ station: "1", store: "mk82", count: 1, remaining: 1 }) }),
      JSON.stringify({ type: "event", event: { e: "boom", t: 0, p: [0, 0, 0], r: -1 } }),
      `{"type":"state","state":${JSON.stringify(flightState(0, [0, 0, 0])).replace('"t":0', '"t":1e999')}}`,
      "x".repeat(MAX_MESSAGE_CHARS + 1),
    ];
    for (const text of bad) expect(() => room.receive(a.socket, text, T0)).not.toThrow();
    expect(room.receive(a.socket, 17 as unknown as string, T0)).toBeUndefined();
    expect(b.socket.sent.length).toBe(before);
  });
});

describe("the room clock", () => {
  it("takes the fastest round trip, slews small errors and jumps big ones", () => {
    const clock = new RoomClock();
    clock.start(10_000, 0);
    expect(clock.synced).toBe(true);
    clock.pong(0, 10_100, 200);
    clock.pong(1_000, 11_020, 1_040);
    expect(clock.now(1_040)).toBeCloseTo(11_040, -1);
    const settled = clock.now(5_000);
    clock.pong(2_000, 12_010 + 30, 2_020);
    expect(Math.abs(clock.now(5_000) - settled)).toBeLessThanOrEqual(4);
    clock.pong(3_000, 20_000, 3_010);
    expect(clock.now(3_010)).toBeCloseTo(20_005, 0);
  });
});

describe("drawing another jet", () => {
  const truth = (ms: number, out: Pose) => {
    const s = ms / 1000;
    const radius = 2_000;
    const rate = 0.1;
    out.position.set(radius * Math.sin(rate * s), 3_000, radius * Math.cos(rate * s));
    out.velocity.set(radius * rate * Math.cos(rate * s), 0, -radius * rate * Math.sin(rate * s));
    out.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2 + rate * s);
    return out;
  };
  const pose = (): Pose => ({ position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() });
  const asState = (ms: number, p: Pose, life = 1) => flightState(ms, p.position.toArray(), {
    life, q: [p.orientation.x, p.orientation.y, p.orientation.z, p.orientation.w], v: p.velocity.toArray() as [number, number, number],
    w: [0, 0.1, 0],
  });

  it("moves smoothly at sixty frames a second through jittery updates", () => {
    const track = new RemoteTrack();
    const real = pose();
    const shown = pose();
    let next = 0;
    let arrivals = 0;
    let previous: Vector3 | undefined;
    let worstError = 0;
    let worstStepError = 0;
    for (let frame = 0; frame < 60 * 20; frame += 1) {
      const now = frame * (1000 / 60);
      while (next <= now) {
        if ((arrivals++ % 17) !== 5) track.push(asState(next, truth(next, real)));
        next += 50 + ((arrivals * 37) % 23) - 11;
      }
      track.decay(1 / 60);
      const at = now - INTERPOLATION_DELAY_MS;
      if (at < 200) continue;
      track.sample(at, shown);
      truth(at, real);
      worstError = Math.max(worstError, shown.position.distanceTo(real.position));
      if (previous) worstStepError = Math.max(worstStepError, Math.abs(shown.position.distanceTo(previous) - 200 / 60));
      previous = shown.position.clone();
    }
    expect(worstError).toBeLessThan(1);
    expect(worstStepError).toBeLessThan(0.5);
  });

  it("snaps when the jet turns up somewhere else, and starts over on a new life", () => {
    const track = new RemoteTrack();
    const shown = pose();
    for (let ms = 0; ms <= 1_000; ms += 50) track.push(flightState(ms, [0, 1_000, ms / 5]));
    track.push(flightState(1_050, [SNAP_M * 3, 1_000, 210]));
    track.sample(1_050, shown);
    expect(shown.position.x).toBeCloseTo(SNAP_M * 3, 3);
    expect(track.push(flightState(500, [0, 0, 0]))).toBe(false);
    expect(track.push(flightState(1_100, [5_000, 50, 0], { life: 2 }))).toBe(true);
    track.sample(1_100, shown);
    expect(shown.position.x).toBeCloseTo(5_000, 3);
  });
});

describe("flying with others", () => {
  const entry = (id: string, name: string, flying = true): RosterEntry => ({
    id, name, airframe: "f16c", base: "main", flying, connected: true,
  });
  const idle = { pitch: 0, roll: 0, yaw: 0, throttle: 0.85, fire: false };
  const ROOM_MS = 50_000;

  function setup(combat: boolean) {
    const sent: SharedClientMessage[] = [];
    const shared = new SharedFlight((message) => sent.push(message), () => 0.5);
    shared.receive({
      type: "welcome", you: "p1", time: ROOM_MS, code: "K7QMX", public: false, host: "p1", combat,
      players: [entry("p1", "Alpha"), entry("p2", "Bravo")],
    }, 0);
    const state = createFreeFlight("f16c", [], DEFAULT_MISSION, "airborne");
    shared.spawn(state, 0);
    return { sent, shared, state, local: 0 };
  }

  /** One tick, with the other jet where `place` puts it relative to ours. */
  function tick(world: ReturnType<typeof setup>, place: (state: SortieState) => number[], fire = false, selection?: 0) {
    const { shared, state } = world;
    const jet = state.aircraft[0]!;
    shared.receive({ type: "state", from: "p2", state: flightState(state.time * 1000, place(state), {
      q: [jet.orientation.x, jet.orientation.y, jet.orientation.z, jet.orientation.w], v: jet.velocity.toArray() as [number, number, number],
    }) }, world.local);
    shared.beforeTick(state);
    stepSortie(state, { ...idle, fire }, { gear: false, brake: false, ...(selection !== undefined ? { selection } : {}) });
    shared.afterTick(state);
    world.local += FLIGHT_DT * 1000;
    shared.frame(world.local, state, 0, false);
  }

  const ahead = (metres: number) => (state: SortieState) => {
    const jet = state.aircraft[0]!;
    const nose = new Vector3(0, 0, 1).applyQuaternion(jet.orientation);
    return jet.position.clone().addScaledVector(nose, metres).addScaledVector(jet.velocity, INTERPOLATION_DELAY_MS / 1000).toArray();
  };

  it("starts the flight on the room's clock", () => {
    const { state } = setup(false);
    expect(state.time * 1000).toBeGreaterThanOrEqual(ROOM_MS);
    expect(state.time * 1000).toBeLessThan(ROOM_MS + 200);
  });

  it("starts jets in the air one behind the other, and lets jets on the ground pass through each other", () => {
    const first = setup(false);
    const sent: SharedClientMessage[] = [];
    const second = new SharedFlight((message) => sent.push(message), () => 0.5);
    second.receive({
      type: "welcome", you: "p3", time: ROOM_MS, code: "K7QMX", public: false, host: "p1", combat: false,
      players: [entry("p1", "Alpha"), entry("p3", "Charlie")],
    }, 0);
    const behind = createFreeFlight("f16c", [], DEFAULT_MISSION, "airborne");
    second.spawn(behind, 0);
    expect(behind.aircraft[0]!.position.distanceTo(first.state.aircraft[0]!.position)).toBeGreaterThan(700);
    const lined = createFreeFlight("f16c", [], DEFAULT_MISSION, "runway");
    const lead = createFreeFlight("f16c", [], DEFAULT_MISSION, "runway");
    second.spawn(lined, 0);
    const gap = lined.aircraft[0]!.position.clone().sub(lead.aircraft[0]!.position);
    expect(gap.length()).toBeCloseTo(120, 0);
    expect(gap.normalize().dot(new Vector3(0, 0, 1).applyQuaternion(lead.aircraft[0]!.orientation))).toBeGreaterThan(0.99);
    for (let index = 0; index < 120; index += 1) stepSortie(lined, { ...idle, throttle: 0 }, { gear: true, brake: true });
    expect(lined.aircraft[0]!.alive).toBe(true);
    expect(lined.sortie.weightOnWheels).toBe(true);

    const parked = setup(false);
    parked.state = createFreeFlight("f16c", [], DEFAULT_MISSION, "ramp");
    parked.shared.spawn(parked.state, 0);
    for (let index = 0; index < 60; index += 1) tick(parked, ahead(0));
    expect(parked.sent.some((message) => message.type === "collide")).toBe(false);
  });

  it("reports gun hits on the other jet only with combat on", () => {
    for (const combat of [false, true]) {
      const world = setup(combat);
      for (let index = 0; index < 240; index += 1) tick(world, ahead(250), true, index === 0 ? 0 : undefined);
      const hits = world.sent.filter((message) => message.type === "hit");
      if (combat) {
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0]).toMatchObject({ to: "p2", hit: { k: "gun" } });
      } else {
        expect(hits).toHaveLength(0);
        expect(world.state.aircraft.some((jet) => jet.id.startsWith("net-"))).toBe(false);
      }
    }
  });

  it("takes reported hits through its own damage code, only in combat, and names the shooter", () => {
    const peaceful = setup(false);
    tick(peaceful, ahead(300));
    peaceful.shared.receive({ type: "hit", from: "p2", hit: { k: "gun", part: "engine", energy: 150_000, roll: 0.5 } }, peaceful.local);
    expect(peaceful.state.aircraft[0]!.damage.integrity).toBe(1);

    const world = setup(true);
    tick(world, ahead(300));
    const jet = world.state.aircraft[0]!;
    for (let index = 0; index < 60 && jet.alive && !world.state.finished; index += 1) {
      world.shared.receive({ type: "hit", from: "p2", hit: { k: "gun", part: (["engine", "cockpit", "left-wing"] as const)[index % 3], energy: 150_000, roll: 0.5 } }, world.local);
      tick(world, ahead(300));
    }
    expect(jet.damage.integrity).toBeLessThan(1);
    for (let index = 0; index < 120 * 30 && !world.state.finished; index += 1) tick(world, ahead(300));
    expect(world.state.finished).toBe(true);
    expect(world.state.finishReason).toBe("Shot down by Bravo.");
    expect(world.sent.some((message) => message.type === "event" && message.event.e === "crash")).toBe(true);
  });

  it("brings the jet back on a new life after a loss", () => {
    const world = setup(true);
    tick(world, ahead(300));
    const first = world.shared.ownState(world.state);
    const again = createFreeFlight("f16c", [], DEFAULT_MISSION, "airborne");
    world.shared.spawn(again, 4_000);
    const second = world.shared.ownState(again);
    expect(second.life).toBe(first.life + 1);
    expect(second.t).toBeGreaterThan(first.t + 3_000);
    const track = new RemoteTrack();
    expect(track.push(first)).toBe(true);
    expect(track.push(second)).toBe(true);
    expect(track.stateAt(second.t)!.life).toBe(second.life);
  });

  it("counts a mid-air collision for both, with combat on or off", () => {
    for (const combat of [false, true]) {
      const world = setup(combat);
      tick(world, ahead(400));
      for (let index = 0; index < 40 && !world.sent.some((message) => message.type === "collide"); index += 1) tick(world, ahead(2));
      expect(world.sent.some((message) => message.type === "collide" && message.to === "p2")).toBe(true);
      for (let index = 0; index < 120 * 30 && !world.state.finished; index += 1) tick(world, ahead(800));
      expect(world.state.finishReason).toBe("Collided with Bravo.");

      const other = setup(combat);
      tick(other, ahead(400));
      other.shared.receive({ type: "collide", from: "p2" }, other.local);
      for (let index = 0; index < 120 * 30 && !other.state.finished; index += 1) tick(other, ahead(800));
      expect(other.state.finishReason).toBe("Collided with Bravo.");
    }
  });

  it("shrugs off anything malformed from another player", () => {
    const world = setup(true);
    tick(world, ahead(300));
    const junk: unknown[] = [
      null, 5, "state", { type: "state", from: "p2", state: { ...flightState(1, [0, 0, 0]), q: [0, 0, 0, 0] } },
      { type: "state", from: "p7", state: flightState(1, [0, 0, 0]) },
      { type: "state", from: "p2", state: { ...flightState(1, [0, 0, 0]), p: [Number.NaN, 0, 0] } },
      { type: "hit", from: "p9", hit: { k: "gun", part: "engine", energy: 1e6, roll: 0.5 } },
      { type: "hit", from: "p2", hit: { k: "blast", offset: [0, 0, 0], roll: 0.5 } },
      { type: "hit", from: "p2", hit: { k: "gun", part: "wing", energy: 1e6, roll: 0.5 } },
      { type: "event", from: "p2", event: { e: "release", t: 1, id: 1, store: "nothing", p: [0, 0, 0], v: [0, 0, 0] } },
      { type: "stores", from: "p2", stations: [{ station: "x".repeat(40), store: "mk82", count: 1, remaining: 1 }] },
      { type: "roster", code: "K7QMX", public: false, combat: true, players: Array(9).fill(entry("p3", "Charlie")) },
    ];
    for (const message of junk) expect(() => world.shared.receive(message, world.local)).not.toThrow();
    expect(() => tick(world, ahead(300))).not.toThrow();
    expect(world.state.aircraft[0]!.damage.integrity).toBe(1);
  });
});

describe("the setup for flying together", () => {
  it("survives the address bar and starts a free flight", () => {
    const setup = readSetup({ mode: "together", jet: "fa18c", base: "kestrel", start: "airborne", controls: "gamepad" });
    expect(setupFromSearch(setupToSearch(setup))).toEqual(setup);
    expect(toMatchSetup(setup)).toMatchObject({ sortie: true, freeFlight: true, base: "kestrel", start: "airborne", weapons: "guns" });
    expect(readSetup({ mode: "together", room: "new" }).room).toBe("new");
  });
});
