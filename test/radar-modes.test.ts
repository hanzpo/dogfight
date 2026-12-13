import { describe, expect, it } from "vitest";
import { Euler, Quaternion, Vector3 } from "three";
import { commandOpponents } from "../src/sim/opponents";
import { fox2Merge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { createSortie } from "../src/sim/sortie";
import type { MissileId } from "../src/sim/airframes";
import type { AircraftState } from "../src/sim/types";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";

function place(aircraft: AircraftState, position: Vector3, headingDeg: number) {
  const yaw = headingDeg * Math.PI / 180;
  aircraft.position.copy(position);
  aircraft.orientation.copy(new Quaternion().setFromEuler(new Euler(-aircraft.aoaRad, yaw, 0, "YXZ")));
  aircraft.velocity.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(250);
}

function engagement(airframe: "f16c" | "su27s" = "f16c") {
  const sim = new DogfightSimulation({ ...fox2Merge, weapons: "full", airframes: { "blue-1": airframe }, seed: 1, maxTime: 60 });
  const [blue, red] = sim.state.aircraft as [AircraftState, AircraftState];
  place(blue, new Vector3(0, 6000, 0), 0);
  place(red, new Vector3(0, 6000, 6000), 180);
  return { sim, blue, red };
}

function run(sim: DogfightSimulation, seconds: number) {
  const until = sim.state.time + seconds;
  while (sim.state.time < until && !sim.state.finished) sim.step();
}

describe("player radar modes", () => {
  it("acquires across the wide search cone and limits close-combat acquisition by range", () => {
    const { sim, blue, red } = engagement();
    red.position.set(3000, 6000, 5200);
    run(sim, 0.1);
    expect(blue.radar?.targetId).toBe("red-1");

    red.position.set(6000, 6000, 10_400);
    blue.radar!.targetId = undefined;
    blue.seeker.targetId = undefined;
    blue.commandedControls = { ...blue.commandedControls, radarMode: true };
    sim.step();
    blue.commandedControls = { ...blue.commandedControls, radarMode: false };
    run(sim, 0.1);
    expect(blue.radar?.mode).toBe("combat");
    expect(blue.radar?.targetId).toBeUndefined();

    red.position.set(4000, 6000, 3000);
    run(sim, 0.1);
    expect(blue.radar?.targetId).toBe("red-1");
  });

  it("cues a helmet-sighted R-73 off the nose", () => {
    const helmet = engagement("su27s");
    helmet.sim.state.aircraft.forEach(jet => { jet.stores.selected = "r73"; });
    place(helmet.red, new Vector3(1720, 6000, 2460), 0);
    run(helmet.sim, 0.1);
    expect(helmet.blue.seeker.targetId).toBe("red-1");

    const ordinary = engagement("f16c");
    ordinary.sim.state.aircraft.forEach(jet => { jet.stores.selected = "aim9m"; });
    place(ordinary.red, new Vector3(1720, 6000, 2460), 0);
    run(ordinary.sim, 0.1);
    expect(ordinary.blue.seeker.targetId).toBeUndefined();
  });

  it("accepts radar-mode presses in duel and sortie input", () => {
    const duel = new PilotInput(DEFAULT_SETTINGS);
    duel.setKey(DEFAULT_SETTINGS.bindings.radar, true);
    expect(duel.sample(1 / 120, 2).radarMode).toBe(true);
    const sortie = new PilotInput(DEFAULT_SETTINGS);
    sortie.setKey(DEFAULT_SETTINGS.bindings.radar, true);
    expect(sortie.groundControls().radarMode).toBe(true);
    const touch = new PilotInput(DEFAULT_SETTINGS);
    touch.queueRadarMode();
    expect(touch.groundControls().radarMode).toBe(true);
  });
});

describe("opponent countermeasures", () => {
  function response(kind: MissileId) {
    const state = createSortie("f16c");
    const player = state.aircraft[0]!;
    const opponent = state.sortie.opponents[0]!;
    const jet = state.aircraft.find(aircraft => aircraft.id === opponent.id)!;
    state.sortie.phase = "flight";
    state.sortie.alarm = true;
    opponent.engaged = true;
    const position = jet.position.clone().add(new Vector3(0, 0, 1000));
    state.missiles.push({
      id: 1,
      kind,
      ownerId: player.id,
      position,
      previousPosition: position.clone(),
      velocity: new Vector3(0, 0, -500),
      age: 0,
      motorRemainingS: 1,
      massKg: 100,
      track: { kind: "aircraft", id: jet.id },
      flaresSeen: [],
      chaffSeen: [],
    });
    commandOpponents(state);
    return jet.commandedControls;
  }

  it("uses flares against heat seekers and chaff against radar missiles", () => {
    expect(response("aim9m").flare).toBe(true);
    expect(response("aim120c").chaff).toBe(true);
  });
});
