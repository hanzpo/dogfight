import { describe, expect, it } from "vitest";
import { SCRIPTED_INFO } from "../src/agents/agent";
import { EnergyFighterAgent } from "../src/agents/baselines";
import { REPLAY_VERSION, ReplayAgent, ReplayRecorder, parseReplay } from "../src/sim/replay";
import { fox2Merge, neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { rebuildState, sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { duelScenario } from "../src/sim/scenario";

async function recordMatch(maxTime = 25) {
  const scenario = { ...neutralMerge, maxTime };
  const sim = new DogfightSimulation(scenario);
  sim.attachAgent("blue-1", new EnergyFighterAgent("blue-1"));
  sim.attachAgent("red-1", new EnergyFighterAgent("red-1"));
  const recorder = new ReplayRecorder(scenario, {
    "blue-1": SCRIPTED_INFO("energy-fighter"),
    "red-1": SCRIPTED_INFO("energy-fighter"),
  });
  await sim.runHeadless((state) => recorder.capture(state));
  recorder.finish(sim.decisions, sim.summary());
  return { sim, recorder, scenario };
}

describe("replays", () => {
  it("shows the missile the pilot had selected, not the airframe's usual one", () => {
    const scenario = duelScenario("full");
    const sim = new DogfightSimulation(scenario);
    const recorder = new ReplayRecorder(scenario, {});
    const fly = (missileType?: number) => {
      sim.setHumanControls("blue-1", { pitch: 0, roll: 0, yaw: 0, throttle: 0.85, fire: false, ...(missileType === undefined ? {} : { missileType }) });
      sim.setHumanControls("red-1", { pitch: 0, roll: 0, yaw: 0, throttle: 0.85, fire: false });
      sim.step();
      recorder.captureNow(sim.state);
    };
    fly();
    const first = sim.state.time;
    expect(sim.state.aircraft[0]!.stores.selected).toBe("aim120c");
    for (let tick = 0; tick < 4; tick++) fly(1);
    expect(sim.state.aircraft[0]!.stores.selected).toBe("aim9m");
    expect(rebuildState(recorder.replay, first).aircraft[0]!.stores.selected).toBe("aim120c");
    expect(rebuildState(recorder.replay, sim.state.time).aircraft[0]!.stores.selected).toBe("aim9m");
  });

  it("records frames, events, decisions and the result", async () => {
    const { sim, recorder } = await recordMatch();
    const replay = recorder.replay;
    expect(replay.version).toBe(REPLAY_VERSION);
    expect(replay.frames.length).toBeGreaterThan(50);
    expect(replay.decisions.length).toBeGreaterThan(10);
    expect(replay.events.length).toBeGreaterThan(0);
    expect(replay.summary?.scenarioId).toBe(sim.config.id);
    expect(replay.agents["blue-1"]?.name).toBe("energy-fighter");

    const frame = replay.frames[10]!;
    expect(frame.aircraft).toHaveLength(2);
    expect(frame.aircraft[0]!.q).toHaveLength(4);
    expect(frame.t).toBeGreaterThan(0);
    expect(frame.aircraft[0]!.s).toHaveLength(7);
    expect(frame.aircraft[0]!.s[2]).toBeGreaterThan(0);
  });

  it("round-trips through JSON and rejects a foreign file", async () => {
    const { recorder } = await recordMatch(5);
    const parsed = parseReplay(recorder.toJSON());
    expect(parsed.frames.length).toBe(recorder.replay.frames.length);
    expect(() => parseReplay(JSON.stringify({ format: "something-else" }))).toThrow();
    expect(() => parseReplay(JSON.stringify({ format: "dogfight-replay", version: 1 }))).toThrow(/version/);
  });

  it("reproduces a match exactly from the decision log alone", async () => {
    const { sim, recorder, scenario } = await recordMatch(25);
    const replay = parseReplay(recorder.toJSON());

    const reproduction = new DogfightSimulation(scenario);
    reproduction.attachAgent("blue-1", new ReplayAgent("blue-1", replay, "blue-1"));
    reproduction.attachAgent("red-1", new ReplayAgent("red-1", replay, "red-1"));
    await reproduction.runHeadless();

    expect(reproduction.state.time).toBeCloseTo(sim.state.time, 6);
    expect(reproduction.state.winnerId).toBe(sim.state.winnerId);
    expect(reproduction.state.finishReason).toBe(sim.state.finishReason);
    for (const [index, aircraft] of reproduction.state.aircraft.entries()) {
      const original = sim.state.aircraft[index]!;
      expect(aircraft.position.distanceTo(original.position)).toBeLessThan(1e-6);
      expect(aircraft.ammo).toBe(original.ammo);
      expect(aircraft.damage.integrity).toBeCloseTo(original.damage.integrity, 9);
    }
  });
});

/**
 * Anyone can hand the player a file, so it checks the shape and not just the
 * label. A replay carrying the right format tag but no frames was accepted, and
 * the page then died reading `frames.length`: a blank screen, no reason given.
 */
describe("opening a replay file", () => {
  it("refuses a file that is not a replay, and says why", () => {
    expect(() => parseReplay("hello")).toThrow(/not even JSON/i);
    expect(() => parseReplay(JSON.stringify({ format: "dogfight-replay", version: REPLAY_VERSION }))).toThrow(/no frames/i);
  });
});

describe("replayed tracers", () => {
  it("records both ends of every tracer, so playback never has to guess", async () => {
    const scenario = { ...neutralMerge, maxTime: 6 };
    const sim = new DogfightSimulation(scenario);
    const recorder = new ReplayRecorder(scenario, {
      "blue-1": SCRIPTED_INFO("gunner"),
      "red-1": SCRIPTED_INFO("target"),
    });
    await sim.runHeadless((state) => {
      state.aircraft[0]!.commandedControls.fire = true;
      recorder.capture(state);
    });

    const withTracers = recorder.replay.frames.filter((frame) => (frame.projectiles?.length ?? 0) > 0);
    expect(withTracers.length).toBeGreaterThan(5);

    for (const frame of withTracers) {
      for (const segment of frame.projectiles!) {
        expect(segment).toHaveLength(6);
        const [ax, ay, az, bx, by, bz] = segment;
        const length = Math.hypot(bx! - ax!, by! - ay!, bz! - az!);
        expect(length).toBeLessThan(40);
        expect(Math.abs(by! - ay!)).toBeLessThan(length * 0.9);
      }
    }
  }, 60_000);
});

describe("replayed missiles", () => {
  it("keeps the store each missile was, so playback draws the right model", () => {
    const scenario = { ...fox2Merge, airframes: { "blue-1": "f15c", "red-1": "mig29a" } } as const;
    const sim = new DogfightSimulation(scenario);
    const recorder = new ReplayRecorder(scenario, {});
    for (let tick = 0; tick < 30; tick++) {
      for (const jet of sim.state.aircraft) jet.commandedControls.missile = tick < 2;
      sim.step();
      recorder.capture(sim.state);
    }
    recorder.captureNow(sim.state);
    const frame = recorder.replay.frames.at(-1)!;
    expect(frame.missiles?.map((missile) => [missile[7], missile[8]])).toEqual([[0, "aim9m"], [1, "r60m"]]);

    const replay = parseReplay(recorder.toJSON());
    const drawn = sampleAt(replay, frame.t)?.missiles?.map((missile) => missile.store);
    expect(drawn).toEqual(["aim9m", "r60m"]);
  });
});
