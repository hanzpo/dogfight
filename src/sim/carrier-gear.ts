import { type Quaternion, Vector3 } from "three";
import { clamp, moveToward, smooth } from "../math";
import { GRAVITY_MPS2 } from "./atmosphere";
import { BAR, barDimensions, HOOK, ISLAND, LANDING_ANGLE, LAUNCH_TRACKS, SHUTTLE_END, SHUTTLE_START,
  WIRE_HALF_SPAN, WIRE_Z, hookTip, landingX, wireEnds } from "./carrier-layout";
import { CarrierDeck, CarrierStep, shipTrack } from "./carrier-motion";
import { FLIGHT_DT as DT } from "./config";
import type { FlightEnvironment } from "./flight-model";
import { GEAR_LAYOUT, STATIC_SAG, STRUT_TRAVEL } from "./gear-geometry";
import { groundEnvironment, type Undercarriage } from "./landing-gear";
import { sweepAirframe, upright } from "./obstacles";
import { body, bodyAxes, inverseInertia, type BodyAxes, type InertiaTensor } from "./rigid-body";
import type { AircraftState } from "./types";

interface Tip { x:number; y:number; z:number }
interface Shuttle {
  track: number;
  travel: number;
  /** Starts only on an explicit launch input. */
  release?: number;
}
export interface CarrierState {
  time: number;
  onDeck: boolean;
  hookDown: boolean;
  hookAngle: number;
  bar: number;
  /** Keep the active rail while the linkage folds after detachment. */
  barTrack?: number;
  /** The available track when taxiing through a pickup point. */
  track?: number;
  shuttle?: Shuttle;
  cable?: {wire:number; payout:number};
  previousTip?: Tip;
  rewind?: {wire:number; tip:Tip; time:number};
  /** End of the most recent stroke, for the shuttle's return. */
  reset?: {track:number; time:number};
  bolterAt?: number;
}

export function carrierState(): CarrierState {
  return {time:0, onDeck:false, hookDown:false, hookAngle:HOOK.up, bar:0};
}

export function deckNear(jet: AircraftState, time: number, dt = 0) {
  if (jet.position.y > 100) return;
  const track = shipTrack(time);
  if (Math.hypot(jet.position.x-track.x,jet.position.z-track.z) > 210) return;
  return dt ? new CarrierStep(time,dt,track) : new CarrierDeck(time,track);
}

const island = [
  upright("island", (ISLAND.minX+ISLAND.maxX)/2, 0, 23, (ISLAND.minZ+ISLAND.maxZ)/2,
    ISLAND.maxX-ISLAND.minX, ISLAND.maxZ-ISLAND.minZ),
  upright("mast", -27, 23, 44.45, -54.5, 11.5, 25),
];

export function islandStrike(jet: AircraftState, position: Vector3, orientation: Quaternion, time: number) {
  const end = deckNear(jet, time);
  if (!end) return;
  const b = end.local(jet.position);
  if (b.x > 3 || b.z < -100 || b.z > -12 || b.y > 70) return;
  const start = new CarrierDeck(time - DT);
  return sweepAirframe(jet, start.local(position), start.inverse.multiply(orientation),
    b, end.inverse.multiply(jet.orientation), island);
}

const cos = Math.cos(LANDING_ANGLE), sin = Math.sin(LANDING_ANGLE);
const TIP_RADIUS = .035;
export const CABLE_HEIGHT = .11;
export const REWIND_TIME = 3.6;
export const SHUTTLE_RETURN = 6;
const MAX_PAYOUT = 190;

/** Sweep in deck space. A capture is a forward crossing, between the
 * two anchor points and low enough for the shoe to pass under the line. */
export function sweptWire(a: Tip, b: Tip) {
  const advance = (b.x-a.x)*sin + (b.z-a.z)*cos;
  if (advance <= 0) return;
  for (const [wire,z] of WIRE_Z.entries()) {
    const x = landingX(z);
    const u = ((x-a.x)*sin + (z-a.z)*cos) / advance;
    if (u <= 0 || u > 1) continue;
    const gap = a.y + (b.y-a.y)*u;
    const offset = (a.x+(b.x-a.x)*u-x)*cos - (a.z+(b.z-a.z)*u-z)*sin;
    if (Math.abs(offset) < WIRE_HALF_SPAN && gap >= 0 && gap <= CABLE_HEIGHT) return wire;
  }
}

/** The pivot swings freely until the tip bears on the deck. Solve the
 * circle-plane intersection, including the aircraft's pitch and bank. */
function contactTip(jet: AircraftState, ops: CarrierState, deck: CarrierDeck, axes: BodyAxes) {
  const hinge = jet.position.clone().addScaledVector(axes.nose,HOOK.z).addScaledVector(axes.up,HOOK.y);
  const raised = deck.normal.dot(axes.up);
  const fore = deck.normal.dot(axes.nose);
  const tip = () => {
    const {y,z} = hookTip(ops.hookAngle);
    return jet.position.clone().addScaledVector(axes.nose,z).addScaledVector(axes.up,y);
  };
  let point = tip();
  if (raised > .5 && deck.heightAt(point.x,point.z) !== undefined) {
    const reach = (deck.local(hinge).y - TIP_RADIUS) / (HOOK.length*Math.hypot(raised,fore));
    const limit = Math.asin(clamp(reach,-1,1)) - Math.atan2(fore,raised);
    if (limit < ops.hookAngle) {
      ops.hookAngle = Math.max(HOOK.up,limit);
      point = tip();
    }
  }
  const {x,y,z} = deck.local(point);
  return {x,y,z};
}

/** A bounded impulse through an attachment on the rigid body. The
 * free velocity includes gravity, thrust and aerodynamic moments.
 * Solve in the deck frame, then apply both parts of M^-1 J^T. */
function constrain(
  jet: AircraftState, axes: BodyAxes, tensor: InertiaTensor, deck: CarrierDeck,
  arm: Vector3, direction: Vector3, target: number, minimum: number, maximum: number, dt: number,
) {
  const point = jet.position.clone().addScaledVector(axes.nose,arm.x)
    .addScaledVector(axes.right,arm.y).addScaledVector(axes.down,arm.z);
  const moment = arm.clone().cross(body(direction,axes));
  const angular = inverseInertia(tensor,moment);
  const speed = direction.dot(jet.velocity) - direction.dot(deck.velocityAt(point)) + moment.dot(jet.angularVelocity);
  const inverseMass = direction.lengthSq()/jet.massKg + moment.dot(angular);
  if (inverseMass <= 1e-14) return;
  const impulse = clamp((target - speed)/inverseMass, minimum*dt, maximum*dt);
  jet.angularVelocity.addScaledVector(angular,impulse);
  jet.velocity.addScaledVector(direction,impulse / jet.massKg);
  const accel = impulse / (jet.massKg*dt);
  jet.acceleration.addScaledVector(direction,accel);
  jet.loadFactor += direction.dot(axes.up)*accel/GRAVITY_MPS2;
}

/** A passive, finite-stroke absorber. The vector sum of the two legs
 * gives the gradient of their combined length. It cannot push, rewind
 * under load or impart a reversing impulse after the roll stops. */
function arrest(jet: AircraftState, ops: CarrierState, deck: CarrierDeck, tip: Tip, axes: BodyAxes) {
  const cable = ops.cable!;
  const direction = new Vector3();
  let payout = -2*WIRE_HALF_SPAN;
  for (const end of wireEnds(WIRE_Z[cable.wire]!)) {
    const leg = new Vector3(end.x-tip.x, CABLE_HEIGHT-tip.y, end.z-tip.z);
    payout += leg.length();
    direction.add(leg.normalize());
  }
  if (payout > MAX_PAYOUT) {
    ops.rewind = {wire:cable.wire, time:ops.time, tip};
    ops.cable = undefined;
    ops.bolterAt = ops.time;
    return;
  }
  if (payout < cable.payout - .03) return;
  cable.payout = Math.max(payout,cable.payout);
  direction.applyQuaternion(deck.orientation);
  const arm = new Vector3(HOOK.z,0,-HOOK.y);
  // The viscous term resists high payout rates. Static resistance
  // remains when the aircraft comes to rest with the hook still loaded.
  const rate = Math.max(0,deck.velocityAt(jet.position).sub(jet.velocity).dot(direction));
  const tension = 162_000 + Math.min(78_000,4.8*rate*rate);
  return (dt: number, tensor: InertiaTensor) =>
    constrain(jet,axes,tensor,deck,arm,direction,0,0,tension,dt);
}

/** A slow taxi can snag a wire too. Base the release interlock on
 * motion relative to the deck, independently of the landing log. */
export function wireRelease(jet: AircraftState, deck: CarrierDeck) {
  if (jet.velocity.distanceTo(deck.velocityAt(jet.position)) >= 1) return;
  return jet.controls.throttle < .15 ? "Release" : "Idle";
}

export function launchAction(ops: CarrierState, throttle: number) {
  if (!ops.shuttle) return ops.track === undefined ? undefined : "Connect";
  if (ops.shuttle.release !== undefined) return;
  if (throttle < .15) return "Disconnect";
  if (ops.bar === 1 && throttle >= .8) return "Launch";
}

const hornet = GEAR_LAYOUT.fa18c;
const axleDrop = hornet.height + STATIC_SAG - hornet.noseRadius;
const link = barDimensions(hornet.noseRadius);

/** Fit the rigid bar between the sprung fork and the shuttle bed. The
 * strut can compress freely, but extending to its stop loads the rail.
 * Use the same geometry for the solver, the pickup cue and the mesh. */
export function launchLink(deck:CarrierDeck, position:Vector3, orientation:Quaternion) {
  const local = deck.inverse.clone().multiply(orientation);
  const nose = new Vector3(0,0,1).applyQuaternion(local);
  const up = new Vector3(0,1,0).applyQuaternion(local);
  const centre = deck.local(position);
  const gap = centre.y + hornet.nose*nose.y - axleDrop*up.y - hornet.noseRadius;
  const compression = clamp(-gap / Math.max(.01,up.y),0,STRUT_TRAVEL);
  const forward = hornet.nose + BAR.forward, down = axleDrop - compression - BAR.height;
  const rise = centre.y + forward*nose.y - down*up.y - BAR.bed - BAR.pinRadius;
  const verticalReach = link.length * Math.hypot(nose.y,up.y);
  const angle = Math.atan2(nose.y,up.y) + Math.asin(clamp(rise/Math.max(.01,verticalReach),-1,1));
  const pin = new Vector3(forward+link.length*Math.cos(angle),0,down+link.length*Math.sin(angle));
  const toe = centre.addScaledVector(nose,pin.x).addScaledVector(up,-pin.z);
  return {toe,pin,angle,gap,compression};
}

export function launchToe(deck:CarrierDeck, position:Vector3, orientation:Quaternion) {
  return launchLink(deck,position,orientation).toe;
}

export const PICKUP = {along:2.4, across:1.2, speedMps:3} as const;

function catapult(
  jet: AircraftState, ops: CarrierState, deck: CarrierDeck, axes: BodyAxes, command: boolean, env: FlightEnvironment,
) {
  if (!ops.shuttle && (!env.noseCompressed || ops.hookDown)) return;
  const forward = new Vector3(0,0,1).applyQuaternion(deck.orientation);
  const lateral = new Vector3(1,0,0).applyQuaternion(deck.orientation);
  const {toe:{x,z},gap,pin} = launchLink(deck,jet.position,jet.orientation);
  const offset = z - SHUTTLE_START;
  if (!ops.shuttle && Math.abs(offset) < PICKUP.along && axes.nose.dot(forward) > .99 &&
      jet.velocity.distanceTo(deck.velocityAt(jet.position)) < PICKUP.speedMps) {
    ops.track = LAUNCH_TRACKS.findIndex(tx => Math.abs(tx-x) < PICKUP.across);
    if (ops.track < 0 || ops.track === ops.reset?.track) ops.track = undefined;
  }
  if (command) {
    switch (launchAction(ops,jet.controls.throttle)) {
      case "Connect": ops.shuttle = {track:ops.track!, travel:0}; break;
      case "Disconnect": ops.shuttle = undefined; break;
      case "Launch": ops.shuttle!.release = ops.time; break;
    }
  }
  const shuttle = ops.shuttle;
  if (!shuttle) return;
  const track = LAUNCH_TRACKS[shuttle.track]!;
  const stroke = SHUTTLE_END - SHUTTLE_START;
  const fired = shuttle.release !== undefined;
  // Leave the pin above the jaws during pickup until it can seat inside
  // the slot. Lowering the bar alone cannot make a misaligned jet ready.
  const side = track-x;
  const aligned = Math.abs(side)<.06 && Math.abs(offset)<.025;
  if (ops.bar < 1) ops.bar = moveToward(ops.bar,aligned ? 1 : .75,DT/.65);
  ops.barTrack = shuttle.track;
  const mount = new Vector3(hornet.nose,0,-hornet.noseMountUp);
  const axle = new Vector3(hornet.nose,0,axleDrop);
  const elapsed = ops.time - (shuttle.release ?? ops.time);
  // Finite pressure rise and expansion over the useful stroke. The
  // launch provides work, never a target speed or a rotation command.
  const pull = 275_000 * smooth(elapsed/.18) / (1 + .38*shuttle.travel/stroke)
    * smooth((stroke-shuttle.travel)/5);
  const wheels = env.contact;
  env.contact = (dt,tensor) => {
    if (fired) {
      forward.addScaledVector(deck.normal,-.065);
      constrain(jet,axes,tensor,deck,mount,forward,0,pull,pull,dt);
    } else {
      constrain(jet,axes,tensor,deck,mount,forward,clamp(-offset*6,-2,2),-230_000,230_000,dt);
    }
    wheels?.(dt,tensor);
    constrain(jet,axes,tensor,deck,pin,lateral,clamp(side*10,-1.4,1.4),-95_000,95_000,dt);
    // A unilateral stop. Only react against extension that would lift
    // the axle clear of the deck, after wheel and propulsion impulses.
    constrain(jet,axes,tensor,deck,axle,deck.normal,-gap/dt,-Infinity,0,dt);
  };
}

/** Sample the integrated pose. The shuttle separates at the rail end,
 * independently of pitch, steering input and weight on the mains. */
export function advanceShuttle(jet:AircraftState, ops:CarrierState) {
  const shuttle = ops.shuttle;
  if (shuttle?.release === undefined) return;
  const deck = new CarrierDeck(ops.time);
  const toe = launchToe(deck,jet.position,jet.orientation);
  const travel = toe.z - SHUTTLE_START;
  const span = SHUTTLE_END - SHUTTLE_START;
  if (travel >= span) {
    const fraction = (span-shuttle.travel)/(travel-shuttle.travel);
    ops.reset = {track:shuttle.track,time:ops.time - DT*(1-fraction)};
    ops.shuttle = undefined;
  } else shuttle.travel = Math.max(0,travel);
}

/** Resolve hardware at the same instant as ordinary wheel contact. */
export function deckEnvironment(
  jet: AircraftState, gear: Undercarriage, brake: boolean, ops: CarrierState, time: number,
  commands: {hook?:boolean; catapult?:boolean},
): FlightEnvironment {
  const deck = deckNear(jet,time - DT,DT);
  const env = groundEnvironment(jet,gear,brake,deck);
  ops.time = time;
  ops.onDeck = !!deck && gear.weightOnWheels;
  if (jet.airframe !== "fa18c") return env;
  ops.track = undefined;
  if (ops.reset && ops.time - ops.reset.time > SHUTTLE_RETURN) ops.reset = undefined;
  if (ops.rewind && ops.time - ops.rewind.time > REWIND_TIME) ops.rewind = undefined;
  if (commands.hook && !ops.shuttle && (!ops.cable || (deck && wireRelease(jet,deck) === "Release"))) {
    ops.hookDown = !ops.hookDown;
  }
  if (jet.damage.subsystems.tail <= 0) ops.hookDown = false;
  if (!ops.hookDown && ops.cable) {
    if (ops.previousTip) ops.rewind = {wire:ops.cable.wire, time, tip:ops.previousTip};
    ops.cable = undefined;
  }
  ops.hookAngle = moveToward(ops.hookAngle,ops.hookDown ? HOOK.down : HOOK.up,(HOOK.down-HOOK.up)*DT/1.25);
  if (!ops.shuttle) {
    ops.bar = moveToward(ops.bar,0,DT/.65);
    if (!ops.bar) ops.barTrack = undefined;
  }
  if (!deck || gear.contactFailure) {
    ops.shuttle = ops.cable = ops.previousTip = undefined;
    return env;
  }

  const axes = bodyAxes(jet.orientation);
  const tip = contactTip(jet,ops,deck,axes);
  if (ops.hookDown && ops.previousTip && !ops.cable) {
    const wire = sweptWire(ops.previousTip,tip);
    if (wire !== undefined && wire !== ops.rewind?.wire) {
      ops.cable = {wire,payout:0};
      ops.bolterAt = undefined;
    }
  }
  if (ops.previousTip && !ops.cable && !ops.shuttle && ops.previousTip.z < -76 && tip.z >= -76 &&
      tip.y < 3 && Math.abs(tip.x - landingX(tip.z)) < WIRE_HALF_SPAN &&
      jet.velocity.distanceTo(deck.velocityAt(jet.position)) > 20) ops.bolterAt = ops.time;
  ops.previousTip = tip;
  if (ops.cable) {
    const pull = arrest(jet,ops,deck,tip,axes);
    const wheels = env.contact;
    if (pull) env.contact = (dt,tensor) => {
      pull(dt,tensor);
      wheels?.(dt,tensor);
    };
  } else {
    catapult(jet,ops,deck,axes,!!commands.catapult,env);
    // The shuttle guides the fork. The aerodynamic rudder remains live.
    if (ops.shuttle) gear.steering = 0;
  }
  return env;
}
