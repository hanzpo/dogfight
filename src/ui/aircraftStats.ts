import { AIRFRAMES, type AirframeId } from "../sim/airframes";
import { STORES } from "../sim/weapons/catalog";
import { duelLoad } from "../sim/weapons/loadouts";
import { GRAVITY_MPS2, atmosphere } from "../sim/atmosphere";
import { thrustAtPower } from "../sim/engine";
import { bestSustainedTurn, combatMass, cornerSpeed, maximumLevelSpeed, specificExcessPower, stallSpeed } from "../sim/performance";

export interface AircraftStat {
  label: string;
  value: string;
  unit: string;
  note: string;
}

export interface AircraftCard {
  id: AirframeId;
  name: string;
  short: string;
  role: string;
  configuration: string;
  basis: string;
  stats: AircraftStat[];
}

const SHORT: Partial<Record<AirframeId, string>> = { m2000c: "Mirage", jas39c: "Gripen" };
const HIGH_M = 11_000;
const TURN_M = 1_500;

const whole = (value: number) => Math.round(value).toLocaleString("en-US");
const kmh = (mps: number) => whole(mps * 3.6);

const names = new Map<AirframeId, Omit<AircraftCard, "stats">>();
const measured = new Map<AirframeId, AircraftStat[]>();

function measure(id: AirframeId): AircraftStat[] {
  const frame = AIRFRAMES[id];
  const mass = combatMass(frame);
  const high = maximumLevelSpeed(HIGH_M, frame);
  const low = maximumLevelSpeed(0, frame);
  let climb = 0;
  for (let speed = 100; speed <= 420; speed += 5) climb = Math.max(climb, specificExcessPower(0, speed, 1, mass, true, frame));
  const corner = cornerSpeed(TURN_M, mass, frame);
  const sustained = bestSustainedTurn(TURN_M, mass, frame);
  return [
    { label: "Top speed", value: `Mach ${(high / atmosphere(HIGH_M).speedOfSoundMps).toFixed(2)}`, unit: "", note: `${kmh(high)} km/h at 11 km` },
    { label: "Sea level speed", value: kmh(low), unit: "km/h", note: `Mach ${(low / atmosphere(0).speedOfSoundMps).toFixed(2)}` },
    { label: "Climb rate", value: whole(climb), unit: "m/s", note: "at sea level" },
    { label: "Thrust to weight", value: (thrustAtPower(2, 0, 0, frame.engine) / (mass * GRAVITY_MPS2)).toFixed(2), unit: "", note: `${whole(mass)} kg` },
    { label: "Peak turn", value: corner.turnRateDegS.toFixed(1), unit: "°/s", note: `at ${kmh(corner.speedMps)} km/h` },
    { label: "Sustained turn", value: sustained.turnRateDegS.toFixed(1), unit: "°/s", note: `${sustained.loadFactor.toFixed(1)} g at ${kmh(sustained.speedMps)} km/h` },
    { label: "G limit", value: String(frame.flcs.maxLoadFactor), unit: "g", note: `${whole(mass / frame.geometry.wingAreaM2)} kg/m² wing load` },
    { label: "Minimum speed", value: kmh(stallSpeed(0, mass, frame)), unit: "km/h", note: "at sea level" },
  ];
}

export function aircraftName(id: AirframeId): Omit<AircraftCard, "stats"> {
  let entry = names.get(id);
  if (!entry) {
    const frame = AIRFRAMES[id];
    const gun = frame.gun;
    entry = {
      id,
      name: frame.name,
      short: SHORT[id] ?? frame.name,
      role: frame.role,
      basis: `Measured from the flight model with no stores and ${Math.round(frame.mass.startFuelFraction * 100)}% fuel. Turn rates are at 1,500 m.`,
      configuration: `${gun.name} ${Math.round(gun.projectileDiameterM * 1_000)} mm, ${whole(gun.ratePerSecond * 60)} rpm, ${gun.ammunition} rounds · ${STORES[Object.values(duelLoad(id, "fox2"))[0]!.store].name}`,
    };
    names.set(id, entry);
  }
  return entry;
}

export function aircraftCard(id: AirframeId): AircraftCard {
  let stats = measured.get(id);
  if (!stats) {
    stats = measure(id);
    measured.set(id, stats);
  }
  return { ...aircraftName(id), stats };
}
