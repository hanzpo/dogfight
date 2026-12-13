import { z } from "zod";
import { COMBAT_AIRFRAME_IDS, type AirframeId } from "../sim/airframes";
import type { SimSnapshot } from "../sim/snapshot";
import { LOADOUT_IDS, type Loadout, type ScenarioConfig, type SimEvent } from "../sim/types";
import type { Seat } from "./lobby";

export { SEATS, NAME_MAX, CODE_LENGTH, cleanName, newRoomCode, isRoomCode, type Seat } from "./lobby";

export const SNAPSHOT_EVERY_TICKS = 6;
export const COUNTDOWN_MS = 3_000;

export interface LobbyPlayer {
  seat: Seat;
  name: string;
  airframe: AirframeId;
  ready: boolean;
  connected: boolean;
}

export type Phase = "lobby" | "countdown" | "flying" | "finished";

export type ServerMessage =
  | {
      type: "lobby";
      code: string;
      you: Seat;
      host: Seat;
      phase: Phase;
      players: LobbyPlayer[];
      weapons: Loadout;
      /** Milliseconds left before the merge, while counting down. */
      countdownMs?: number;
      /** Set once a match has been flown in this room: how it ended. */
      last?: { winner?: Seat; reason?: string };
    }
  | { type: "start"; scenario: ScenarioConfig; you: Seat }
  | {
      type: "state";
      /**
       * The match at a tick, except that `rounds` holds only the rounds fired
       * since the last one: a round flies the same everywhere once fired, so
       * each is sent once, and `roundsGone` says which have stopped since.
       */
      snapshot: SimSnapshot & { roundsGone: number[] };
      /** Events since the last message, which the snapshot leaves out. */
      events: SimEvent[];
      /** The newest tick this client's input has reached the server for. */
      ackTick: number;
    }
  | { type: "pong"; id: number; tick: number }
  | { type: "error"; message: string };

const controls = z.object({
  airbrake: z.boolean().optional(),
  pitchTrim: z.union([z.literal(-1), z.literal(1)]).optional(),
  flapStep: z.union([z.literal(-1), z.literal(1), z.literal("cycle")]).optional(),
  pitch: z.number().finite(),
  roll: z.number().finite(),
  yaw: z.number().finite(),
  throttle: z.number().finite(),
  fire: z.boolean(),
  missile: z.boolean().optional(),
  flare: z.boolean().optional(),
  chaff: z.boolean().optional(),
  radarMode: z.boolean().optional(),
  jettison: z.boolean().optional(),
  missileType: z.number().int().nonnegative().optional(),
});

export const clientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), name: z.string().max(200), airframe: z.enum(COMBAT_AIRFRAME_IDS), livery: z.string().max(32).optional() }),
  z.object({ type: z.literal("choose"), airframe: z.enum(COMBAT_AIRFRAME_IDS), livery: z.string().max(32).optional() }),
  z.object({ type: z.literal("weapons"), weapons: z.enum(LOADOUT_IDS) }),
  z.object({ type: z.literal("ready"), ready: z.boolean() }),
  /** Fly these controls from this tick on. */
  z.object({ type: z.literal("input"), tick: z.number().int().nonnegative(), controls }),
  z.object({ type: z.literal("ping"), id: z.number() }),
  /** Giving up the seat on purpose; a dropped connection only holds it for a while. */
  z.object({ type: z.literal("leave") }),
]);

export type ClientMessage = z.infer<typeof clientMessage>;
