import assert from "node:assert/strict";
import type { AirframeId } from "../../src/sim/airframes";
import { bodyAxes, stepAircraft } from "../../src/sim/flight-model";
import { SORTIE_HZ } from "../../src/sim/runway";
import { createNeutralMerge, neutralMerge } from "../../src/sim/scenario";
import { DogfightSimulation } from "../../src/sim/simulation";
import { createFreeFlight, createSortie, stepSortie } from "../../src/sim/sortie";

const CLEAN = { preset: "clean" };

// Allow altitude for the entire descending roll trace. Contact and
// boundary rulings are tested separately from unconstrained motion.
export function compareCleanFlight(id: AirframeId, startAltitudeM = 10_000, seconds = 30) {
  const config = { ...neutralMerge, startAltitudeM, airframes:{"blue-1":id} };
  const spawn = () => {
    const jet = createNeutralMerge(config).aircraft[0]!;
    jet.seeker.targetId = undefined;
    return jet;
  };
  const reference = spawn();
  const duel = new DogfightSimulation(config);
  const mission = createSortie(id, CLEAN);
  const free = createFreeFlight(id, [], CLEAN);
  for (const mode of [mission, free]) {
    mode.aircraft[0] = spawn();
    Object.assign(mode.sortie,{phase:"flight",gearTicks:0,gearDown:false,weightOnWheels:false});
  }
  let inverted = false;
  assert.equal(neutralMerge.fixedDt,1/SORTIE_HZ);
  const ticks = seconds * SORTIE_HZ;
  for (let tick = 0; tick < ticks; tick++) {
    const input = {
      pitch:tick < 600 ? 0 : Math.sin(tick / 175) * .6,
      roll:tick < 360 ? 1 : Math.sin(tick / 126),
      yaw:.15 * Math.sin(tick / 98),
      throttle:.77 + .2 * Math.cos(tick / 300),
      fire:false,
    };
    reference.commandedControls = {...input};
    stepAircraft(reference,config.fixedDt);
    duel.state.aircraft[0]!.commandedControls = {...input};
    duel.step();
    stepSortie(mission,{...input},{gear:false,brake:false});
    stepSortie(free,{...input},{gear:false,brake:false});
    assert.deepStrictEqual(duel.state.aircraft[0],reference,id + " duel, tick " + tick);
    assert.deepStrictEqual(mission.aircraft[0],reference,id + " mission, tick " + tick);
    assert.deepStrictEqual(free.aircraft[0],reference,id + " free flight, tick " + tick);
    inverted ||= bodyAxes(reference.orientation).up.y < -.99;
  }
  assert(inverted,id + " must pass through inverted flight");
  assert(!mission.finished && !free.finished && !duel.state.finished);
  return ticks;
}
