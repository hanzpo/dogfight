import { clamp } from "../../src/math";
import { AIRFRAME_IDS, airframe } from "../../src/sim/airframes";
import { BASE, onRunway } from "../../src/sim/airfield";
import { GRAVITY_MPS2 as g } from "../../src/sim/atmosphere";
import { bodyAxes } from "../../src/sim/flight-model";
import { SORTIE_HZ } from "../../src/sim/runway";
import { createSortie, createFreeFlight, stepSortie } from "../../src/sim/sortie";
import type { ControlInput } from "../../src/sim/types";

import {CreateCanvas,PNG} from 'pngjs';
import {writeFileSync} from 'node:fs';
import {Resvg} from '@resvg/resvg-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {drawRelief,FIELD_VIEW,MAX_SPAN} from '../../src/ui/flightChart.ts';
import {ChartInk} from '../../src/ui/components/FlightChart.tsx';
import { startTrack,recordStep,trackPoints,inspectTrack } from "../../src/sim/flight-track";
import { frameAll } from "../../src/ui/flightChart";
import { altitudeProfile } from "../../src/ui/components/FlightReview";
const mode="free flight", id="f16c" as const;
  const free = mode === "free flight";
  const state = free ? createFreeFlight(id) : createSortie(id);
  const log = startTrack(state);
  const jet = state.aircraft[0]!;
  const s = state.sortie;
  const {flcs} = airframe(id);
  const idle: ControlInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false };
  let controls = { ...idle, throttle: 1 };
  let brake = false;
  let leg = "start", liftoff = 0, landed = 0;
  let throttleTrim = .24;
  let retracted = false;
  let maxAltitude = 0;

  while (!state.finished && state.time < 280) {
    const { y, z } = jet.position;
    const offset = jet.position.x - BASE.x;
    const speed = jet.velocity.length();
    if (free && leg==="stop" && speed<.1 && s.phase==="rollout") break;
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
        const pitch = (load - 1) / (load >= 1 ? flcs.maxLoadFactor - 1 : 1 - flcs.minLoadFactor);

        const targetSpeed = leg === "final" ? clamp(102 + (-z-2400)*.02, 102, 165) : 165;
        throttleTrim = clamp(throttleTrim + (targetSpeed - speed)*.0001, 0, .65);
        const throttle = clamp(throttleTrim + (targetSpeed - speed)*.055, 0, 1);
        controls = { ...idle, pitch: clamp(pitch,-1,1), roll: clamp(roll,-1,1), throttle, fire: !free };
        brake = returning && speed > targetSpeed + 8;
      }
    }
    stepSortie(state, controls, {
      brake,
      gear: (leg === "outbound" && s.gearDown) || (leg === "final" && !s.gearDown),
      mode: leg === "outbound" && !s.ag && s.focus >= 0,
    });
    recordStep(log,state);
  }

const track=trackPoints(log,state);
const fraction=.62;
const cursor=inspectTrack(track,state.time*fraction);
const view=frameAll(track);
const profile=altitudeProfile(track);
console.log({time:state.time,metres:log.distance, cursor, landing:state.sortie.log});
for(const [width,height,mode] of [[720,440,"circuit"],[322,250,"narrow"]]){
 const data=new Uint8ClampedArray(width*height*4);
 drawRelief(data,width,height,view);
 const raster=PNG.sync.write({width,height,data:Buffer.from(data.buffer)}).toString("base64");
 const markup=renderToStaticMarkup(createElement(ChartInk,{size:{width,height},view,points:[],track,cursor,spent:new Set()}));
 const src=markup.replace("<svg ",'<svg width="'+width+'" height="'+height+'" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ').replace("><g ", `><style>text {font-size:11px;font-family:Menlo;font-weight:600;stroke:#071723;stroke-width:3;paint-order:stroke;stroke-linejoin:round;}</style><image xlink:href="data:image/png;base64,${raster}" width="${width}" height="${height}"/><g `);
 const out='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+(height+99)+'">'+src+'<rect y="'+height+'" width="100%" height="99" fill="#0b1b22"/><svg x="0" y="'+height+'" width="'+width+'" height="99" viewBox="0 0 1000 100" preserveAspectRatio="none"><polygon points="'+profile.ground+'" fill="#546b6c"/><polyline points="'+profile.flight+'" fill="none" stroke="#97dff8" stroke-width="2"/><path d="M'+(fraction*1000)+' 0v100" stroke="#ff9054" stroke-width="2"/></svg></svg>';
const resvg=new Resvg(out);
 writeFileSync('artifacts/ux/'+mode+'.png',resvg.render().asPng());
}
