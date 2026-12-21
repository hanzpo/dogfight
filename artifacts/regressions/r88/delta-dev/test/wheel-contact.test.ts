import { strict as assert } from "node:assert";
import { Euler, Group, Vector3 } from "three";
import { BASE } from "../src/sim/airfield";
import { expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { bodyAxes, inertia } from "../src/sim/flight-model";
import { GEAR_LAYOUT, STATIC_SAG, STRUT_TRAVEL, wheelCentre, wheelStations } from "../src/sim/gear-geometry";
import { groundEnvironment, strutForce } from "../src/sim/landing-gear";
import { Random } from "../src/sim/random";
import { GEAR_TICKS, SORTIE_HZ } from "../src/sim/runway";
import { createSortie } from "../src/sim/sortie";
import { sampledElevation, TERRAIN_GRID_STEP_M } from "../src/sim/terrain";
import { inverseInertia } from "../src/sim/rigid-body";
import { projectImpulse, solveTyres } from "../src/sim/wheel-contact";
import { LandingGear } from "../src/viewer/airfield";

const dt = 1 / SORTIE_HZ;

it("keeps scalar friction feasible and dissipative on coincident and active bounds", () => {
  for (const lo of [-500,-.0001,0]) for (const hi of [0,.01,200]) {
    for (const value of [lo,0,hi,(lo+hi)/2]) for (const inverse of [.00001,.02,2,100]) {
      for (const v of [-300,-1,-1e-9,0,1e-9,1,300]) {
        const delta = projectImpulse(value, v, inverse, lo, hi);
        assert(lo-1e-12 <= value+delta && value+delta <= hi+1e-12);
        assert(delta * (v + inverse * delta / 2) <= 1e-12);
      }
    }
  }
});

it("the damper dissipates power even when a spring would need to pull", () => {
  for (const mass of [200,1_500,12_000]) for (const x of [0,.01,STATIC_SAG,STRUT_TRAVEL]) {
    for (const rate of [-15,-.1,0,.1,15]) {
      const load = strutForce(x, rate, mass);
      const spring = strutForce(x, 0, mass);
      assert(load >= 0);
      assert((load - spring) * rate <= 0);
    }
  }
});

it("uses the gradient of each actual terrain triangle", () => {
  const field = (x: number, z: number) => .002*x*z - .1*x + .17*z;
  const h = TERRAIN_GRID_STEP_M;
  for (const fraction of [.25,.75]) {
    const x = fraction*h, z = fraction*h;
    const slope = { dx: 0, dz: 0 };
    const y = sampledElevation(x, z, field, slope);
    expect(sampledElevation(x + 1,z,field) - y).toBeCloseTo(slope.dx, 10);
    expect(sampledElevation(x,z + 1,field) - y).toBeCloseTo(slope.dz, 10);
    expect(slope.dx).toBeCloseTo(-.1 + (fraction > .5 ? .002*h : 0), 10);
  }
});

it.each(AIRFRAME_IDS)("%s balances static weight and all moments at rest", id => {
  const state = createSortie(id);
  const jet = state.aircraft[0]!;
  const env = groundEnvironment(jet, state.sortie, false);
  expect(env.weightOnWheels).toBe(true);
  const t = inertia(jet.engine.fuelKg, airframe(id).mass);
  env.contact!(dt, t);
  expect(jet.angularVelocity.length()).toBeLessThan(1e-12);
  expect(jet.velocity.distanceTo(new Vector3(0, GRAVITY_MPS2*dt, 0))).toBeLessThan(1e-12);
});

it.each(AIRFRAME_IDS)("%s wheel, strut and contact locations agree through every gear tick", id => {
  const gear = createSortie(id).sortie;
  const mesh = new LandingGear(id);
  const down = new Vector3(0,-1,0);
  for (let tick=0; tick<=GEAR_TICKS; tick++) {
    gear.gearTicks = tick;
    gear.compression.fill(tick === GEAR_TICKS ? STATIC_SAG : 0);
    mesh.update(gear);
    assert.equal(mesh.visible, tick > 0);
    if (!tick) continue;
    for (const [i, station] of wheelStations(id).entries()) {
      const leg = mesh.children[2*i]!, wheel = mesh.children[2*i+1]!;
      const end = down.clone().applyQuaternion(leg.quaternion).multiplyScalar(leg.scale.y).add(leg.position);
      const axle = wheelCentre(station, tick / GEAR_TICKS, gear.compression[i]!);
      assert(end.distanceTo(wheel.position) < 1e-10);
      assert(end.distanceTo(new Vector3(-axle.right, -axle.down, axle.forward)) < 1e-10);
      if (tick === GEAR_TICKS) assert(Math.abs(end.y-station.radius+GEAR_LAYOUT[id].height) < 1e-10);
    }
  }
});

it.each(AIRFRAME_IDS)("%s folds downed gear at contact and restores it on restart", id => {
  const gear = createSortie(id).sortie;
  const initial = structuredClone(gear);
  const jet = new Group();
  const model = new LandingGear(id);
  jet.add(model);
  jet.position.set(BASE.x,BASE.height + GEAR_LAYOUT[id].height - .7,BASE.z);
  model.update(gear);
  const intact = model.children.map(c => c.position.clone());
  const lengths = model.children.map(c => c.scale.y);
  model.update(gear,jet);
  for (const [i, station] of wheelStations(id).entries()) {
    const leg = model.children[2*i]!, wheel = model.children[2*i+1]!;
    expect(leg.scale.y).toBeCloseTo(lengths[i*2]!,10);
    const end = new Vector3(0,-leg.scale.y,0).applyQuaternion(leg.quaternion).add(leg.position);
    expect(end.distanceTo(wheel.position)).toBeLessThan(1e-10);
    expect(wheel.position.y + jet.position.y - BASE.height).toBeCloseTo(station.radius,10);
    if (station.steerable) expect(wheel.position.z).toBeLessThan(station.forward);
    else expect(Math.abs(wheel.position.x)).toBeGreaterThan(Math.abs(station.right));
  }
  const bent = model.children.map(c => c.position.clone());
  jet.position.y += 1;
  model.update(gear,jet);
  model.children.forEach((c,i) => assert(c.position.distanceTo(bent[i]!) < 1e-10));
  model.update(gear,jet,true);
  model.children.forEach((c,i) => expect(c.visible).toBe(!wheelStations(id)[Math.floor(i/2)]!.steerable));
  model.update(gear);
  model.children.forEach((c,i) => assert(c.visible && c.position.equals(intact[i]!)));
  expect(gear).toEqual(initial);
});

// Exercise the actual floating-point implementation, including simultaneous
// slip, steering, asymmetric loading, wheel spin, braking and nonzero Ixz.
it.each(AIRFRAME_IDS)("%s dissipates total kinetic energy across 512 tyre solves", id => {
  const rng = new Random(0x372413);
  const jet = createSortie(id).aircraft[0]!;
  const {mass} = airframe(id);
  for (let trial = 0; trial < 512; trial++) {
    const fuel = rng.next()*mass.internalFuelKg;
    jet.massKg = mass.emptyKg + fuel;
    const t = inertia(fuel,mass);
    jet.orientation.setFromEuler(new Euler(rng.normal()*.1,rng.normal()*2,rng.normal()*.1));
    jet.angularVelocity.set(rng.normal(),rng.normal(),rng.normal());
    jet.velocity.set(20*rng.normal(),2*rng.normal(),90*rng.normal());
    const rim = [rng.normal()*80, rng.normal()*80, rng.normal()*80];
    const axes = bodyAxes(jet.orientation);
    const contacts = wheelStations(id).map((wheel, index) => ({
      ...wheel, index, paved: rng.next() > .5,
      normal: new Vector3(rng.normal()*.1,1,rng.normal()*.1).normalize(),
      load: jet.massKg * GRAVITY_MPS2 * 2 * rng.next(),
      arm: new Vector3(wheel.forward, wheel.right, wheel.drop + wheel.radius - rng.next()*STRUT_TRAVEL),
    }));
    const momentum = () => {
      const {x:p, y:q, z:r} = jet.angularVelocity;
      return new Vector3(t.ixx*p-t.ixz*r, t.iyy*q, t.izz*r-t.ixz*p);
    };
    assert(inverseInertia(t,momentum()).distanceTo(jet.angularVelocity) < 1e-11);
    const twiceEnergy = () => jet.massKg*jet.velocity.lengthSq() + jet.angularVelocity.dot(momentum())
      + contacts.reduce((sum,wheel) => sum + wheel.rimMass*rim[wheel.index]!**2,0);
    const before = twiceEnergy();
    solveTyres(jet, axes, t, contacts, rim, .41*(rng.next()*2-1), trial%2 === 1, dt);
    assert(twiceEnergy() <= before * (1 + 1e-12), id + " case " + trial);
  }
});
