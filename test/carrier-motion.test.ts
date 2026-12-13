import { strict as assert } from "node:assert";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fieldElevation } from "../src/sim/airfield";
import { CarrierDeck, CIRCUIT_SECONDS, onDeck, SHIP_SPEED, shipTrack } from "../src/sim/carrier-motion";
import { DECK_BOUNDS, DECK_OUTLINE, LAUNCH_TRACKS, SHUTTLE_END, SHUTTLE_START, WIRE_Z, wireEnds } from "../src/sim/carrier-layout";
import { TERRAIN_GRID_STEP_M } from "../src/sim/terrain";
import { LANDMARKS, WORLD } from "../src/sim/world";
import { bodyAxes, stepAircraft } from "../src/sim/flight-model";
import { GEAR_LAYOUT, wheelStations } from "../src/sim/gear-geometry";
import { groundEnvironment } from "../src/sim/landing-gear";
import { createFreeFlight, createSortie } from "../src/sim/sortie";
import { inertia } from "../src/sim/rigid-body";
import { airframe } from "../src/sim/airframes";
import { FLIGHT_DT } from "../src/sim/config";

describe("moving deck", () => {
  it("keeps the entire ship at sea and clear of other scenery on every leg", () => {
    // Bound every point over a whole interval: even at full speed the
    // centre travels at most speed * dt. Include every vertex of every
    // terrain triangle the hull could then cross, including the diagonal.
    const dt = 20;
    const radius = Math.max(...DECK_OUTLINE.map(([x,z]) => Math.hypot(x,z))) + 1;
    const reach = radius + SHIP_SPEED*dt;
    const cell = TERRAIN_GRID_STEP_M;
    const visited = new Set<string>();
    for (let t=0; t<CIRCUIT_SECONDS; t+=dt) {
      const { x,z } = shipTrack(t);
      assert(Math.hypot(x,z) < WORLD.radius - reach);
      for (const item of LANDMARKS) assert(Math.hypot(item.x-x,item.z-z) > reach + 300);
      for (let i=Math.floor((x-reach)/cell); i<=Math.ceil((x+reach)/cell); ++i) {
        for (let j=Math.floor((z-reach)/cell); j<=Math.ceil((z+reach)/cell); ++j) {
          const key = i + "," + j;
          if (visited.has(key)) continue;
          visited.add(key);
          assert(fieldElevation(i*cell,j*cell) < 0,key);
        }
      }
    }
  });

  it("agrees with the derivative of the world position at the bow and both deck edges", () => {
    const dt = .001;
    for (let i=0; i<300; ++i) {
      const t = i*CIRCUIT_SECONDS/300;
      const deck = new CarrierDeck(t), prev = new CarrierDeck(t-dt), next = new CarrierDeck(t+dt);
      for (const [x,z] of [[0,162],[-24,-125],[30,27]] as const) {
        const point = deck.world(x,0,z);
        const velocity = next.world(x,0,z).sub(prev.world(x,0,z)).divideScalar(2*dt);
        assert(deck.velocityAt(point).distanceTo(velocity) < 1e-6);
        assert(Math.abs(deck.heightAt(point.x,point.z)! - point.y) < 1e-8);
        assert(deck.local(point).distanceTo(new Vector3(x,0,z)) < 1e-8);
      }
    }
  });

  it("supports both tracks and every end of every cable, with no invisible rectangular corners", () => {
    for (const x of LAUNCH_TRACKS) for (const z of [SHUTTLE_START, SHUTTLE_END]) expect(onDeck(x,z)).toBe(true);
    for (const z of WIRE_Z) for (const p of wireEnds(z)) expect(onDeck(p.x,p.z)).toBe(true);
    for (const [x,z] of [[22,92],[-32,-113],[39,20],[0,165],[12,-162]] as const) expect(onDeck(x,z)).toBe(false);
  });

  it("integrates the area and centre of the wing above a turning deck edge", () => {
    const geometry = airframe("fa18c").geometry;
    const {wingSpanM:span,wingAreaM2:area} = geometry;
    const chord = area/span;
    for (const t of [0,834,1728]) {
      const deck = new CarrierDeck(t), axes = bodyAxes(deck.orientation);
      const overlap = (x:number,z:number) => deck.wingOverlap(deck.world(x,4,z),axes,geometry);
      expect(overlap(0,100)).toBeUndefined();
      expect(overlap(0,DECK_BOUNDS.bow+chord)).toBeUndefined();
      for (const f of [.1,.5,.9]) {
        const end = overlap(0,DECK_BOUNDS.bow + chord*(.5-f))!;
        expect(end.fraction).toBeCloseTo(f,9);
        expect(end.centroid.x).toBeCloseTo(-chord*(1-f)/2,9);
        expect(end.centroid.y).toBeCloseTo(0,9);
        const side = overlap(40 + span*(.5-f),-20)!;
        expect(side.fraction).toBeCloseTo(f,9);
        expect(side.centroid.y).toBeCloseTo(span*(1-f)/2,9);
        expect(side.centroid.x).toBeCloseTo(0,9);
      }
    }
  });

  it("keeps lift continuous over the stern and rolls away from the supported wing", () => {
    const deck = new CarrierDeck(0);
    const fly = (x:number,z:number) => {
      const state = createFreeFlight("fa18c",[],{preset:"clean",fuel:55},"final","kestrel");
      const jet = state.aircraft[0]!;
      jet.position.copy(deck.world(x,4,z));
      const env = groundEnvironment(jet,state.sortie,false,deck);
      expect(env.weightOnWheels).toBe(false);
      stepAircraft(jet,FLIGHT_DT,env);
      return jet;
    };
    const a = fly(0,DECK_BOUNDS.stern-.001), b = fly(0,DECK_BOUNDS.stern+.001);
    expect(a.heightAboveGroundM-b.heightAboveGroundM).toBeGreaterThan(15);
    expect(a.acceleration.distanceTo(b.acceleration)).toBeLessThan(.001);
    const port = fly(40,-20), starboard = fly(-34,-20);
    expect(port.angularVelocity.x).toBeLessThan(-1e-4);
    expect(starboard.angularVelocity.x).toBeCloseTo(-port.angularVelocity.x,8);
  });

  it("computes suspension and tyre impulses in the moving surface frame", () => {
    const state = createSortie("fa18c");
    const jet = state.aircraft[0]!, s = state.sortie;
    const deck = new CarrierDeck(0);
    jet.position.copy(deck.world(-9,GEAR_LAYOUT.fa18c.height,-30));
    jet.orientation.copy(deck.orientation);
    jet.velocity.copy(deck.velocityAt(jet.position));
    const spin = deck.omega.clone().applyQuaternion(deck.inverse);
    jet.angularVelocity.set(spin.z,-spin.x,-spin.y);
    // The solver stores absolute wheel spin. A locked wheel turns with
    // the deck about the lateral axis and has no motion in its bearing.
    const rim = wheelStations(jet.airframe).map(w => -jet.angularVelocity.y*w.radius);
    s.rimSpeed = rim.slice();
    const v = jet.velocity.clone(), rates = jet.angularVelocity.clone();
    const env = groundEnvironment(jet,s,true,deck);
    expect(s.weightOnWheels).toBe(true);
    expect(env.groundSinkMps).toBeCloseTo(0,10);
    const mass = airframe(jet.airframe).mass;
    env.contact!(FLIGHT_DT,inertia(jet.engine.fuelKg,mass));
    expect(jet.velocity.x).toBeCloseTo(v.x,9);
    expect(jet.velocity.z).toBeCloseTo(v.z,9);
    expect(jet.angularVelocity.distanceTo(rates)).toBeLessThan(1e-9);
    s.rimSpeed.forEach((speed,i) => expect(speed).toBeCloseTo(rim[i]!,9));
    expect(bodyAxes(jet.orientation).up.dot(deck.normal)).toBeCloseTo(1,12);
  });
});
