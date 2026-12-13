import { solveIncreasing } from "../math";

export const SEA_LEVEL_DENSITY = 1.225;
export const SEA_LEVEL_PRESSURE = 101_325;
export const SEA_LEVEL_TEMPERATURE = 288.15;
export const GRAVITY_MPS2 = 9.80665;

/** Schedule a dynamic-pressure limit from equivalent airspeed in knots. */
export function pressureAtKeas(knots: number) {
  return .5 * SEA_LEVEL_DENSITY * (knots * 1852 / 3600) ** 2;
}

const LAPSE_RATE = 0.0065;
const GAS_CONSTANT = 287.05287;
const GAMMA = 1.4;
export const TROPOPAUSE_ALT = 11_000;
const TROPOPAUSE_TEMP = SEA_LEVEL_TEMPERATURE - LAPSE_RATE * TROPOPAUSE_ALT;
const TROPOPAUSE_PRESSURE =
  SEA_LEVEL_PRESSURE * (TROPOPAUSE_TEMP / SEA_LEVEL_TEMPERATURE) ** (GRAVITY_MPS2 / (LAPSE_RATE * GAS_CONSTANT));

export interface AtmosphereSample {
  temperatureK: number;
  pressurePa: number;
  densityKgM3: number;
  speedOfSoundMps: number;
}

export function atmosphere(altitudeM: number): AtmosphereSample {
  const h = Math.max(altitudeM, 0);
  let temperatureK: number;
  let pressurePa: number;
  if (h <= TROPOPAUSE_ALT) {
    temperatureK = SEA_LEVEL_TEMPERATURE - LAPSE_RATE * h;
    pressurePa =
      SEA_LEVEL_PRESSURE * (temperatureK / SEA_LEVEL_TEMPERATURE) ** (GRAVITY_MPS2 / (LAPSE_RATE * GAS_CONSTANT));
  } else {
    temperatureK = TROPOPAUSE_TEMP;
    pressurePa =
      TROPOPAUSE_PRESSURE * Math.exp((-GRAVITY_MPS2 * (h - TROPOPAUSE_ALT)) / (GAS_CONSTANT * TROPOPAUSE_TEMP));
  }
  const densityKgM3 = pressurePa / (GAS_CONSTANT * temperatureK);
  return {
    temperatureK,
    pressurePa,
    densityKgM3,
    speedOfSoundMps: Math.sqrt(GAMMA * GAS_CONSTANT * temperatureK),
  };
}

export function airDensity(altitudeM: number): number {
  return atmosphere(altitudeM).densityKgM3;
}

export function speedOfSound(altitudeM: number): number {
  return atmosphere(altitudeM).speedOfSoundMps;
}

export function densityRatio(altitudeM: number): number {
  return airDensity(altitudeM) / SEA_LEVEL_DENSITY;
}

export function equivalentAirspeed(trueAirspeedMps: number, altitudeM: number): number {
  return trueAirspeedMps * Math.sqrt(densityRatio(altitudeM));
}

const SEA_LEVEL_SOUND_MPS = Math.sqrt(GAMMA * GAS_CONSTANT * SEA_LEVEL_TEMPERATURE);
const SONIC_IMPACT_RATIO = 1.2 ** 3.5 - 1;

// Impact pressure divided by ambient static pressure. For gamma = 1.4
// the Rayleigh pitot formula includes the normal shock above Mach one.
// https://society-of-flight-test-engineers.github.io/quarto-handbook/04-pitot-statics.html
export function impactRatio(mach: number) {
  const m2 = mach * mach;
  if (mach <= 1) return Math.expm1(3.5 * Math.log1p(.2 * m2));
  return 1.2 * m2 * (7.2 * m2 / (7 * m2 - 1)) ** 2.5 - 1;
}

/** Ideal pitot reading in m/s. Match the impact pressure at standard sea
 * level. Supersonic flight aloft can still give a subsonic indication. */
export function calibratedAirspeedFromMach(mach: number, pressurePa: number): number {
  if (pressurePa === SEA_LEVEL_PRESSURE) return mach * SEA_LEVEL_SOUND_MPS;
  const ratio = impactRatio(mach) * (pressurePa / SEA_LEVEL_PRESSURE);
  if (ratio <= SONIC_IMPACT_RATIO) {
    return SEA_LEVEL_SOUND_MPS * Math.sqrt(5 * Math.expm1(Math.log1p(ratio) / 3.5));
  }
  // In the supersonic relation, total/static pressure exceeds 1.2 M².
  const upper = Math.sqrt((1 + ratio) / 1.2);
  return SEA_LEVEL_SOUND_MPS * solveIncreasing(1, upper, m => impactRatio(m) - ratio, 32);
}
