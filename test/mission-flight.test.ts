import { expect, it } from "vitest";
import { clamp } from "../src/math";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { BASE, onRunway } from "../src/sim/airfield";
import { GRAVITY_MPS2 as g } from "../src/sim/atmosphere";
import { bodyAxes } from "../src/sim/flight-model";
import { approachSpeed } from "../src/sim/trim";
import { SORTIE_HZ } from "../src/sim/runway";
import { createSortie, createFreeFlight, stepSortie } from "../src/sim/sortie";
import type { ControlInput } from "../src/sim/types";

// A test pilot, confined to this file. Only stepSortie can write to the
// session. Start from the actual menu spawn and use the same axes and
// momentary switches available to a player, without resets between legs.
const circuits = AIRFRAME_IDS.flatMap(id=>[{id,mode:"mission"},{id,mode:"free flight"}]);
it.each(circuits)("$id completes the entire $mode circuit on pilot input alone", ({id,mode}) => {
  const free = mode === "free flight";
  const state = free ? createFreeFlight(id) : createSortie(id);
  const jet = state.aircraft[0]!;
  const s = state.sortie;
  const frame = airframe(id);
  const {flcs,approachAlphaRad} = frame;
  const finalSpeed = approachAlphaRad
    ? 1.06 * approachSpeed(BASE.height,jet.massKg,frame,approachAlphaRad,
      {gearFraction:1,flapCommand:1,pathRad:-Math.atan(.04)}) : 102;
  const idle: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false };
  let controls = { ...idle, throttle: 1 };
  let brake = false;
  let leg = "start", liftoff = 0, landed = 0;
  let throttleTrim = .24;
  let backPressure = 0;
  let retracted = false;
  let maxAltitude = 0;

  while (!state.finished && state.time < 280) {
    const { y, z } = jet.position;
    const offset = jet.position.x - BASE.x;
    const speed = jet.velocity.length();
    if (leg==="stop" && speed<.1 && s.phase==="rollout") break;
    maxAltitude = Math.max(y, maxAltitude);
    retracted ||= s.gearTicks === 0;
    const track = Math.atan2(jet.velocity.x, -jet.velocity.z);
    if (leg === "start" && s.phase === "flight") {
      leg = "outbound";
      liftoff = state.time;
    }
    if (leg === "outbound" && z < -5500) leg = "crosswind";
    if (leg === "crosswind" && offset > 3050) leg = "turn";
    if (leg === "turn" && track < -1.7) leg = "inbound";
    if (leg === "inbound" && z > -5200) leg = "final";
    if (leg === "final" && s.weightOnWheels) {
      expect(onRunway(jet.position.x, z)).toBe(true);
      leg = "stop";
      landed = state.time;
    }

    // Sample the virtual stick at 20 Hz while the rigid body runs at 120 Hz.
    if (state.tick % 6 === 0) {
      if (leg === "start") {
        controls = { ...idle, throttle: 1, pitch: speed < 100 ? 0 : .32 };
      } else if (leg === "stop") {
        controls = idle;
        brake = state.time - landed > .6;
      } else {
        const intent = leg === "outbound" ? Math.atan2(700 - offset, speed * 7)
          : leg === "crosswind" ? .93
          : leg === "turn" ? track - Math.PI / 2
          : Math.PI + Math.atan2(offset, speed * 7);
        const error = Math.atan2(Math.sin(intent - track), Math.cos(intent - track));
        const {right, up} = bodyAxes(jet.orientation);
        const bank = Math.atan2(-right.y, up.y);
        const desiredBank = clamp(Math.atan(speed * error * .44 / g), -1, 1);
        const roll = state.time - liftoff < 3 ? 0 : 2.5 * (desiredBank - bank) / flcs.maxRollRateRadS;

        const returning = leg === "inbound" || leg === "final";
        const targetHeight = returning ? clamp(BASE.height + (640 - z)*.04, BASE.height+1, 420) : 420;
        const descent = returning && targetHeight < 419 ? -.04 * jet.velocity.z : 0;
        const climb = clamp((targetHeight - y)*.22 + descent, -12, Math.min(16, 3 + 3*(state.time - liftoff)));
        const load = (1 + (climb - jet.velocity.y)*.7/g) / Math.max(.4, Math.cos(bank));
        // With an unaugmented elevator the pilot has to maintain back
        // pressure. Use observed acceleration to correct the held input.
        const manual = flcs.pitchControl.type === "linkage"
          && (!flcs.pitchControl.servoTravel || !!flcs.pitchControl.damperOnly);
        if (manual) backPressure = clamp(backPressure + .011*(load-jet.loadFactor),-.35,.35);
        const pitch = manual ? backPressure + .13*(load-1) - .16*jet.angularVelocity.y
          : (load - 1) / (load >= 1 ? flcs.maxLoadFactor - 1 : 1 - flcs.minLoadFactor);

        const targetSpeed = leg === "final" ? clamp(finalSpeed + (-z-2400)*(165-finalSpeed)/3000, finalSpeed, 165) : 165;
        throttleTrim = clamp(throttleTrim + (targetSpeed - speed)*.0001, 0, .65);
        const throttle = clamp(throttleTrim + (targetSpeed - speed)*.055, 0, 1);
        controls = { ...idle, pitch: clamp(pitch,-1,1), roll: clamp(roll,-1,1), throttle };
        brake = returning && speed > targetSpeed + 8;
      }
    }
    // The Hornet pilot operates the flap switch separately from the gear.
    // Stow after lift-off, then select HALF and FULL on the return leg.
    const flapStep = id !== "fa18c" ? undefined
      : leg === "outbound" && s.gearDown ? -1
      : leg === "final" && (!s.gearDown || (speed < 95 && jet.flcs.flapSetting !== 1)) ? 1
      : undefined;
    stepSortie(state, flapStep ? {...controls,flapStep} : controls, {
      brake,
      gear: (leg === "outbound" && s.gearDown) || (leg === "final" && !s.gearDown),
    });
  }

  expect(state.finished, state.finishReason).toBe(false);
  expect(state.winnerId).toBeUndefined();
  expect(state.tick).toBeGreaterThan(120 * SORTIE_HZ);
  expect(liftoff).toBeGreaterThan(0);
  expect(retracted).toBe(true);
  expect(maxAltitude).toBeGreaterThan(BASE.height + 250);
  expect(landed).toBeGreaterThan(liftoff);
  // Flying over markers and landing safely does not complete a mission.
  // Contact-driven completion is checked separately in course-contact.
  expect(s.vehicles).toHaveLength(free ? 0 : 5);
  expect(s.vehicles.every(v => v.cleared === undefined)).toBe(true);
  expect(jet.damage.integrity).toBe(1);
  expect(s.log.landings).toBe(1);
  expect(s.log.last).toMatchObject({time:landed,runway:"18"});
  expect(s.phase).toBe("rollout");
  expect(jet.velocity.length()).toBeLessThan(.1);
  if (free) {
    const stopped = state.tick;
    // Return the selector to its takeoff detent before a second departure.
    const half = frame.aero.highLift?.intermediate;
    for (let i=0;i<3*SORTIE_HZ;i++) {
      const input = half && i === 0 ? {...idle,flapStep:-1 as const} : idle;
      stepSortie(state,input,{brake:true,gear:false});
    }
    if (half) expect(jet.flcs.flapFraction).toBeCloseTo(half);
    expect(state.finished).toBe(false);
    expect(jet.velocity.length()).toBeLessThan(.1);
    for (let i=0;i<4*SORTIE_HZ;i++) stepSortie(state,{...idle,throttle:1},{brake:false,gear:false});
    expect(state.tick).toBe(stopped+7*SORTIE_HZ);
    expect(jet.velocity.length()).toBeGreaterThan(1);
    expect(state.finished).toBe(false);
    expect(jet.alive).toBe(true);
    for (let i=0;i<30*SORTIE_HZ && !state.finished && s.phase==="rollout";i++) {
      const pitch=jet.velocity.length()<100 ? 0 : .32;
      stepSortie(state,{...idle,throttle:1,pitch},{brake:false,gear:false});
    }
    expect(s.phase, state.finishReason).toBe("flight");
    expect(jet.velocity.length()).toBeGreaterThan(90);
    for (let i=0;i<3*SORTIE_HZ;i++) {
      stepSortie(state,{...idle,throttle:1,pitch:i<SORTIE_HZ ? .22 : 0},{brake:false,gear:false});
    }
    expect(jet.position.y).toBeGreaterThan(BASE.height+10);
    expect(jet.velocity.y).toBeGreaterThan(0);
    expect(jet.alive).toBe(true);
    expect(state.finished).toBe(false);
  }
});
