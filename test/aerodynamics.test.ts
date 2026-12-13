import assert from "node:assert/strict";
import { Euler, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { aeroAtFlow, alphaForLiftCoefficient, coefficients, liftCoefficient, momentCoefficients } from "../src/sim/aero";
import { airData, incidenceHoldRate, incidenceRate, liftAxisLoad, relativeFlow, windForce } from "../src/sim/air-data";
import { aeroRatesToRotationVector, bodyAxes, inertia } from "../src/sim/rigid-body";
import { radians } from "../src/math";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { GRAVITY_MPS2 } from "../src/sim/atmosphere";
import { FLIGHT_DT } from "../src/sim/config";
import { stepAircraft } from "../src/sim/flight-model";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";

it("samples low-speed derivatives without changing the steady polar or other airframes", () => {
  for (const id of AIRFRAME_IDS) {
    const {aero} = airframe(id);
    const table = aero.rateTable;
    if (!table) {
      expect(aeroAtFlow(aero,.2,0,.3)).toBe(aero);
      continue;
    }
    expect(table.czAlphaDot ?? 0).toBeLessThanOrEqual(0);
    expect(table.fullThroughMach).toBeLessThan(aero.waveDragOnsetMach);
    let last = -180;
    for (const row of table.rows) {
      assert(row.every(Number.isFinite) && row[0] > last && row[0] < 180);
      last = row[0];
      const a = radians(last);
      const m = aeroAtFlow(aero,a,0,.3);
      const sample = [m.cxQ,m.cyP,m.cyR,m.czQ,m.clP,m.clR,m.cmQ,m.cnP,m.cnR];
      sample.forEach((value,i) => assert(Math.abs(value-row[i+1]!) < 1e-11));
      expect(coefficients(a,0,.3,100,m)).toEqual(coefficients(a,0,.3,100,aero));
    }
    expect(aeroAtFlow(aero,.2,0,aero.waveDragOnsetMach)).toBe(aero);
    for (const angle of [-Math.PI,Math.PI]) expect(aeroAtFlow(aero,angle,0,.3)).toBe(aero);
    expect(aeroAtFlow(aero,.2,Math.PI/2,.3).cmQ).toBe(aero.cmQ);
  }
  // Verify that each research curve is assigned to its own airframe.
  expect(aeroAtFlow(airframe("f15c").aero,radians(5),0,.3).cmQ).toBeCloseTo(-6.9,10);
  expect(aeroAtFlow(airframe("fa18c").aero,radians(8),0,.3).czQ).toBeCloseTo(-3.4,10);
  expect(aeroAtFlow(airframe("m2000c").aero,radians(12),0,.3).clP).toBeCloseTo(-.1961,10);
  expect(aeroAtFlow(airframe("jas39c").aero,radians(12),0,.3).cmQ).toBeCloseTo(-.8587,10);
  expect(aeroAtFlow(airframe("j10a").aero,radians(12),0,.3).cmQ).toBeCloseTo(-1.8369,10);
  // NASA TP-1538, Table III. Check the pitch moment between 10 and 15
  // degrees, including the sign and nondimensional rate convention.
  const a = radians(12.5);
  const local = aeroAtFlow(airframe("f16c").aero,a,0,.3);
  const pitch = (q:number) => momentCoefficients(a,0,0,q,0,0,0,0,local).pitch;
  expect(pitch(.02)-pitch(0)).toBeCloseTo(.02*(-6.02-6.70)/2,12);
});

it("converts F-16 roll damping to a dimensional torque with the TP-1538 reference span", () => {
  const jet = createNeutralMerge({...neutralMerge,airframes:{"blue-1":"f16c"}}).aircraft[0]!;
  const { aero, mass } = airframe("f16c");
  const span = 9.144, speed = 135, p = .65, dt = 1e-6;
  jet.orientation.identity();
  const { nose, right } = bodyAxes(jet.orientation);
  jet.velocity.copy(nose).multiplyScalar(speed);
  jet.angularVelocity.set(p,0,0);
  const force = airData(jet.position.y,speed).qbar * 27.87;
  const pHat = p * span / (2*speed);
  stepAircraft(jet,dt);
  // Reconstruct the instantaneous roll moment with negligible gyro
  // coupling over this short interval. Remove the control contribution.
  const t = inertia(jet.engine.fuelKg,mass);
  const dp = jet.angularVelocity.x - p;
  const torque = (t.ixx*dp - t.ixz*jet.angularVelocity.z) / dt;
  const control = aero.clRollCommand*jet.flcs.roll + aero.clYawCommand*jet.flcs.yaw;
  expect(torque/(force*span) - control).toBeCloseTo(-.345*pHat,8);
  expect(jet.acceleration.dot(right)*jet.massKg/force).toBeCloseTo(.0055*pHat,10);
});

it.each([
  {id:"m2000c", potential:2.45, vortex:3.24},
  {id:"jas39c", potential:3, vortex:3.32},
  {id:"j10a", potential:3.25, vortex:3.33},
] as const)("$id tracks delta lift and preserves both tangents at the 15° join", ({id,potential,vortex}) => {
  const {aero} = airframe(id);
  const lift = (a:number) => liftCoefficient(a,aero);
  const end = radians(15);
  // NASA TN D-3767 eq. 15 up to 15°. The negative side mirrors the increment.
  for (let i=-256; i<=256; i++) {
    const a = end*i/256, s = Math.sin(a), c = Math.cos(a);
    const reference = aero.clZero + potential*s*c*c + vortex*c*s*Math.abs(s);
    assert(Math.abs(lift(a)-reference) < .0005);
  }
  for (const a of [-end,end]) {
    const h = 1e-7;
    const slope = (lift(a)-lift(a-h))/h;
    expect(slope).toBeGreaterThan(potential);
    expect((lift(a+h)-lift(a))/h).toBeCloseTo(slope,4);
  }
});

it.each(AIRFRAME_IDS)("%s has one lift intercept and a continuous, invertible attached curve", id => {
  const { aero } = airframe(id);
  const cl = (alpha: number) => liftCoefficient(alpha,aero);
  const peak = aero.clMaxAlphaRad;
  expect(cl(0)).toBe(aero.clZero);
  const h = 1e-7;
  for (const sign of [-1,1]) {
    expect((cl(sign*h) - cl(0))/(sign*h)).toBeCloseTo(aero.clAlpha,4);
    expect(cl(sign*peak)).toBeCloseTo(sign*aero.clMax,11);
    expect((cl(sign*peak+h)-cl(sign*peak))/h).toBeCloseTo(0,4);
    expect((cl(sign*peak)-cl(sign*peak-h))/h).toBeCloseTo(0,4);
    expect(alphaForLiftCoefficient(sign*(aero.clMax+1),aero)).toBe(sign*peak);
    expect(cl(sign*Math.PI/2)).toBeCloseTo(0,11);
  }
  let previous = -Infinity;
  for (let i=-1000; i<=1000; i++) {
    const alpha = peak*i/1000;
    const lift = cl(alpha);
    assert(lift > previous);
    assert(Math.abs(alphaForLiftCoefficient(lift,aero)-alpha) < 1e-8);
    previous = lift;
  }
});

it.each(AIRFRAME_IDS)("%s has continuous forces and moments through departure and flow reversal", id => {
  const { aero } = airframe(id);
  const sample = (a:number,b:number) => {
    const {cl,cd,cy} = coefficients(a,b,.72,500,aero);
    const {pitch,roll,yaw} = momentCoefficients(a,b,.1,-.2,.14,.7,-.3,.6,aero);
    return new Vector3(cl,cd,cy).toArray().concat(pitch,roll,yaw);
  };
  const h = 1e-9;
  const close = (left:number[],right:number[]) =>
    left.forEach((x,i) => assert(Math.abs(x-right[i]!) < 1e-6));
  for (const sign of [-1,1]) {
    for (const a of [0,aero.clMaxAlphaRad,aero.alphaDepartureRad,Math.PI/3,Math.PI/2]) {
      close(sample(a*sign-h,.1),sample(a*sign+h,.1));
      close(sample(a,sign*aero.betaDepartureRad-h),sample(a,sign*aero.betaDepartureRad+h));
    }
    close(sample(-Math.PI+h,.07),sample(Math.PI-h,.07));
    close(sample(-1.2,sign*Math.PI/2),sample(.3,sign*Math.PI/2));
  }
});

it.each(AIRFRAME_IDS)("%s responds to air velocity while integrating ground velocity", id => {
  const spawn = () => createNeutralMerge({...neutralMerge,airframes:{"blue-1":id}}).aircraft[0]!;
  const a = spawn(), b = spawn();
  const windMps = new Vector3(23,-7,-11);
  b.velocity.add(windMps);
  const env = { groundHeightM:0, weightOnWheels:false, dragAreaM2:.4 };
  const relative = a.velocity.clone();
  stepAircraft(a,FLIGHT_DT,env);
  stepAircraft(b,FLIGHT_DT,{ ...env,windMps });
  expect(a.acceleration.distanceTo(b.acceleration)).toBeLessThan(1e-10);
  expect(a.angularVelocity.distanceTo(b.angularVelocity)).toBeLessThan(1e-10);
  expect(b.position.sub(a.position).distanceTo(windMps.clone().multiplyScalar(FLIGHT_DT))).toBeLessThan(1e-10);
  const specificWork = relative.dot(a.acceleration)/GRAVITY_MPS2 + relative.y;
  expect(a.specificExcessPowerMps).toBeCloseTo(specificWork,10);
  expect(b.specificExcessPowerMps).toBeCloseTo(specificWork,10);
});

it("matches the incidence rate measured by rotating a slipping aircraft in steady wind", () => {
  const attitude = new Quaternion().setFromEuler(new Euler(.4,-.8,1.2));
  const axes = bodyAxes(attitude);
  const wind = new Vector3(-5,3,8);
  const velocity = new Vector3(28,-31,135).applyQuaternion(attitude).add(wind);
  const acceleration = new Vector3(12,18,-6);
  const rates = new Vector3(-.8,.27,.31);
  const omega = aeroRatesToRotationVector(rates.x,rates.y,rates.z);
  const axis = omega.clone().normalize();
  function angle(t:number) {
    const rotation = new Quaternion().setFromAxisAngle(axis,omega.length()*t);
    const frame = bodyAxes(attitude.clone().multiply(rotation));
    return relativeFlow(velocity.clone().addScaledVector(acceleration,t),frame,wind).alpha;
  }
  const h = 1e-5;
  const observed = (angle(h)-angle(-h))/(2*h);
  const flow = relativeFlow(velocity,axes,wind);
  expect(rates.y-incidenceHoldRate(flow,acceleration,axes,rates)).toBeCloseTo(observed,8);
});

it("projects thrust and lift into the command axis while rejecting drag, side force and gravity", () => {
  const axes = bodyAxes(new Quaternion().setFromEuler(new Euler(.3,-.8,1.9)));
  for (const alpha of [-.5,0,.3,1]) for (const beta of [-.4,0,.2]) {
    const acceleration = windForce(axes,alpha,beta,2.1,.4,-.28)
      .addScaledVector(axes.nose,.73).multiplyScalar(GRAVITY_MPS2);
    acceleration.y -= GRAVITY_MPS2;
    expect(liftAxisLoad(alpha,acceleration,axes)).toBeCloseTo(2.1+.73*Math.sin(alpha),12);
  }
});

it("separates steady pitching from changing incidence in the Su-27", () => {
  const { aero } = airframe("su27s");
  const a = radians(10);
  const local = aeroAtFlow(aero,a,0,.25);
  expect(local.cmAlpha).toBe(0);
  const pitch = (q: number, alphaDot: number) =>
    momentCoefficients(a,0,0,q,0,0,0,0,local,alphaDot).pitch - local.cmZero;
  expect(pitch(.02,0)).toBeCloseTo(-4.95*.02,12);
  expect(pitch(.02,.02)).toBeCloseTo(-7*.02,3);
  expect(pitch(0,.02)).toBeCloseTo(-2.046*.02,12);
  expect(aeroAtFlow(aero,a,0,.9).cmAlphaDot).toBe(0);
});

it("balances incidence rate against the simultaneous change in normal acceleration", () => {
  const axes = bodyAxes(new Quaternion());
  const rates = new Vector3(-.7,.2,.1);
  const initial = new Vector3(3,-4,2);
  for (const speed of [40,80,160]) {
    const velocity = axes.nose.clone().multiplyScalar(speed)
      .addScaledVector(axes.down,12).addScaledVector(axes.right,5);
    const flow = relativeFlow(velocity,axes);
    for (const gain of [0,-3,-30]) {
      const rate = incidenceRate(flow,initial,axes,rates,gain);
      const actual = initial.clone().addScaledVector(axes.down,gain*rate);
      expect(rate).toBeCloseTo(rates.y-incidenceHoldRate(flow,actual,axes,rates),12);
    }
  }
  const rest = relativeFlow(new Vector3(),axes);
  expect(incidenceRate(rest,initial,axes,rates,0)).toBe(0);
});

it("keeps the Su-27 in trim through the low-speed stability transition", () => {
  for (const speed of [95,160,245,320]) {
    const jet = createNeutralMerge({...neutralMerge,airframes:{"blue-1":"su27s"},
      startAltitudeM:1500,startSpeedMps:speed}).aircraft[0]!;
    const {y} = jet.position;
    const alpha = jet.aoaRad;
    for (let i = 0; i < 5/FLIGHT_DT; i++) {
      stepAircraft(jet,FLIGHT_DT);
      assert(Math.abs(jet.position.y-y) < .1);
      assert(Math.abs(jet.aoaRad-alpha) < radians(.025));
    }
  }
});

it("does not convert sub-millimetre motion at rest into a departure", () => {
  const jet = createNeutralMerge().aircraft[0]!;
  jet.velocity.set(5e-6,5e-6,-5e-6);
  stepAircraft(jet,FLIGHT_DT,{ groundHeightM:0,weightOnWheels:true,dragAreaM2:0 });
  expect(jet.flcs.departed).toBe(false);
  expect(Math.abs(jet.aoaRad)+Math.abs(jet.sideslipRad)).toBeLessThan(1e-9);
  expect(Math.abs(jet.flcs.roll)+Math.abs(jet.flcs.yaw)).toBeLessThan(1e-8);
});
