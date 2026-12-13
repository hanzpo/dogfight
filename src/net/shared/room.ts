import { CARRIER_ID } from "../../sim/carrier-layout";
import { liveryFor } from "../../sim/liveries";
import { AIRBASES, MAIN_BASE } from "../../sim/world";
import { isCombatAirframeId, type AirframeId } from "../../sim/airframes";
import { cleanName } from "../lobby";
import {
  MAX_MESSAGE_CHARS, MAX_PLAYERS, clientMessage,
  type RosterEntry, type SharedServerMessage, type StationState,
} from "./protocol";

export interface SharedConnection {
  send(message: SharedServerMessage): void;
  close(code?: number, reason?: string): void;
}

export interface JoinRequest {
  name: string;
  airframe: string | null | undefined;
  livery?: string | null;
  base?: string | null;
  session?: string;
}

interface Player {
  id: string;
  order: number;
  name: string;
  airframe: AirframeId;
  livery?: string;
  base: string;
  flying: boolean;
  session?: string;
  connection?: SharedConnection;
  lastHeardMs: number;
  awaySinceMs?: number;
  tokens: number;
  refilledAt: number;
  stations?: StationState[];
}

export const SILENT_FOR_MS = 20_000;
export const AWAY_GRACE_MS = 20_000;
export const RATE_PER_S = 40;
export const RATE_BURST = 80;
export const ROOM_FULL = 4000;
export const REPLACED = 4001;
export const SILENT = 4002;

export function cleanBase(base: string | null | undefined): string {
  return base === CARRIER_ID || AIRBASES.some((candidate) => candidate.id === base) ? base! : MAIN_BASE.id;
}

/**
 * A free-flight room for up to eight pilots. Each flies their own jet on
 * their own machine; the room keeps the roster and the clock, checks what
 * each player sends and passes it on to the others. It simulates nothing.
 *
 * Time comes in with every call, and players are connections, so a test
 * can run a whole session in memory.
 */
export class SharedRoom {
  private readonly players = new Map<string, Player>();
  private host?: string;
  private combat = false;
  private joined = 0;

  constructor(
    readonly code: string,
    private readonly origin: number,
    readonly open = false,
  ) {}

  get empty(): boolean {
    return this.players.size === 0;
  }

  get size(): number {
    return this.players.size;
  }

  get combatOn(): boolean {
    return this.combat;
  }

  get hostId(): string | undefined {
    return this.host;
  }

  time(nowMs: number): number {
    return Math.max(0, nowMs - this.origin);
  }

  join(connection: SharedConnection, request: JoinRequest, nowMs: number): string | undefined {
    const returning = request.session ? [...this.players.values()].find((player) => player.session === request.session) : undefined;
    if (returning) {
      returning.connection?.close(REPLACED, "replaced by a newer connection");
      returning.connection = connection;
      returning.awaySinceMs = undefined;
      returning.lastHeardMs = nowMs;
      this.welcome(returning, nowMs);
      this.broadcastRoster();
      return returning.id;
    }
    if (this.players.size >= MAX_PLAYERS) {
      connection.send({ type: "error", message: "This room is full." });
      connection.close(ROOM_FULL, "room full");
      return undefined;
    }
    let slot = 1;
    while (this.players.has(`p${slot}`)) slot += 1;
    const id = `p${slot}`;
    const airframe = isCombatAirframeId(request.airframe) ? request.airframe : "f16c";
    const player: Player = {
      id,
      order: this.joined++,
      name: cleanName(request.name, `Pilot ${slot}`),
      airframe,
      livery: liveryFor(airframe, request.livery).id,
      base: cleanBase(request.base),
      flying: false,
      ...(request.session ? { session: request.session.slice(0, 64) } : {}),
      connection,
      lastHeardMs: nowMs,
      tokens: RATE_BURST,
      refilledAt: nowMs,
    };
    this.players.set(id, player);
    if (!this.open && !this.host) this.host = id;
    this.welcome(player, nowMs);
    this.broadcastRoster();
    return id;
  }

  private welcome(player: Player, nowMs: number): void {
    player.connection?.send({ type: "welcome", you: player.id, time: this.time(nowMs), ...this.roster() });
    for (const other of this.players.values()) {
      if (other !== player && other.stations) player.connection?.send({ type: "stores", from: other.id, stations: other.stations });
    }
  }

  disconnect(connection: SharedConnection, nowMs: number): void {
    const player = this.playerOn(connection);
    if (!player) return;
    player.connection = undefined;
    player.awaySinceMs = nowMs;
    this.broadcastRoster();
  }

  private playerOn(connection: SharedConnection): Player | undefined {
    for (const player of this.players.values()) if (player.connection === connection) return player;
    return undefined;
  }

  private remove(player: Player): void {
    this.players.delete(player.id);
    if (player.id === this.host) {
      this.host = [...this.players.values()].sort((a, b) => a.order - b.order)[0]?.id;
    }
    this.broadcastRoster();
  }

  private allowed(player: Player, nowMs: number): boolean {
    const elapsed = Math.max(0, nowMs - player.refilledAt) / 1000;
    player.refilledAt = nowMs;
    player.tokens = Math.min(RATE_BURST, player.tokens + elapsed * RATE_PER_S);
    if (player.tokens < 1) return false;
    player.tokens -= 1;
    return true;
  }

  receive(connection: SharedConnection, text: unknown, nowMs: number): void {
    const player = this.playerOn(connection);
    if (!player || typeof text !== "string" || text.length > MAX_MESSAGE_CHARS) return;
    if (!this.allowed(player, nowMs)) return;
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return;
    }
    const parsed = clientMessage.safeParse(raw);
    if (!parsed.success) return;
    player.lastHeardMs = nowMs;
    const message = parsed.data;
    switch (message.type) {
      case "profile": {
        player.name = cleanName(message.name, player.name);
        player.airframe = message.airframe;
        player.livery = liveryFor(message.airframe, message.livery).id;
        player.base = cleanBase(message.base);
        player.flying = message.flying;
        if (!message.flying) player.stations = undefined;
        this.broadcastRoster();
        break;
      }
      case "state":
        this.relay(player, { type: "state", from: player.id, state: message.state });
        break;
      case "stores":
        player.stations = message.stations;
        this.relay(player, { type: "stores", from: player.id, stations: message.stations });
        break;
      case "event":
        this.relay(player, { type: "event", from: player.id, event: message.event });
        break;
      case "hit": {
        const target = this.players.get(message.to);
        if (!this.combat || !target || target === player) return;
        target.connection?.send({ type: "hit", from: player.id, hit: message.hit });
        break;
      }
      case "collide": {
        const target = this.players.get(message.to);
        if (!target || target === player) return;
        target.connection?.send({ type: "collide", from: player.id });
        break;
      }
      case "combat":
        if (this.open || player.id !== this.host || this.combat === message.on) return;
        this.combat = message.on;
        this.broadcastRoster();
        break;
      case "ping":
        connection.send({ type: "pong", id: message.id, time: this.time(nowMs) });
        break;
      case "leave":
        this.remove(player);
        connection.close(1000, "left");
        break;
    }
  }

  /** Silence and the grace for a dropped connection. */
  advance(nowMs: number): void {
    for (const player of [...this.players.values()]) {
      if (player.connection) {
        if (nowMs - player.lastHeardMs > SILENT_FOR_MS) {
          const silent = player.connection;
          this.disconnect(silent, nowMs);
          silent.close(SILENT, "no word for too long");
        }
      } else if (nowMs - (player.awaySinceMs ?? nowMs) > AWAY_GRACE_MS) {
        this.remove(player);
      }
    }
  }

  private relay(from: Player, message: SharedServerMessage): void {
    for (const player of this.players.values()) {
      if (player !== from) player.connection?.send(message);
    }
  }

  private roster() {
    const players: RosterEntry[] = [...this.players.values()]
      .sort((a, b) => a.order - b.order)
      .map((player) => ({
        id: player.id,
        name: player.name,
        airframe: player.airframe,
        ...(player.livery ? { livery: player.livery } : {}),
        base: player.base,
        flying: player.flying,
        connected: player.connection !== undefined,
      }));
    return {
      code: this.code,
      public: this.open,
      ...(this.host ? { host: this.host } : {}),
      combat: this.combat,
      players,
    };
  }

  private broadcastRoster(): void {
    const roster = this.roster();
    for (const player of this.players.values()) player.connection?.send({ type: "roster", ...roster });
  }
}
