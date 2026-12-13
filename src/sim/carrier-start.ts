import type { Vector3 } from "three";
import { radians } from "../math";
import { airframe } from "./airframes";
import { carrierState } from "./carrier-gear";
import { BAR_REACH, CARRIER_ID, DECK_HEIGHT, HOOK, LANDING_ANGLE, LAUNCH_TRACKS, SHUTTLE_START, WIRE_Z, landingX } from "./carrier-layout";
import { CarrierDeck, SHIP_SPEED } from "./carrier-motion";
import type { StartPosition } from "./flight-start";
import { GEAR_LAYOUT, wheelStations } from "./gear-geometry";
import { approachSpeed, startInFlight } from "./trim";
import type { SortieState } from "./sortie";

export const FINAL_GLIDE = Math.tan(radians(3.5));
export const DECK_FINAL = 1_350;
export const AIM_Z = WIRE_Z[2];

/** Signed cross-track and glide errors in the current deck plane. */
export function deckApproach(local: Pick<Vector3,"x"|"y"|"z">) {
  const x = local.x - landingX(AIM_Z), z = local.z - AIM_Z;
  const sin = Math.sin(LANDING_ANGLE), cos = Math.cos(LANDING_ANGLE);
  const remaining = -x*sin - z*cos, right = z*sin - x*cos;
  const high = local.y - GEAR_LAYOUT.fa18c.height - remaining*FINAL_GLIDE;
  return {remaining, right, high};
}

/** Initial conditions in the moving frame. Once spawned, all starts use
 * the ordinary aircraft integrator, with the same pilot and gear inputs. */
export function startOnCarrier(state: SortieState, start: StartPosition) {
  const s = state.sortie, jet = state.aircraft[0]!;
  const ops = s.carrier ??= carrierState();
  s.homeBase = CARRIER_ID;
  const deck = new CarrierDeck(0);
  const gear = GEAR_LAYOUT[jet.airframe];
  if (start === "runway" || start === "ramp") {
    const ready = start === "runway";
    // A1-F18AC-NFM-000 fig. 8-1 and §8.2. Data for the simulated mass
    // range give a 10° reference. The same pilot-adjustable trim state
    // applies on a taxi start. The shuttle itself never commands pitch.
    jet.flcs.approachTrimRad = radians(10);
    const z = ready ? SHUTTLE_START - gear.nose - BAR_REACH : -30;
    const point = deck.world(LAUNCH_TRACKS[0],gear.height,z);
    jet.position.copy(point);
    jet.heightAboveGroundM = gear.height;
    jet.velocity.copy(deck.velocityAt(point));
    jet.orientation.copy(deck.orientation);
    const rate = deck.omega.clone().applyQuaternion(deck.inverse);
    jet.angularVelocity.set(rate.z,-rate.x,-rate.y);
    s.rimSpeed = wheelStations(jet.airframe).map(w => -jet.angularVelocity.y * w.radius);
    ops.onDeck = true;
    if (ready) {
      ops.shuttle = {track:0,travel:0};
      ops.bar = 1;
    }
    return;
  }
  s.phase = "flight";
  s.log.airborne = true;
  s.weightOnWheels = false;
  s.compression.fill(0);
  s.flapCommand = undefined;
  if (start === "airborne") {
    if (s.freeFlight && !s.vehicles.length) s.freeFlight.home = true;
    s.gearDown = false;
    s.gearTicks = 0;
    jet.position.copy(deck.world(-1_100,600,1_200));
    return startInFlight(jet,140,{headingRad:Math.PI, heightAboveGroundM:jet.position.y});
  }
  ops.hookDown = true;
  ops.hookAngle = HOOK.down;
  // Solve the airspeed and flight path together: the 3-D approach in
  // deck coordinates plus the ship's mean velocity gives the air vector.
  // The line of approach intersects the deck surface, not the height of
  // a parked aircraft. Gear and hook clearances come from the geometry.
  const altitude = DECK_HEIGHT + DECK_FINAL*FINAL_GLIDE;
  const sin = Math.sin(LANDING_ANGLE), cos = Math.cos(LANDING_ANGLE);
  jet.position.set(deck.origin.x+landingX(AIM_Z)-DECK_FINAL*sin,altitude,deck.origin.z+AIM_Z-DECK_FINAL*cos);
  const frame = airframe(jet.airframe);
  const config = {gearFraction:1, flapCommand:1, pathRad:-Math.atan(FINAL_GLIDE), heightAboveGroundM:altitude};
  const a = 1 + FINAL_GLIDE**2, b = SHIP_SPEED*cos;
  let speed = 0, closure = 0;
  for (let i=0; i<6; ++i) {
    speed = approachSpeed(altitude,jet.massKg,frame,frame.approachAlphaRad!,config);
    closure = (Math.sqrt(b*b + a*(speed*speed-SHIP_SPEED*SHIP_SPEED))-b)/a;
    config.pathRad = -Math.asin(closure*FINAL_GLIDE/speed);
  }
  return startInFlight(jet,speed,{...config,headingRad:Math.atan2(closure*sin,closure*cos+SHIP_SPEED)});
}
