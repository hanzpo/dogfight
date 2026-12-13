import { z } from "zod";
import { COMBAT_AIRFRAME_IDS, MISSILES, type AirframeId, type MissileId } from "../../sim/airframes";
import { STORES, type StoreId } from "../../sim/weapons/catalog";

export const MAX_PLAYERS = 8;
export const SEND_EVERY_MS = 50;
export const MAX_MESSAGE_CHARS = 4_096;
export const PUBLIC_ROOM = "public";

const MISSILE_IDS = Object.keys(MISSILES) as [MissileId, ...MissileId[]];
const STORE_IDS = Object.keys(STORES) as [StoreId, ...StoreId[]];
const SUBSYSTEMS = ["cockpit", "forward-fuselage", "left-wing", "right-wing", "engine", "tail"] as const;

const range = (limit: number) => z.number().min(-limit).max(limit);
const point = z.tuple([range(1e6), range(1e5), range(1e6)]);
const speed = z.tuple([range(5_000), range(5_000), range(5_000)]);
const turn = z.tuple([range(100), range(100), range(100)]);
const quaternion = z.tuple([range(1.01), range(1.01), range(1.01), range(1.01)]);
const unit = z.number().min(0).max(1);
const count = z.number().int().min(0).max(64);
const roomTime = z.number().min(0).max(1e12);

export const flightState = z.object({
  t: roomTime,
  life: z.number().int().min(0).max(1e6),
  p: point,
  q: quaternion,
  v: speed,
  w: turn,
  s: z.tuple([range(10), range(10), range(10), unit]),
  wing: z.union([z.tuple([range(1), unit]), z.tuple([range(1), unit, unit])]).optional(),
  th: unit,
  pw: z.number().min(0).max(2),
  ab: z.boolean(),
  g: unit,
  wc: z.tuple([range(5), range(5), range(5)]),
  wa: z.tuple([range(10), range(10), range(10)]),
  sr: range(4),
  br: z.number().int().min(0).max(1_000),
  hk: range(4).optional(),
  gun: z.boolean(),
  ammo: z.number().int().min(0).max(10_000),
  i: unit,
  c: z.tuple([unit, unit, unit, unit, unit, unit, range(1e3), range(1e3)]).optional(),
  fuel: z.number().min(0).max(1e5),
  alive: z.boolean(),
  loss: z.enum(["impact", "breakup", "disabled"]).optional(),
  m: z.array(z.object({
    id: z.number().int().min(0).max(1e9),
    k: z.enum(MISSILE_IDS),
    st: z.enum(STORE_IDS).optional(),
    p: point,
    v: speed,
    motor: z.boolean(),
  })).max(8),
});

export const stationState = z.object({
  station: z.string().max(16),
  store: z.enum(STORE_IDS),
  count,
  remaining: count,
  jettisoned: z.boolean().optional(),
});

export const flightEvent = z.discriminatedUnion("e", [
  z.object({ e: z.literal("release"), t: roomTime, id: z.number().int().min(0).max(1e9), store: z.enum(STORE_IDS), p: point, v: speed }),
  z.object({ e: z.literal("boom"), t: roomTime, p: point, r: z.number().min(0).max(1_000) }),
  z.object({ e: z.literal("flare"), t: roomTime, chaff: z.boolean(), p: point, v: speed }),
  z.object({ e: z.literal("crash"), t: roomTime, p: point }),
]);

export const hitReport = z.discriminatedUnion("k", [
  z.object({ k: z.literal("gun"), part: z.enum(SUBSYSTEMS), energy: z.number().min(0).max(1e7), roll: unit }),
  z.object({
    k: z.literal("blast"),
    missile: z.enum(MISSILE_IDS).optional(),
    store: z.enum(STORE_IDS).optional(),
    offset: z.tuple([range(2_000), range(2_000), range(2_000)]),
    roll: unit,
  }),
]);

const profile = {
  name: z.string().max(200),
  airframe: z.enum(COMBAT_AIRFRAME_IDS),
  livery: z.string().max(32).optional(),
  base: z.string().max(32),
  flying: z.boolean(),
};

const playerId = z.string().max(8);

export const clientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("profile"), ...profile }),
  z.object({ type: z.literal("state"), state: flightState }),
  z.object({ type: z.literal("stores"), stations: z.array(stationState).max(16) }),
  z.object({ type: z.literal("event"), event: flightEvent }),
  z.object({ type: z.literal("hit"), to: playerId, hit: hitReport }),
  z.object({ type: z.literal("collide"), to: playerId }),
  z.object({ type: z.literal("combat"), on: z.boolean() }),
  z.object({ type: z.literal("ping"), id: z.number().int().min(0).max(1e9) }),
  z.object({ type: z.literal("leave") }),
]);

export const rosterEntry = z.object({
  id: playerId,
  name: z.string().max(40),
  airframe: z.enum(COMBAT_AIRFRAME_IDS),
  livery: z.string().max(32).optional(),
  base: z.string().max(32),
  flying: z.boolean(),
  connected: z.boolean(),
});

const roster = {
  code: z.string().max(16),
  public: z.boolean(),
  host: playerId.optional(),
  combat: z.boolean(),
  players: z.array(rosterEntry).max(MAX_PLAYERS),
};

export const serverMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("welcome"), you: playerId, time: roomTime, ...roster }),
  z.object({ type: z.literal("roster"), ...roster }),
  z.object({ type: z.literal("state"), from: playerId, state: flightState }),
  z.object({ type: z.literal("stores"), from: playerId, stations: z.array(stationState).max(16) }),
  z.object({ type: z.literal("event"), from: playerId, event: flightEvent }),
  z.object({ type: z.literal("hit"), from: playerId, hit: hitReport }),
  z.object({ type: z.literal("collide"), from: playerId }),
  z.object({ type: z.literal("pong"), id: z.number().int().min(0).max(1e9), time: roomTime }),
  z.object({ type: z.literal("error"), message: z.string().max(200) }),
]);

export type FlightState = z.infer<typeof flightState>;
export type StationState = z.infer<typeof stationState>;
export type FlightEvent = z.infer<typeof flightEvent>;
export type HitReport = z.infer<typeof hitReport>;
export type RosterEntry = z.infer<typeof rosterEntry>;
export type SharedClientMessage = z.infer<typeof clientMessage>;
export type SharedServerMessage = z.infer<typeof serverMessage>;
export type RosterMessage = Extract<SharedServerMessage, { type: "roster" | "welcome" }>;
export type Profile = { name: string; airframe: AirframeId; livery?: string; base: string; flying: boolean };
