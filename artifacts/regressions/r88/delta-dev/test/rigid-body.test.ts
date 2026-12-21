import { strict as assert } from "node:assert";
import { Euler, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { stretchInertia } from "../src/sim/mass-properties";
import { Random } from "../src/sim/random";
import {
  advanceBody, angularAcceleration, body, bodyAxes, inertia, inverseInertia,
  type InertiaTensor, type RigidBody,
} from "../src/sim/rigid-body";

it("recovers the TP-1538 tensor at its published loading", () => {
  const mass = airframe("f16c").mass;
  const fuel = 91_188 / GRAVITY_MPS2 - mass.emptyKg;
  assert(fuel >= 0 && fuel <= mass.internalFuelKg);
  const t = inertia(fuel, mass);
  expect(t.ixx).toBeCloseTo(12_875, 8);
  expect(t.iyy).toBeCloseTo(75_674, 8);
  expect(t.izz).toBeCloseTo(85_552, 8);
  expect(t.ixz).toBeCloseTo(1_331, 8);
});

it("anchors F-15 inertia at half fuel and changes each axis at the tank breakpoints", () => {
  const mass = airframe("f15c").mass;
  const at = (fill: number) => inertia(mass.internalFuelKg * fill, mass);
  const scale = 1.355818 * (mass.emptyKg + .5*mass.internalFuelKg) / (37_000 * .45359237);
  expect(at(.5).ixx).toBeCloseTo(25_480*scale, 7);
  expect(at(.5).iyy).toBeCloseTo(166_620*scale, 7);
  expect(at(.5).izz).toBeCloseTo(186_930*scale, 7);
  expect(at(.5).ixz).toBeCloseTo(-1_000*scale, 7);
  const fuel = .1*mass.internalFuelKg;
  expect((at(.1).ixx-at(0).ixx)/fuel).toBeCloseTo(.06, 2);
  expect((at(1).ixx-at(.9).ixx)/fuel).toBeCloseTo(4.42, 2);
  expect((at(1).iyy-at(.9).iyy)/fuel).toBeCloseTo(3.23, 2);
  expect(at(-.1)).toEqual(at(0));
  expect(at(1.1)).toEqual(at(1));
});

it("uses the unmodified Hornet at 60% fuel with its signed roll-yaw coupling", () => {
  const mass = airframe("fa18c").mass;
  const fuel = .6*mass.internalFuelKg;
  const t = inertia(fuel,mass);
  const k = 1.355818 * (mass.emptyKg + fuel) / (31_980 * .45359237);
  expect(t.ixx).toBeCloseTo(22_040*k,7);
  expect(t.iyy).toBeCloseTo(124_554*k,7);
  expect(t.izz).toBeCloseTo(139_382*k,7);
  expect(t.ixz).toBeCloseTo(-2_039*k,7);
  expect(inverseInertia(t,new Vector3(1,0,0)).z).toBeLessThan(0);
});

it("stretching the inertia tensor agrees with moving each point mass", () => {
  // Opposite pairs about the CG and their mirror images across the xz plane.
  const points = [[2, 1, -3], [4, 3, 1], [0, 5, 2]] as const;
  function placed(length: number, span: number, depth: number) {
    const t = { massKg: 4 * points.length, ixx: 0, iyy: 0, izz: 0, ixz: 0 };
    for (const [a,b,c] of points) {
      const x = length*a, y = span*b, z = depth*c;
      t.ixx += 4*(y*y + z*z);
      t.iyy += 4*(x*x + z*z);
      t.izz += 4*(x*x + y*y);
      t.ixz += 4*x*z;
    }
    return t;
  }
  expect(stretchInertia(placed(1,1,1), 1.5, .5, 2)).toEqual(placed(1.5,.5,2));
});

function freeBody(): RigidBody {
  return {
    position:new Vector3(), velocity:new Vector3(), acceleration:new Vector3(),
    orientation:new Quaternion(), angularVelocity:new Vector3(),
  };
}

function multiply(t: InertiaTensor, v: Vector3) {
  return new Vector3(t.ixx*v.x - t.ixz*v.z, t.iyy*v.y, t.izz*v.z - t.ixz*v.x);
}

const diagonal = { ixx:1, iyy:2, izz:3, ixz:0 };
const zero = new Vector3();

it.each(AIRFRAME_IDS)("%s satisfies Euler's equations including gyroscopic power and product of inertia", id => {
  const rng = new Random(371);
  const vector = () => new Vector3(rng.normal(),rng.normal(),rng.normal());
  const mass = airframe(id).mass;
  for (let i = 0; i < 512; i++) {
    const t = inertia(mass.internalFuelKg * i / 511,mass);
    assert(t.ixx > 0 && t.iyy > 0 && t.ixx*t.izz > t.ixz*t.ixz);
    const rates = vector();
    const moment = vector().multiplyScalar(1e5);
    const change = angularAcceleration(rates,t,moment);
    const dh = multiply(t,change);
    const h = multiply(t,rates);
    const gyro = rates.clone().cross(h);
    assert(inverseInertia(t,h).distanceTo(rates) < 1e-12);
    assert(dh.clone().add(gyro).distanceTo(moment) < 1e-8);
    assert(Math.abs(dh.dot(rates) - moment.dot(rates)) < 1e-8);
    const coast = angularAcceleration(rates,t,zero);
    assert(Math.abs(coast.dot(h)) < 1e-8);
  }
});

it("keeps body axes right handed and orthonormal through arbitrary orientations", () => {
  const rng = new Random(89);
  for (let i = 0; i < 512; i++) {
    const axes = bodyAxes(new Quaternion().setFromEuler(new Euler(rng.normal(),rng.normal(),rng.normal())));
    const {nose,right,down,up} = axes;
    assert(nose.clone().cross(right).distanceTo(down) < 2e-14);
    assert(up.clone().add(down).length() < 1e-14);
    const local = body(nose.clone().addScaledVector(right,2).addScaledVector(down,3), axes);
    assert(local.distanceTo(new Vector3(1,2,3)) < 2e-14);
  }
});

it("matches the ballistic trajectory under constant gravity at all tested step sizes", () => {
  for (const hz of [30,60,120,240,480]) {
    const craft = freeBody();
    craft.velocity.set(73,25,-7);
    craft.acceleration.y = -GRAVITY_MPS2;
    const seconds = 4;
    for (let i = 0; i < seconds*hz; i++) advanceBody(craft,diagonal,zero,1/hz);
    const altitude = 25*seconds - .5*GRAVITY_MPS2*seconds**2;
    expect(craft.position.x).toBeCloseTo(73*seconds,8);
    expect(craft.position.z).toBeCloseTo(-7*seconds,8);
    expect(craft.velocity.y).toBeCloseTo(25-GRAVITY_MPS2*seconds,9);
    expect(craft.position.y).toBeCloseTo(altitude,9);
  }
});

it("applies a contact impulse exactly once after free acceleration and before pose integration", () => {
  const craft = freeBody();
  craft.acceleration.y = -10;
  const dt = .25;
  let calls = 0;
  advanceBody(craft,diagonal,new Vector3(0,8,0),dt,(duration,tensor) => {
    calls++;
    expect(duration).toBe(dt);
    expect(tensor).toBe(diagonal);
    expect(craft.velocity.y).toBe(-2.5);
    expect(craft.angularVelocity.y).toBe(1);
    craft.velocity.y += 4;
    craft.angularVelocity.y += 1;
  });
  expect(calls).toBe(1);
  expect(craft.position.y).toBe(1.5*dt);
  expect(bodyAxes(craft.orientation).nose.y).toBeCloseTo(Math.sin(2*dt),12);
});

it("preserves a principal-axis rotation for ten complete turns without clipping bank", () => {
  const craft = freeBody();
  craft.angularVelocity.x = Math.PI;
  for (let i = 1; i <= 2400; i++) {
    advanceBody(craft,diagonal,zero,1/120);
    const { up } = bodyAxes(craft.orientation);
    assert(Math.abs(up.y-Math.cos(Math.PI*i/120)) < 1e-12);
    assert(Math.abs(up.x+Math.sin(Math.PI*i/120)) < 1e-12);
    assert(Math.abs(1-craft.orientation.length()) < 1e-14);
  }
});

it("conserves kinetic energy and world angular momentum in a ten-second free tumble", () => {
  for (const id of AIRFRAME_IDS) {
    const mass = airframe(id).mass;
    const t = inertia(.6*mass.internalFuelKg,mass);
    const craft = freeBody();
    const rates = craft.angularVelocity.set(3,-.5,1.2);
    const momentum = () => {
      const {nose,right,down} = bodyAxes(craft.orientation);
      const h = multiply(t,rates);
      return nose.multiplyScalar(h.x).addScaledVector(right,h.y).addScaledVector(down,h.z);
    };
    const energy = () => .5 * rates.dot(multiply(t,rates));
    const original = momentum(), initial = energy();
    for (let i=0; i<1200; i++) {
      advanceBody(craft,t,zero,1/120);
      assert(Math.abs(energy()/initial-1) < 1e-9,id);
      assert(momentum().distanceTo(original) < original.length()*1e-9,id);
    }
  }
});

it("converges at second order to the precession of a symmetric top", () => {
  // For Ixx=Iyy the transverse rate rotates at (Izz/Ixx-1)*r.
  const t = {ixx:2,iyy:2,izz:3,ixz:0};
  const exact = new Vector3(Math.cos(1),Math.sin(1),2);
  let previous = Infinity;
  for (const hz of [60,120,240,480]) {
    const craft = freeBody();
    craft.angularVelocity.set(1,0,2);
    for (let i=0; i<hz; i++) advanceBody(craft,t,zero,1/hz);
    const error = craft.angularVelocity.distanceTo(exact);
    assert(error < .26*previous && error < .0001);
    previous = error;
  }
});
