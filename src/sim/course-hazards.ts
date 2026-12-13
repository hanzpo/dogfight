import { type Quaternion, Vector3 } from "three";
import { airframe } from "./airframes";
import { applyHit, hitVolumesFor, type HitVolume } from "./damage";
import { advanceItem, type MovingPoint } from "./flight-items";
import { SORTIE_HZ } from "./runway";
import { terrainEntry, unitBallEntry } from "./scene-contact";
import type { SortieState } from "./sortie";
import type { AircraftState } from "./types";

export interface CourseParticle extends MovingPoint {
  source: "AAA" | "SAM";
}

// Authored stage effects. The level clock and scenery determine the pattern.
// No player location, pilot input or map selection is available to this code.
function animateCourse(tick:number, s:SortieState["sortie"]) {
  for (let i=0; i<s.vehicles.length; i++) {
    const v=s.vehicles[i]!;
    if (v.cleared !== undefined || (v.kind !== "AAA" && v.kind !== "SAM") || v.passive) continue;
    const showers = v.kind === "AAA";
    const frame = tick + 31*i;
    if (showers ? (frame%12 !== 1 || frame%240 >= 112) : (frame%420 !== 1)) continue;
    const phase = frame/SORTIE_HZ;
    const position = new Vector3(v.x,v.y+4,v.z);
    const velocity = showers
      ? new Vector3(100*Math.sin(phase*1.4),180,130*Math.cos(phase*.9))
      : new Vector3(70*Math.sin(phase),245,70*Math.cos(phase));
    s.particles.push({id:frame*32+i, source:v.kind, age:0, position, previousPosition:position.clone(), velocity});
  }
}

const localA = new Vector3(), localB = new Vector3();
const relative = new Vector3();

// Compare the start and end in the *moving* airframe's coordinates. A point
// that crosses the entire shape between ticks still produces one contact.
// The outer radius only rejects distant trajectories. It cannot record hits.
export function airframeContact(
  jet:AircraftState, start:Vector3, orientation:Quaternion, a:Vector3, b:Vector3,
) {
  const {volumes,hullRadiusM}=hitVolumesFor(airframe(jet.airframe));
  localA.copy(a).sub(start);
  localB.copy(b).sub(jet.position);
  if (localA.length() > hullRadiusM + relative.subVectors(localB,localA).length()) return;
  localA.applyQuaternion(orientation.clone().invert());
  localB.applyQuaternion(jet.orientation.clone().invert());
  const d=relative.subVectors(localB,localA);
  let fraction=Infinity;
  let volume:HitVolume | undefined;
  for (const zone of volumes) {
    if (jet.damage.subsystems[zone.subsystem]<=0 &&
        (zone.subsystem==="left-wing" || zone.subsystem==="right-wing" || zone.subsystem==="tail")) continue;
    const [right,up,nose]=zone.offset, r=zone.radiusM;
    const t=unitBallEntry((localA.x+right)/r,(localA.y-up)/r,(localA.z-nose)/r,d.x/r,d.y/r,d.z/r);
    if (t<fraction) { fraction=t; volume=zone; }
  }
  if (volume) return {fraction,volume};
}

export function stepCourseHazards(state:SortieState, jet:AircraftState, start:Vector3, orientation:Quaternion) {
  const s=state.sortie;
  animateCourse(state.tick,s);
  let kept=0;
  for (const particle of s.particles) {
    advanceItem(particle);
    const {previousPosition:a,position:b}=particle;
    const ground=terrainEntry(a,b);
    const contact=airframeContact(jet,start,orientation,a,b);
    if (contact && contact.fraction<ground) {
      const position=a.clone().lerp(b,contact.fraction).toArray();
      applyHit(jet.damage,contact.volume,1,1);
      s.hitAt=state.time;
      state.events.push({type:"hit",time:state.time,targetId:jet.id,position,
        subsystem:contact.volume.subsystem,detail:particle.source});
    } else if (ground<=1) {
      state.events.push({type:"scene-impact",time:state.time,position:a.clone().lerp(b,ground).toArray()});
    } else if (particle.age<6) {
      s.particles[kept++]=particle;
    }
  }
  s.particles.length=kept;
}
