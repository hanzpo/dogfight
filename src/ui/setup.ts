import { decodeLoad, DEFAULT_MISSION, encodeLoad, readMissionLoadout, type MissionLoadout } from "../sim/loadout";
import { liveryFor } from "../sim/liveries";
import { LOADOUT_IDS, type Loadout } from "../sim/types";
import { AIRFRAMES, AIRFRAME_IDS, type AirframeId } from "../sim/airframes";
import { defaultScheme, type ControlScheme } from "./input/pilot-input";
import type { MatchSetup } from "./hooks/useLiveMatch";
import { CARRIER_ID, CARRIER_NAME } from "../sim/carrier-layout";
import type { StartPosition } from "../sim/flight-start";
import { AIRBASES, MAIN_BASE } from "../sim/world";
import { scenarioById } from "../sim/scenarios";

export interface Choice<T extends string> {
  value: T;
  label: string;
}

export type Mode = "quick" | "friend" | "training" | "airquake" | "sortie" | "free" | "together";

export function runwayMode(mode: Mode) {
  return mode === "sortie" || mode === "free" || mode === "together";
}

export function coastalBriefing(aircraft?: AirframeId) {
  const landing = aircraft === "fa18c" ? CARRIER_NAME + " or a runway" : "a runway";
  return "Clear the five objectives along the coast road, then land and stop on " + landing + ".";
}

/** Free flight, alone or with others in a shared room. */
export function freeMode(mode: Mode) {
  return mode === "free" || mode === "together";
}

export type SharedRoomChoice = "public" | "new";

export const MODES: readonly Choice<Mode>[] = [
  { value: "free", label: "Free flight" },
  { value: "sortie", label: "Coastal run" },
  { value: "airquake", label: "Air Quake" },
  { value: "training", label: "Training" },
  { value: "quick", label: "Quick match" },
  { value: "friend", label: "With a friend" },
  { value: "together", label: "Free flight together" },
];

export const STARTS: readonly Choice<StartPosition>[] = [
  { value: "ramp", label: "Ramp" },
  { value: "runway", label: "Runway" },
  { value: "airborne", label: "Airborne" },
  { value: "final", label: "On final" },
];

const DECK_STARTS: readonly Choice<StartPosition>[] = [
  {value:"ramp",label:"Deck"},
  {value:"runway",label:"Catapult"},
  {value:"airborne",label:"Downwind"},
  {value:"final",label:"On final"},
];

export function startChoices(base:string) {
  return base === CARRIER_ID ? DECK_STARTS : STARTS;
}

export const BASES: readonly Choice<string>[] = [
  {value:MAIN_BASE.id,label:MAIN_BASE.name},
  {value:CARRIER_ID,label:CARRIER_NAME+" · Carrier"},
  ...AIRBASES.filter(base=>base!==MAIN_BASE).map(base=>({value:base.id,label:base.name})),
];

export function withBase(setup:Setup, base:string): Setup {
  return {...setup, base, aircraft:base === CARRIER_ID ? "fa18c" : setup.aircraft};
}

/** Changing aircraft in the hangar is always possible, including after a
 * carrier flight. A shore aircraft puts the start back on land. */
export function forAircraft(setup:Setup): Setup {
  return setup.base === CARRIER_ID && setup.aircraft !== "fa18c"
    ? {...setup,base:MAIN_BASE.id} : setup;
}

export type Opponent = "basic-pursuit" | "basic";

export const OPPONENTS: readonly Choice<Opponent>[] = [
  { value: "basic-pursuit", label: "Easy" },
  { value: "basic", label: "Hard" },
];

const LOADOUT_LABELS: Record<Loadout, string> = {
  guns: "Guns only",
  single: "Gun + 1 missile",
  fox2: "Gun + 2 missiles",
  full: "Full air-to-air",
};

export const LOADOUTS: readonly Choice<Loadout>[] = LOADOUT_IDS.map(value => ({ value, label: LOADOUT_LABELS[value] }));

export const AIRCRAFT: readonly (Choice<AirframeId> & { role: string })[] = AIRFRAME_IDS.map((id) => ({
  value: id,
  label: AIRFRAMES[id].name,
  role: AIRFRAMES[id].role,
}));

export type EnemyAircraft = AirframeId | "same" | "random";

export const ENEMY_AIRCRAFT: readonly Choice<EnemyAircraft>[] = [
  { value: "same", label: "Same as mine" },
  { value: "random", label: "Random" },
  ...AIRCRAFT.map(({ value, label }) => ({ value, label })),
];

export const SCHEMES: readonly Choice<ControlScheme>[] = [
  { value: "desktop", label: "Mouse + keyboard" },
  { value: "gamepad", label: "Gamepad" },
  { value: "touch", label: "Touch" },
];

function controlScheme(value: unknown): ControlScheme {
  if (value === "keyboard" || value === "mouse") return "desktop";
  return pick(SCHEMES, value, DEFAULT_SETUP.scheme);
}

const STORAGE_KEY = "dogfight.setup";

export interface Setup {
  mode: Mode;
  start: StartPosition;
  /** Home base for missions and free flight. */
  base: string;
  aircraft: AirframeId;
  liveries?: Partial<Record<AirframeId, string>>;
  enemyAircraft: EnemyAircraft;
  opponent: Opponent;
  weapons: Loadout;
  mission: MissionLoadout;
  scheme: ControlScheme;
  /** A free-flight scenario to start in, at its own base. */
  scenario?: string;
  /** Free flight together: the public room, or a new one to invite others to. */
  room?: SharedRoomChoice;
}

export const DEFAULT_SETUP: Setup = {
  mode: "free",
  start: "runway",
  base: MAIN_BASE.id,
  aircraft: "f16c",
  enemyAircraft: "same",
  opponent: "basic-pursuit",
  weapons: "guns",
  mission: DEFAULT_MISSION,
  scheme: defaultScheme(),
};

function pick<T extends string>(choices: readonly Choice<T>[], value: unknown, fallback: T): T {
  return choices.some((choice) => choice.value === value) ? (value as T) : fallback;
}

/** Whatever was stored or typed into the address bar, made into something flyable. */
export function readSetup(source: Record<string, unknown>): Setup {
  const saved = source["liveries"];
  const liveries: Setup["liveries"] = {};
  if (saved && typeof saved === "object") {
    for (const jet of AIRFRAME_IDS) {
      const { id } = liveryFor(jet, (saved as Record<string, unknown>)[jet]);
      if (id) liveries[jet] = id;
    }
  }
  const mode = pick(MODES, source["mode"], DEFAULT_SETUP.mode);
  const scenario = mode === "free" ? scenarioById(source["scenario"] as string | undefined) : undefined;
  const base = pick(BASES, source["base"], MAIN_BASE.id);
  return {
    ...(Object.keys(liveries).length ? { liveries } : {}),
    ...(scenario ? { scenario: scenario.id } : {}),
    ...(source["room"] === "new" ? { room: "new" as const } : {}),
    mode,
    start: pick(STARTS, source["start"], "runway"),
    base,
    aircraft: base === CARRIER_ID && runwayMode(mode) && !scenario ? "fa18c" : pick(AIRCRAFT, source["jet"] ?? source["aircraft"], DEFAULT_SETUP.aircraft),
    enemyAircraft: pick(ENEMY_AIRCRAFT, source["enemy"] ?? source["enemyAircraft"], DEFAULT_SETUP.enemyAircraft),
    opponent: pick(OPPONENTS, source["opponent"], DEFAULT_SETUP.opponent),
    weapons: pick(LOADOUTS, source["weapons"], DEFAULT_SETUP.weapons),
    scheme: controlScheme(source["controls"] ?? source["scheme"]),
    mission: readMissionLoadout(source["mission"]),
  };
}

export function setupFromSearch(search: string): Setup {
  const params = new URLSearchParams(search);
  const stored = loadSetup();
  const mode = params.get("mode") ?? (params.has("scenario") || params.get("base") === CARRIER_ID ? "free" : "training");
  const naval = (mode === "free" || mode === "sortie" || mode === "together") && params.get("base") === CARRIER_ID && !params.has("scenario");
  const jet = naval ? "fa18c" : pick(AIRCRAFT, params.get("jet") ?? stored.aircraft, DEFAULT_SETUP.aircraft);
  const load = params.get("load");
  return readSetup({
    mode,
    scenario: params.get("scenario"),
    start: params.get("start"),
    base: params.get("base"),
    jet,
    liveries: params.has("livery") ? { ...stored.liveries, [jet]: params.get("livery") } : stored.liveries,
    enemy: params.get("enemy") ?? stored.enemyAircraft,
    opponent: params.get("opponent") ?? stored.opponent,
    weapons: params.get("weapons") ?? stored.weapons,
    controls: params.get("controls") ?? stored.scheme,
    mission: params.has("preset") || params.has("fuel") || load !== null
      ? { preset: params.get("preset"), fuel: params.get("fuel"), ...(load !== null ? { loads: { [jet]: decodeLoad(jet, load) } } : {}) }
      : stored.mission,
  });
}

export function setupToSearch(setup: Setup): string {
  const scenario = setup.mode === "free" ? setup.scenario : undefined;
  return `?${new URLSearchParams({
    ...(setup.mode === "airquake" ? {mode:setup.mode} : {}),
    ...(scenario ? {scenario} : {}),
    ...(runwayMode(setup.mode) && !scenario && setup.start !== "runway" ? {start:setup.start} : {}),
    ...(runwayMode(setup.mode) && !scenario && setup.base !== MAIN_BASE.id ? {base:setup.base} : {}),
    ...(runwayMode(setup.mode) ? {
      mode: setup.mode, preset: setup.mission.preset,
      ...(setup.mission.loads?.[setup.aircraft] ? { load: encodeLoad(setup.mission.loads[setup.aircraft]!) } : {}),
      ...(setup.mission.fuel !== undefined ? { fuel: String(setup.mission.fuel) } : {}),
    } : {}),
    jet: setup.aircraft,
    ...(setup.liveries?.[setup.aircraft] ? { livery: setup.liveries[setup.aircraft] } : {}),
    enemy: setup.enemyAircraft,
    opponent: setup.opponent,
    weapons: setup.weapons,
    controls: setup.scheme,
  })}`;
}

export function loadSetup(): Setup {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    // Older phones saved the desktop default before touch controls existed.
    if (!saved["touchAware"] && saved["scheme"] === "keyboard" && defaultScheme() === "touch") saved["scheme"] = "touch";
    return readSetup(saved);
  } catch {
    return { ...DEFAULT_SETUP };
  }
}

export function saveSetup(setup: Setup): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...setup, touchAware: true }));
  } catch {
    // Blocked storage only means the choice is not remembered.
  }
}

export function toMatchSetup(setup: Setup): MatchSetup {
  const scenario = setup.mode === "free" ? scenarioById(setup.scenario) : undefined;
  return {
    sortie: runwayMode(setup.mode),
    freeFlight: freeMode(setup.mode),
    airQuake: setup.mode === "airquake",
    ...(scenario ? { scenario: scenario.id } : {}),
    start: scenario?.start.position ?? (runwayMode(setup.mode) ? setup.start : "runway"),
    base: scenario?.start.base ?? (runwayMode(setup.mode) ? setup.base : MAIN_BASE.id),
    opponent: setup.opponent,
    weapons: runwayMode(setup.mode) ? "guns" : setup.weapons,
    mission: setup.mission,
    scheme: setup.scheme,
    aircraft: setup.aircraft,
    livery: setup.liveries?.[setup.aircraft],
    enemyAircraft: setup.enemyAircraft,
  };
}

const INTRO_KEY = "dogfight.intro-seen.v3";

export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_KEY, "1");
  } catch {
    // Shown again next time, which is harmless.
  }
}
