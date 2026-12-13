import { liveryFor } from "./liveries";
import { Vector3 } from "three";
import { FLIGHT_DT } from "./config";
import { createAircraft, createWorld, type Placement } from "./aircraft";
import { heightAboveGround } from "./terrain";
import { Random } from "./random";
import { startInFlight } from "./trim";
import type { AircraftState, MatchState, Loadout, ScenarioConfig } from "./types";
import { radians } from "../math";

export const neutralMerge: ScenarioConfig = {
  id: "neutral-merge-v2",
  seed: 0xd06f16,
  fixedDt: FLIGHT_DT,
  maxTime: 300,
  originLatitudeDeg: 36.0,
  originLongitudeDeg: -115.0,
  startAltitudeM: 6_000,
  startSpeedMps: 250,
  startSeparationM: 8_000,
  startLateralOffsetM: 0,
  startAltitudeSplitM: 0,
  startHeadingCrossingDeg: 180,
  hardDeckAglM: 150,
  arenaRadiusM: 30_000,
};

function placements(config: ScenarioConfig): [Placement, Placement] {
  const half = config.startSeparationM / 2;
  const lateral = config.startLateralOffsetM / 2;
  const split = config.startAltitudeSplitM / 2;
  // Split between the two: giving one aircraft the whole crossing angle and
  // the other a heading of zero hands it the merge, and self-play went 8-2.
  const deviation = (180 - config.startHeadingCrossingDeg) / 2;
  return [
    {
      id: "blue-1",
      team: "blue",
      position: new Vector3(-lateral, config.startAltitudeM - split, -half),
      headingDeg: deviation,
    },
    {
      id: "red-1",
      team: "red",
      position: new Vector3(lateral, config.startAltitudeM + split, half),
      headingDeg: 180 - deviation,
    },
  ];
}

function makeAircraft(placement: Placement, config: ScenarioConfig): AircraftState {
  const id = config.airframes?.[placement.id] ?? "f16c";
  const jet = createAircraft(placement,id,config);
  const paint = liveryFor(id, config.liveries?.[placement.id]);
  if (paint.id) jet.livery = paint.id;
  const {x,y,z} = jet.position;
  startInFlight(jet,config.startSpeedMps,{
    headingRad:radians(placement.headingDeg), heightAboveGroundM:heightAboveGround(x,y,z),
  });
  return jet;
}

export function createNeutralMerge(config: ScenarioConfig = neutralMerge): MatchState {
  return createWorld(placements(config).map(placement => makeAircraft(placement,config)));
}

/** The same merge with two AIM-9Ms and a dispenser full of flares on each jet. */
export const fox2Merge: ScenarioConfig = {
  ...neutralMerge,
  id: "neutral-merge-v2-fox2",
  weapons: "fox2",
};

export function duelScenario(loadout: Loadout): ScenarioConfig {
  switch (loadout) {
    case "guns":
      return neutralMerge;
    case "fox2":
      return fox2Merge;
    case "single":
    case "full":
      return { ...fox2Merge, id: "neutral-merge-v2-" + loadout, weapons: loadout };
    default:
      return loadout satisfies never;
  }
}

export function scenarioVariant(seed: number, base: ScenarioConfig = neutralMerge): ScenarioConfig {
  const rng = new Random(seed);
  const spread = (magnitude: number) => (rng.next() * 2 - 1) * magnitude;
  return {
    ...base,
    id: `${base.id}+v${seed}`,
    seed,
    startAltitudeM: base.startAltitudeM + spread(1_200),
    startSpeedMps: base.startSpeedMps + spread(45),
    startSeparationM: base.startSeparationM + spread(2_000),
    startLateralOffsetM: spread(1_800),
    startAltitudeSplitM: spread(1_500),
    startHeadingCrossingDeg: 180 - Math.abs(spread(70)),
  };
}

export function mirrorScenario(scenario: ScenarioConfig): ScenarioConfig {
  return {
    ...scenario,
    id: `${scenario.id}m`,
    startAltitudeSplitM: -scenario.startAltitudeSplitM,
    startLateralOffsetM: -scenario.startLateralOffsetM,
  };
}

export function scenarioSet(count: number, base: ScenarioConfig = neutralMerge): ScenarioConfig[] {
  const scenarios: ScenarioConfig[] = [];
  for (let index = 0; scenarios.length < count; index += 1) {
    const variant = scenarioVariant(base.seed + index * 7919, base);
    scenarios.push(variant);
    if (scenarios.length < count) scenarios.push(mirrorScenario(variant));
  }
  return scenarios;
}
