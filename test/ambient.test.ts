import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import { bodyAxes } from "../src/sim/flight-model";
import { SERVICE_LANE, TOWER_PAD, fieldElevation, groundAt, runwayAt } from "../src/sim/airfield";
import { ambientStrike, createAmbient, stepAmbient } from "../src/sim/ambient";
import { FLOCKS, birdAt, parkedAircraft, servicePose, serviceVehicles } from "../src/sim/ambient/base";
import { civilPose, civilTraffic } from "../src/sim/ambient/civil";
import { HULLS, fleet, shipPose } from "../src/sim/ambient/sea";
import { pose, type Pose, type Track } from "../src/sim/ambient/track";
import { carPose, roadTraffic } from "../src/sim/ambient/traffic";
import { cloneFlight } from "../src/sim/flight-log";
import { obstacles, solidEntry, type Solid } from "../src/sim/obstacles";
import { onRoad } from "../src/sim/roads";
import { SORTIE_HZ } from "../src/sim/runway";
import { SCENARIOS } from "../src/sim/scenarios";
import { createFreeFlight, stepSortie, type SortieState } from "../src/sim/sortie";
import { AIRBASES, MAIN_BASE, baseById, toLocal, toWorld } from "../src/sim/world";

const parked = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false };
const level = { pitch: 0, roll: 0, yaw: 0, throttle: .8, fire: false };

function sample(track: Track, step: number, visit: (p: Pose, t: number) => void) {
  const p = pose();
  for (let t = 0; t <= track.duration; t += step) visit(track.at(t, p), t);
}

/** Points on the ground no traffic may use: runway starts, ramp starts and the service pad. */
function startSpots() {
  return AIRBASES.flatMap(base => [
    toWorld(base, 0, base.halfLength - 110),
    toWorld(base, base.ramp.u, base.ramp.v),
  ]);
}

function onServicePad(x: number, z: number) {
  const { u, v } = toLocal(MAIN_BASE, x, z);
  return [TOWER_PAD, SERVICE_LANE].some(r => Math.abs(u - r.x) < r.w / 2 && Math.abs(v - r.z) < r.d / 2);
}

const units = SCENARIOS.flatMap(s => (s.ground ?? []).flatMap(g => g.units));

describe("ambient traffic", () => {
  it("is a function of sim time, and a restored checkpoint carries on exactly", () => {
    const p = pose(), q = pose();
    for (const t of [0, 917.3, 5000]) {
      for (const ship of fleet()) expect(shipPose(ship, t, p)).toEqual(shipPose(ship, t, q));
      for (const car of roadTraffic().slice(0, 20)) expect(carPose(car, t, p)).toEqual(carPose(car, t, q));
      expect(birdAt(FLOCKS[0]!, 3, t, p)).toEqual(birdAt(FLOCKS[0]!, 3, t, q));
    }
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "skerry");
    const brakes = { gear: true, brake: true };
    for (let i = 0; i < 150 * SORTIE_HZ; i++) stepSortie(state, parked, brakes);
    const resumed = cloneFlight(state);
    for (const run of [state, resumed]) for (let i = 0; i < 60 * SORTIE_HZ; i++) stepSortie(run, parked, brakes);
    expect(resumed.sortie.ambient).toEqual(state.sortie.ambient);
    const circuit = civilTraffic().findIndex(c => c.kind === "light");
    expect(state.sortie.ambient.low[circuit]).toBeGreaterThanOrEqual(0);
    civilTraffic().forEach((c, i) => expect(civilPose(c, i, resumed.time, resumed.sortie.ambient, p))
      .toEqual(civilPose(c, i, state.time, state.sortie.ambient, q)));
  });

  it("keeps ships in water deeper than their draught", () => {
    for (const ship of fleet()) {
      const hull = HULLS[ship.kind];
      sample(ship.track, 10, p => {
        if (ship.berths?.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 250)) return;
        for (const along of [-hull.length / 2, 0, hull.length / 2]) {
          const x = p.x + Math.sin(p.yaw) * along, z = p.z + Math.cos(p.yaw) * along;
          expect(fieldElevation(x, z), ship.name).toBeLessThan(-hull.draught);
        }
      });
    }
  });

  it("keeps road vehicles on the roads and off runways and scenario units", () => {
    const kell = baseById("kell");
    const tracks = new Set(roadTraffic().map(c => c.track));
    for (const track of tracks) sample(track, 2, p => {
      const { u, v } = toLocal(kell, p.x, p.z);
      const highway = Math.abs(u) < kell.halfWidth && v > kell.halfLength + 100;
      expect(onRoad(p.x, p.z) || highway).toBe(true);
      expect(runwayAt(p.x, p.z)).toBeUndefined();
      expect(Math.abs(p.y - groundAt(p.x, p.z))).toBeLessThan(.5);
      for (const unit of units) expect(Math.hypot(p.x - unit.x, p.z - unit.z)).toBeGreaterThan(300);
    });
  });

  it("keeps apron traffic and parked aircraft off runways, start spots and the service pad", () => {
    const spots = startSpots();
    const clear = (x: number, z: number) => {
      expect(runwayAt(x, z)).toBeUndefined();
      expect(onServicePad(x, z)).toBe(false);
      for (const s of spots) expect(Math.hypot(x - s.x, z - s.z)).toBeGreaterThan(40);
    };
    for (const vehicle of serviceVehicles()) {
      const p = pose();
      for (let t = 0; t < vehicle.track.duration; t += 2) {
        servicePose(vehicle, t, 0, p);
        clear(p.x, p.z);
      }
    }
    for (const plane of parkedAircraft()) clear(plane.x, plane.z);
  });

  it("flies civil traffic above the ground, clear of structures, onto real runways", () => {
    const solids = obstacles();
    const near: Solid[] = [];
    const spots = startSpots();
    const a = new Vector3(), b = new Vector3();
    civilTraffic().forEach(civil => {
      for (const track of [civil.track, ...(civil.arounds ?? [])]) {
        let last: Pose | undefined;
        sample(track, .5, p => {
          const ground = groundAt(p.x, p.z);
          expect(p.y, civil.name).toBeGreaterThan(ground - .3);
          const { u, v } = toLocal(civil.base, p.x, p.z);
          if (Math.abs(u) > 3000 || Math.abs(v) > civil.base.halfLength + 3000) expect(p.y - ground, civil.name).toBeGreaterThan(civil.kind === "helicopter" ? 30 : 150);
          if (p.y - ground < 2) for (const s of spots) expect(Math.hypot(p.x - s.x, p.z - s.z), civil.name).toBeGreaterThan(80);
          if (last) {
            a.set(last.x, last.y + 2.5, last.z);
            b.set(p.x, p.y + 2.5, p.z);
            solids.near(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z), near);
            for (const solid of near) expect(solidEntry(solid, a, b), civil.name + " " + solid.name).toBe(Infinity);
          }
          last = { ...p };
        });
      }
      if (civil.kind === "airliner") {
        const p = civil.track.at(civil.track.mark("touchdown"), pose());
        expect(runwayAt(p.x, p.z)).toBe(civil.base);
        expect(p.y).toBeCloseTo(civil.base.height, 0);
      }
    });
  });

  it("holds or goes around while the pilot sits on the runway", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "ellis");
    const ellis = baseById("ellis");
    const jet = state.aircraft[0]!;
    const brakes = { gear: true, brake: true };
    const ambient = state.sortie.ambient;
    const airliner = civilTraffic().findIndex(c => c.kind === "airliner");
    const civil = civilTraffic()[airliner]!;
    const hold = civil.hold! - civil.offset;
    state.tick = Math.round((hold - 2) * SORTIE_HZ);
    for (let i = 0; i < 20 * SORTIE_HZ; i++) stepSortie(state, parked, brakes);
    expect(ambient.delay[airliner]).toBeGreaterThan(15);
    const p = civilPose(civil, airliner, state.time, ambient, pose());
    expect(Math.abs(toLocal(ellis, p.x, p.z).u)).toBeGreaterThan(ellis.halfWidth + 20);
    expect(jet.alive).toBe(true);
  });
});

/** Level flight from `from` toward `to` starting at sim time `time`. */
function fly(time: number, from: Vector3, to: Vector3, seconds: number) {
  const state = createFreeFlight("f16c", [], { preset: "clean" }, "airborne");
  state.tick = Math.round(time * SORTIE_HZ);
  const jet = state.aircraft[0]!;
  const nose = bodyAxes(jet.orientation).nose;
  const turn = new Quaternion().setFromUnitVectors(nose, to.clone().sub(from).normalize());
  jet.orientation.premultiply(turn);
  jet.velocity.copy(to.clone().sub(from).normalize().multiplyScalar(jet.velocity.length()));
  jet.position.copy(from);
  for (let i = 0; i < seconds * SORTIE_HZ && !state.finished; i++) stepSortie(state, level, { gear: false, brake: false });
  return state;
}

function crossing(p: Pose, height: number, side: number, ahead = 0) {
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const target = new Vector3(p.x + fx * ahead, p.y + height, p.z + fz * ahead);
  return { from: target.clone().add(new Vector3(fz * side, 0, -fx * side)), to: target };
}

describe("collision with traffic", () => {
  const ship = fleet().find(s => s.kind === "ferry")!;
  const within = (p: Pose) => Math.hypot(p.x, p.z) < 36000;
  let t = 0;
  while (shipPose(ship, t, pose()).speed < 7.5 && t < ship.track.duration) t += 10;
  const at = shipPose(ship, t + 1.6, pose());

  it("crashes into a moving ship and passes over it with room to spare", () => {
    const hit = crossing(at, 10, 400);
    const struck = fly(t, hit.from, hit.to, 4);
    expect(struck.finishReason).toBe("Flew into a ship.");
    const clear = crossing(at, 60, 400);
    const passed = fly(t, clear.from, clear.to, 4);
    expect(passed.finished).toBe(false);
  });

  it("collides with an airliner in flight but not with one passing 60 m away", () => {
    const index = civilTraffic().findIndex(c => c.kind === "airliner");
    const civil = civilTraffic()[index]!;
    const ambient = createAmbient();
    let when = 0;
    for (const p = pose(); when < civil.track.duration; when += 5) {
      civilPose(civil, index, when + 1.4, ambient, p);
      if (within(p) && p.y > 1000 && Math.abs(p.roll) < .02) break;
    }
    expect(when).toBeLessThan(civil.track.duration);
    const p = civilPose(civil, index, when + 1.4, ambient, pose());
    expect(Math.abs(p.roll)).toBeLessThan(.05);
    const run = (side: number) => {
      const target = new Vector3(p.x, p.y + 2.5, p.z);
      const from = target.clone().add(new Vector3(Math.cos(p.yaw) * side, 0, -Math.sin(p.yaw) * side));
      return fly(when, from, target, 3);
    };
    expect(run(260).finishReason).toBe("Collided with an airliner.");
    const miss = (() => {
      const target = new Vector3(p.x, p.y + 60, p.z);
      const from = target.clone().add(new Vector3(Math.cos(p.yaw) * 260, 0, -Math.sin(p.yaw) * 260));
      return fly(when, from, target, 3);
    })();
    expect(miss.finished).toBe(false);
  });

  it("does not crash a jet that merely shares the sky with traffic", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "airborne");
    const jet = state.aircraft[0]!;
    expect(ambientStrike(state, state.sortie.ambient, jet.position.clone(), jet.orientation.clone())).toBeUndefined();
  });

  it("stays within a per-step cost ceiling", () => {
    const state: SortieState = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "ellis");
    const jet = state.aircraft[0]!;
    const start = jet.position.clone(), orientation = jet.orientation.clone();
    for (let i = 0; i < 200; i++) stepAmbient(state, state.sortie.ambient);
    const t0 = performance.now();
    for (let i = 0; i < 2000; i++) {
      stepAmbient(state, state.sortie.ambient);
      ambientStrike(state, state.sortie.ambient, start, orientation);
    }
    expect((performance.now() - t0) / 2000).toBeLessThan(.25);
  });
});
