import { Euler } from "three";
import { describe, expect, it } from "vitest";
import {
  apronAt, basePaved, fieldElevation, groundAt, links, onRunway, padEdge, paved, runwayAt, touchdownDistance,
} from "../src/sim/airfield";
import { airframe } from "../src/sim/airframes";
import { FINAL_DISTANCE, FINAL_SLOPE } from "../src/sim/flight-start";
import { GEAR_LAYOUT } from "../src/sim/gear-geometry";
import { DAM, FEATURES, landform } from "../src/sim/landforms";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, createSortie, stepSortie } from "../src/sim/sortie";
import { SERVICE_SECONDS } from "../src/sim/service";
import { terrainElevation, TERRAIN_GRID_STEP_M } from "../src/sim/terrain";
import { approachSpeed, trimFlight } from "../src/sim/trim";
import { AIRBASES, BASE, designators, LANDMARKS, MAIN_BASE, toLocal, toWorld, WORLD, type Airbase } from "../src/sim/world";
import { selectStore } from "../src/sim/loadout";

const idle = {pitch:0, roll:0, yaw:0, throttle:0, fire:false};
const open = (base: Airbase) => (u: number, v: number) => {
  const p = toWorld(base, u, v);
  return p;
};

describe("airbases", () => {
  it("keeps the main base where the existing field is", () => {
    expect(AIRBASES[0]).toMatchObject({...BASE, headingDeg:180, kind:"main"});
    expect(designators(AIRBASES[0]!)).toEqual(["18", "36"]);
    expect(new Set(AIRBASES.map(b => b.name)).size).toBe(AIRBASES.length);
    expect(AIRBASES.length).toBeGreaterThanOrEqual(7);
    const lengths = AIRBASES.map(b => 2 * b.halfLength);
    expect(Math.min(...lengths)).toBeLessThanOrEqual(1300);
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(3400);
  });

  it.each(AIRBASES)("$name is level across its runway and apron and blends into the terrain", base => {
    const at = open(base);
    const slope = {dx:0, dz:0};
    for (let v = -base.halfLength; v <= base.halfLength; v += 37) for (const u of [-base.halfWidth, 0, base.halfWidth]) {
      const p = at(u, v);
      expect(groundAt(p.x, p.z, slope)).toBeCloseTo(base.height, 6);
      expect(Math.hypot(slope.dx, slope.dz)).toBeLessThan(1e-9);
    }
    const a = base.apron;
    for (let v = a.v0; v <= a.v1; v += 23) for (let u = a.u0; u <= a.u1; u += 23) {
      const p = at(u, v);
      expect(groundAt(p.x, p.z)).toBeCloseTo(base.height, 6);
    }
    // No step at the pad edge, and the open terrain beyond the blend.
    for (let angle = 0; angle < 360; angle += 15) {
      const du = Math.cos(angle * Math.PI / 180), dv = Math.sin(angle * Math.PI / 180);
      let previous = base.height;
      for (let r = 0; r < 9000; r += 25) {
        const p = at(du * r, dv * r);
        const h = fieldElevation(p.x, p.z);
        expect(Math.abs(h - previous)).toBeLessThan(40);
        previous = h;
        if (padEdge(base, du * r, dv * r) > base.pad.blend + 10) {
          expect(h).toBe(landform(terrainElevation(p.x, p.z), p.x, p.z));
          break;
        }
      }
    }
  });

  it("keeps every pad on dry land, apart from other pads and from landforms", () => {
    for (const base of AIRBASES) {
      for (let v = -base.pad.length; v <= base.pad.length; v += 120) for (let u = -base.pad.left; u <= base.pad.right; u += 120) {
        if (padEdge(base, u, v) > 0) continue;
        const p = toWorld(base, u, v);
        expect(fieldElevation(p.x, p.z)).toBeGreaterThan(5);
        expect(Math.hypot(p.x - WORLD.x, p.z - WORLD.z)).toBeLessThan(WORLD.radius - 3000);
        for (const other of AIRBASES) {
          if (other === base) continue;
          const local = toLocal(other, p.x, p.z);
          expect(padEdge(other, local.u, local.v)).toBeGreaterThan(other.pad.blend);
        }
        for (const f of FEATURES) {
          if (f.host === base.id) continue;
          const [x0, z0, x1, z1] = f.box;
          expect(p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1, base.id + " in " + f.id).toBe(false);
        }
      }
    }
  });

  it.each(AIRBASES)("$name reports its runway and pavement in its own frame", base => {
    const at = open(base);
    for (const [u, v] of [[0, 0], [base.halfWidth - .5, base.halfLength - .5], [-base.halfWidth + .5, -base.halfLength + .5]] as const) {
      const p = at(u, v);
      expect(runwayAt(p.x, p.z)).toBe(base);
      expect(onRunway(p.x, p.z)).toBe(true);
      expect(paved(p.x, p.z)).toBe(true);
    }
    for (const [u, v] of [[base.halfWidth + 2, 0], [-base.halfWidth - 2, 0], [0, base.halfLength + 2], [0, -base.halfLength - 2]] as const) {
      const p = at(u, v);
      expect(onRunway(p.x, p.z)).toBe(false);
    }
    const stand = at(base.ramp.u, base.ramp.v);
    expect(apronAt(stand.x, stand.z)).toBe(base);
    expect(paved(stand.x, stand.z)).toBe(true);
    // The stand connects to the runway over pavement.
    const link = links(base)[0]!;
    for (let u = 0; u <= (base.taxiway || base.apron.u0); u += 3) expect(basePaved(base, u, link)).toBe(true);
    if (base.kind !== "lakebed") {
      const grass = at(-base.halfWidth - 60, 0);
      expect(paved(grass.x, grass.z)).toBe(false);
    }
  });

  it.each(AIRBASES)("$name holds a jet still on its runway", base => {
    const state = createFreeFlight("f16c", [], undefined, "runway", base.id);
    const jet = state.aircraft[0]!;
    const start = jet.position.clone();
    for (let i = 0; i < 4 * SORTIE_HZ; i++) stepSortie(state, idle, {gear:false, brake:true});
    expect(state.finished).toBe(false);
    expect(state.sortie.weightOnWheels).toBe(true);
    expect(jet.position.distanceTo(start)).toBeLessThan(.5);
    expect(runwayAt(jet.position.x, jet.position.z)).toBe(base);
    expect(jet.position.y).toBeCloseTo(base.height + GEAR_LAYOUT.f16c.height, 0);
  });

  it.each(AIRBASES)("$name puts a jet on final lined up with the runway", base => {
    const state = createFreeFlight("f16c", [], undefined, "final", base.id);
    const jet = state.aircraft[0]!;
    const local = toLocal(base, jet.position.x, jet.position.z);
    expect(local.u).toBeCloseTo(0, 6);
    expect(local.v).toBeCloseTo(touchdownDistance(base) - base.halfLength - FINAL_DISTANCE, 6);
    expect(jet.position.y).toBeCloseTo(base.height + FINAL_DISTANCE * FINAL_SLOPE, 6);
    const along = jet.velocity.x * base.sin + jet.velocity.z * base.cos;
    const across = jet.velocity.x * base.cos - jet.velocity.z * base.sin;
    expect(along).toBeGreaterThan(50);
    expect(Math.abs(across)).toBeLessThan(1e-6);
    // The glide path clears the ground all the way in.
    for (let d = 300; d <= FINAL_DISTANCE; d += 50) for (const u of [-150, 0, 150]) {
      const p = toWorld(base, u, touchdownDistance(base) - base.halfLength - d);
      expect(base.height + d * FINAL_SLOPE - groundAt(p.x, p.z), base.id + " at " + d).toBeGreaterThan(10);
    }
    for (let i = 0; i < 5 * SORTIE_HZ; i++) stepSortie(state, {...idle, throttle:jet.controls.throttle}, {gear:false, brake:false});
    expect(state.finished).toBe(false);
    expect(Math.abs(toLocal(base, jet.position.x, jet.position.z).u)).toBeLessThan(25);
  });

  it("samples the solo elevation quickly", () => {
    let sum = 0;
    const start = performance.now();
    for (let i = 0; i < 200_000; i++) {
      const x = ((i * 7919) % 80_000) - 40_000, z = ((i * 104_729) % 80_000) - 40_000;
      sum += fieldElevation(x, z);
    }
    expect(Number.isFinite(sum)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it("stands the dam on one column of mesh vertices", () => {
    const column = (DAM.x + 40_000) / TERRAIN_GRID_STEP_M;
    expect(Math.abs(column - Math.round(column))).toBeLessThan(1e-9);
    let lake = Infinity, river = Infinity;
    for (let z = DAM.z0; z <= DAM.z1 + 1; z += TERRAIN_GRID_STEP_M) {
      expect(fieldElevation(DAM.x, z)).toBe(DAM.crest);
      lake = Math.min(lake, fieldElevation(DAM.x + TERRAIN_GRID_STEP_M, z));
      river = Math.min(river, fieldElevation(DAM.x - TERRAIN_GRID_STEP_M, z));
    }
    expect(lake).toBeLessThan(DAM.level - 20);
    expect(river).toBeLessThan(0);
    for (const z of [DAM.z0 - TERRAIN_GRID_STEP_M, DAM.z1 + TERRAIN_GRID_STEP_M]) {
      expect(fieldElevation(DAM.x, z)).toBeGreaterThan(DAM.crest);
    }
  });
});

describe("landing away from home", () => {
  function shortFinal(base: Airbase) {
    const state = createSortie("f16c", undefined, "runway", AIRBASES[0]!.id);
    const jet = state.aircraft[0]!;
    const frame = airframe("f16c");
    const config = {gearFraction:1, flapCommand:1, heightAboveGroundM:4};
    state.sortie.flapCommand = undefined;
    const speed = approachSpeed(base.height + 4, jet.massKg, frame, frame.approachAlphaRad!, config);
    const trim = trimFlight(base.height + 4, speed, jet.massKg, frame, config);
    jet.flcs = trim.surfaces;
    const p = toWorld(base, 0, -base.halfLength + 150);
    jet.position.set(p.x, base.height + 4, p.z);
    jet.velocity.set(Math.sin(base.yaw) * speed, -2, Math.cos(base.yaw) * speed);
    jet.orientation.setFromEuler(new Euler(Math.atan2(2, speed) - trim.alphaRad, base.yaw, 0, "YXZ"));
    Object.assign(state.sortie, {phase:"flight", focus:-1, weightOnWheels:false});
    state.sortie.log.airborne = true;
    for (const v of state.sortie.vehicles) v.cleared = 0;
    return state;
  }

  it.each(AIRBASES.filter(b => b.halfLength >= 1000))("logs a recovery at $name", base => {
    const state = shortFinal(base);
    const jet = state.aircraft[0]!;
    let contact = 0;
    for (let tick = 0; tick < 60 * SORTIE_HZ && !state.finished; tick++) {
      stepSortie(state, idle, {gear:false, brake:contact > 0 && state.time - contact > .6});
      if (!contact && state.sortie.weightOnWheels) contact = state.time;
    }
    expect(state.winnerId).toBe(jet.id);
    expect(state.finishReason).toBe("Road cleared. Landed at " + base.name + ".");
    expect(state.sortie.log.last).toMatchObject({base:base.id, runway:designators(base)[0]});
    expect(state.sortie.log.recovered).toBe(base.id);
  });
});

describe("apron service", () => {
  it.each(AIRBASES)("refuels and rearms on the apron at $name", base => {
    const state = createFreeFlight("f16c", [], undefined, "ramp", base.id);
    const jet = state.aircraft[0]!;
    const s = state.sortie;
    expect(apronAt(jet.position.x, jet.position.z)).toBe(base);
    const fuel = jet.engine.fuelKg;
    const stores = structuredClone(s.stores.inventory);
    jet.ammo = 0;
    const { flares, chaff } = jet.stores;
    jet.stores.flares = 0;
    jet.stores.chaff = 0;
    jet.engine.fuelKg = fuel / 4;
    for (const entry of s.stores.inventory) entry.count = 0;
    for (let i = 0; i < (SERVICE_SECONDS - 1) * SORTIE_HZ; i++) stepSortie(state, idle, {gear:false, brake:true});
    expect(jet.ammo).toBe(0);
    expect(s.service).toBeUndefined();
    for (let i = 0; i < 2 * SORTIE_HZ; i++) stepSortie(state, idle, {gear:false, brake:true});
    expect(s.service).toMatchObject({base:base.id});
    expect(jet.ammo).toBe(airframe("f16c").gun.ammunition);
    expect([jet.stores.flares, jet.stores.chaff]).toEqual([flares, chaff]);
    expect(flares * chaff).toBeGreaterThan(0);
    expect(jet.engine.fuelKg).toBeGreaterThan(fuel * .99);
    expect(s.stores.inventory.map(e => e.count)).toEqual(stores.map(e => e.count));
    const time = s.service!.time;
    for (let i = 0; i < 10 * SORTIE_HZ; i++) stepSortie(state, idle, {gear:false, brake:true});
    expect(s.service!.time).toBe(time);
  });

  it("rearms the stores the missiles are fired from, and keeps a safe trigger safe", () => {
    const state = createFreeFlight("f16c", [], undefined, "ramp", MAIN_BASE.id);
    const jet = state.aircraft[0]!;
    const s = state.sortie;
    for (const entry of s.stores.inventory) entry.remaining = 0;
    selectStore(s.stores, "safe");
    for (let i = 0; i < (SERVICE_SECONDS + 1) * SORTIE_HZ; i++) stepSortie(state, idle, {gear:false, brake:true});
    expect(s.service).toBeDefined();
    expect(jet.stores.inventory).toBe(s.stores.inventory);
    expect(jet.stores.missiles).toBeGreaterThan(0);
    expect(s.stores.safe).toBe(true);
  });
});

describe("landmarks", () => {
  it("float on open water or stand on dry land", () => {
    for (const mark of LANDMARKS) {
      const ground = fieldElevation(mark.x, mark.z);
      if (mark.kind === "ship" || mark.kind === "platform") expect(ground, mark.kind).toBeLessThan(-15);
      else if (mark.kind === "lighthouse" || mark.kind === "mast" || mark.kind === "town") expect(ground, mark.kind).toBeGreaterThan(3);
    }
  });

  it("bridges clear the ground below the deck", () => {
    for (const mark of LANDMARKS.filter(m => m.kind === "bridge")) {
      expect(fieldElevation(mark.x, mark.z)).toBeLessThan(mark.deck! - 30);
    }
  });
});
