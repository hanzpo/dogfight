import { describe, expect, it, vi } from "vitest";
import { CHAFF } from "../src/sim/countermeasures";
import { FLARE } from "../src/sim/config";
import { createFreeFlight, editFreeFlight } from "../src/sim/sortie";
import { guidanceOf } from "../src/sim/missile";
import { fox2Merge, neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";

function run(sim: DogfightSimulation, seconds: number) {
  const until = sim.state.time + seconds;
  while (sim.state.time < until && !sim.state.finished) sim.step();
}

describe("chaff", () => {
  it("fills the dispenser at the start of a flight as a map reset does, whatever hangs on the pylons", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" });
    const jet = state.aircraft[0]!;
    expect(jet.stores.flares).toBe(FLARE.carried);
    expect(jet.stores.chaff).toBe(CHAFF.carried);
    editFreeFlight(state, [], true, false);
    expect(jet.stores.chaff).toBe(CHAFF.carried);
  });


  it("is carried with combat stores and dispenses one salvo per press", () => {
    const clean = new DogfightSimulation({ ...neutralMerge, seed: 1 });
    expect(clean.state.aircraft[0]!.stores.chaff).toBe(0);
    const sim = new DogfightSimulation({ ...fox2Merge, seed: 1, maxTime: 60 });
    const jet = sim.state.aircraft[1]!;
    expect(jet.stores.chaff).toBe(CHAFF.carried);
    jet.commandedControls = { ...jet.commandedControls, chaff: true };
    run(sim, 0.1);
    expect(sim.state.chaff).toHaveLength(1);
    run(sim, 1);
    expect(sim.state.chaff).toHaveLength(CHAFF.salvo);
    expect(jet.stores.chaff).toBe(CHAFF.carried - CHAFF.salvo);
    expect(sim.state.events.filter(event => event.type === "chaff")).toHaveLength(1);
    jet.commandedControls = { ...jet.commandedControls, chaff: false };
    run(sim, 0.1);
    jet.commandedControls = { ...jet.commandedControls, chaff: true };
    run(sim, 0.3);
    expect(jet.stores.chaff).toBe(CHAFF.carried - CHAFF.salvo * 2);
  });

  it("can pull a radar missile off a nearby target", () => {
    const sim = new DogfightSimulation({ ...fox2Merge, weapons: "full", seed: 1, maxTime: 60 });
    const [blue, red] = sim.state.aircraft;
    run(sim, 0.1);
    blue!.commandedControls = { ...blue!.commandedControls, missile: true };
    run(sim, 0.1);
    blue!.commandedControls = { ...blue!.commandedControls, missile: false };
    expect(sim.state.missiles).toHaveLength(1);
    expect(guidanceOf(sim.state.missiles[0]!.kind)).not.toBe("ir");
    red!.commandedControls = { ...red!.commandedControls, chaff: true };
    run(sim, 0.3);
    red!.commandedControls = { ...red!.commandedControls, chaff: false };
    run(sim, 1);
    expect(sim.state.events.some(event => event.type === "missile-decoyed" && event.detail === "seeker took chaff")).toBe(true);
  });

  it("has keyboard, gamepad and touch inputs", () => {
    const keyboard = new PilotInput(DEFAULT_SETTINGS);
    keyboard.setKey(DEFAULT_SETTINGS.bindings.chaff, true);
    expect(keyboard.sample(1 / 120).chaff).toBe(true);

    const touch = new PilotInput(DEFAULT_SETTINGS);
    touch.scheme = "touch";
    touch.setTouchAction("chaff", true);
    expect(touch.sample(1 / 120).chaff).toBe(true);

    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[4] = { pressed: true, value: 1 };
    vi.stubGlobal("navigator", { getGamepads: () => [{ connected: true, index: 0, id: "pad", axes: [0, 0, 0, 0], buttons }] });
    try {
      const gamepad = new PilotInput(DEFAULT_SETTINGS);
      gamepad.scheme = "gamepad";
      expect(gamepad.sample(1 / 120).chaff).toBe(false);
      buttons[4] = { pressed: false, value: 0 };
      expect(gamepad.sample(1 / 120).chaff).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
