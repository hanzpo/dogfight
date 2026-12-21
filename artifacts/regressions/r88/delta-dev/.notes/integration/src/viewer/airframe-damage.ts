import { FLIGHT_DT as DT } from "../sim/config";
import { Group, Object3D, Vector3 } from "three";
import { airframe } from "../sim/airframes";
import { aeroRatesToRotationVector, bodyAxes, stepAircraft } from "../sim/flight-model";
import { condition, type Condition } from "../sim/damage";
import { hullContact } from "../sim/landing-gear";
import type { AircraftState } from "../sim/types";
import { collisionSpeed, Debris, floorNormal, type Floor } from "./debris";
import { AirframeSections } from "./fracture";
import { detached, sectionHealth, type Section } from "../sim/structure";
import type { ViewerAircraft } from "./types";

const MASS_FRACTION = { left:.075, right:.075, fin:.04, finRight:.04, aft:.18, nose:.18, body:.45 };

// The intact skin stays available for a restart, a replay seek or an
// authoritative online correction. Every loose part has a single owner.
export class AirframeDamage {
  readonly sections: AirframeSections;
  readonly separated = new Map<Section,Debris>();
  disabled?: AircraftState;
  broken = false;
  wreck?: Debris;
  impactTime?: number;
  impactSeverity = 0;
  private readonly removedMoment = new Vector3();
  private readonly reactions: { point: Vector3; impulse: Vector3 }[] = [];
  private readonly skin: Object3D;
  private readonly mass: number;
  private lastTime: number;
  private accumulator = 0;

  constructor(
    readonly mesh: Object3D, private readonly world: Group,
    aircraft: ViewerAircraft, time: number, private readonly floor: Floor,
    prepared?: AirframeSections,
  ) {
    this.lastTime = time;
    this.skin = mesh.children[0]!;
    const frame = airframe(aircraft.airframe);
    this.mass = frame.mass.emptyKg;
    this.sections = prepared ?? new AirframeSections(this.skin,frame);
    this.sections.prepare(Infinity);
    this.skin.visible = false;
    mesh.add(this.sections.root);
  }

  private release(part: Section, velocity: Vector3, spin: Vector3, intensity: number) {
    const group = this.sections.parts.get(part);
    if (!group || this.separated.has(part)) return;
    const offset = group.position.clone().applyQuaternion(this.mesh.quaternion);
    const fin = part === "fin" || part === "finRight";
    const lateral = part === "left" ? 1 : part === "right" ? -1 :
      fin && this.sections.parts.has("finRight") ? (part === "fin" ? .54 : -.54) : 0;
    const separating = new Vector3(lateral, fin ? 1 : .22,
      part === "nose" ? 1 : part === "aft" ? -1 : -.18).applyQuaternion(this.mesh.quaternion).multiplyScalar(intensity);
    const v = velocity.clone().add(spin.clone().cross(offset));
    const fraction = fin && this.sections.parts.has("finRight") ? .02 : MASS_FRACTION[part];
    const mass = this.mass*fraction;
    this.removedMoment.addScaledVector(group.position,mass);
    group.position.copy(this.mesh.position).add(offset);
    group.quaternion.copy(this.mesh.quaternion);
    this.world.add(group);
    this.sections.expose(part);
    this.sections.scorch(part,.86,true,0);
    const piece = new Debris(group,[group],v,spin,mass,this.floor);
    // Apply both impulses at the joint measured on this particular model.
    // Its displacement from the mass centre determines the initial tumble.
    const joint = this.sections.joints.get(part);
    const point = joint ? joint.clone().applyQuaternion(this.mesh.quaternion).add(this.mesh.position)
      : this.mesh.position.clone().addScaledVector(offset,.5);
    const impulse = separating.multiplyScalar(mass);
    piece.impulseAt(impulse,point);
    this.reactions.push({point, impulse:impulse.negate()});
    this.separated.set(part,piece);
  }

  private core(velocity: Vector3, spin: Vector3) {
    const retained = this.sections.root.children;
    const released = [...this.separated.values()].reduce((total,piece) => total + piece.mass, 0);
    const remaining = this.mass - released;
    const centre = this.removedMoment.clone().multiplyScalar(-1/remaining);
    const core = new Debris(this.mesh,retained,velocity,spin,remaining,this.floor,centre);
    for (const {impulse,point} of this.reactions) core.impulseAt(impulse,point);
    this.reactions.length = 0;
    return core;
  }

  // Film the aircraft after the authoritative result. The body keeps its
  // speed, position and attitude until the first separation impulse.
  private lose(aircraft: Pick<ViewerAircraft,"loss" | "condition" | "integrity">, velocity: Vector3, spin: Vector3) {
    if (aircraft.loss === "breakup") {
      this.broken = true;
      const left = sectionHealth("left",aircraft.condition);
      const right = sectionHealth("right",aircraft.condition);
      const tail = sectionHealth("fin",aircraft.condition);
      const engine = sectionHealth("aft",aircraft.condition);
      const nose = sectionHealth("nose",aircraft.condition);
      const side = left < right ? "left" : "right";
      // Bias the fracture toward the damaged area. An airframe that
      // fails from a fire need not shed an otherwise intact wing.
      if (Math.min(left,right) < .65 || !aircraft.condition) this.release(side,velocity,spin,4);
      if (tail < .6 || engine < .55 || !aircraft.condition) {
        this.release("fin",velocity,spin,5);
        this.release("finRight",velocity,spin,4.1);
      }
      if (engine < .55 || (!aircraft.condition && aircraft.integrity === 0)) this.release("aft",velocity,spin,3);
      if (nose < .45) this.release("nose",velocity,spin,3.2);
      if (!this.separated.size) {
        const weakest = Math.min(left,right,tail,engine,nose);
        if (weakest === engine) {
          this.release("fin",velocity,spin,2.4);
          this.release("finRight",velocity,spin,2.6);
        }
        this.release(weakest === engine ? "aft" : weakest === nose ? "nose" :
          weakest === tail ? "fin" : side,velocity,spin,3);
      }
    }
    this.wreck = this.core(velocity,spin);
  }

  private impact(time: number) {
    if (!this.wreck || this.impactTime !== undefined) return;
    const { spin, position } = this.wreck;
    const velocity = this.wreck.velocity.clone().add(spin.clone().cross(this.mesh.position.clone().sub(position)));
    this.impactTime = time;
    const speed = this.wreck.impacted ? this.wreck.impactSpeed : collisionSpeed(velocity,floorNormal(this.floor,position));
    this.impactSeverity = Math.min(1,(speed/65)**2);
    this.sections.scorch("body",.95*this.impactSeverity,true);
    // A slow undercarriage collapse leaves a recognisable hull. Increasing
    // impact energy breaks progressively more of the remaining structure.
    for (const [name, threshold] of [["fin",18], ["finRight",22], ["left",32], ["right",40], ["aft",57], ["nose",74]] as const) {
      if (speed > threshold) this.release(name,velocity,spin,Math.min(10,speed*.08));
    }
    this.wreck = this.core(velocity,spin);
    this.wreck.impacted = true;
  }

  private damageSkin(values: Condition | undefined, v: Vector3, spin: Vector3, breaking: boolean) {
    for (const name of this.sections.parts.keys()) {
      if (this.separated.has(name)) continue;
      const severity = 1 - sectionHealth(name,values);
      this.sections.scorch(name,breaking ? Math.max(.56,severity) : severity,false,severity);
      if (detached(name,values)) this.release(name,v,spin,1.4);
    }
  }

  // Pilot loss alone does not turn a flying aeroplane into a projectile.
  // Only this private copy continues. The controls relax toward neutral
  // with the normal slew rates and the throttle stays where it was left.
  private continueFlight(source: Readonly<AircraftState>) {
    this.disabled = {
      ...structuredClone(source),
      position: source.position.clone(),
      velocity: source.velocity.clone(),
      acceleration: source.acceleration.clone(),
      orientation: source.orientation.clone(),
      angularVelocity: source.angularVelocity.clone(),
      commandedControls: {pitch:0,roll:0,yaw:0,fire:false,throttle:source.controls.throttle},
      alive:true,
    };
  }

  private advanceDisabled(jet: AircraftState, time: number) {
    const {position,orientation,velocity,angularVelocity,damage} = jet;
    const groundHeightM = this.floor(position.x,position.z);
    stepAircraft(jet,DT,{groundHeightM,weightOnWheels:false,dragAreaM2:0});
    this.mesh.position.copy(position);
    this.mesh.quaternion.copy(orientation);
    const values = condition(damage);
    const spin = aeroRatesToRotationVector(angularVelocity.x,angularVelocity.y,angularVelocity.z)
      .applyQuaternion(orientation);
    const impact = position.y - groundHeightM <= airframe(jet.airframe).geometry.lengthM
      && hullContact(jet,bodyAxes(orientation),this.floor);
    const broken = damage.integrity <= 0 || (!damage.subsystems["left-wing"] && !damage.subsystems["right-wing"]);
    this.sections.pose(jet.flcs);
    this.damageSkin(values,velocity,spin,broken);
    if (impact || broken) {
      this.disabled = undefined;
      this.lose({loss:impact ? "impact" : "breakup", integrity:damage.integrity, condition:values},velocity,spin);
      if (impact) this.impact(time);
    } else {
      this.reactions.length = 0;
    }
  }

  stale(aircraft: ViewerAircraft, mesh: Object3D, time: number, watching: boolean) {
    if (this.mesh !== mesh || time < this.lastTime || ((this.wreck || this.disabled) && !watching)) return true;
    if (!this.wreck && aircraft.alive) {
      for (const part of this.separated.keys()) if (!detached(part,aircraft.condition)) return true;
    }
    return false;
  }

  update(aircraft: ViewerAircraft, time: number, watching: boolean) {
    if (!this.wreck && !this.disabled) {
      const v = new Vector3().fromArray(aircraft.velocity ?? [0,0,0]);
      const [p,q,r] = aircraft.angularVelocity ?? [0,0,0];
      const spin = aeroRatesToRotationVector(p,q,r).applyQuaternion(this.mesh.quaternion);
      this.sections.pose(aircraft.surfaces);
      this.damageSkin(aircraft.condition,v,spin,aircraft.loss === "breakup");
      if (watching && aircraft.loss) {
        if (aircraft.loss === "disabled" && aircraft.disabled) {
          this.continueFlight(aircraft.disabled);
          this.reactions.length = 0;
        } else {
          this.lose(aircraft,v,spin);
          if (aircraft.loss === "impact") this.impact(time);
        }
      } else {
        // A live jet remains under the simulation's authority.
        this.reactions.length = 0;
      }
    }

    this.accumulator += Math.min(.25,Math.max(0,time - this.lastTime));
    this.lastTime = time;
    while (this.accumulator + 1e-12 >= DT) {
      this.accumulator -= DT;
      for (const piece of this.separated.values()) piece.step(DT);
      if (this.disabled) {
        this.advanceDisabled(this.disabled,time - this.accumulator);
      } else if (this.wreck) {
        this.wreck.step(DT);
        if (this.wreck.impacted && this.impactTime === undefined) {
          this.wreck.pose(this.mesh);
          this.impact(time - this.accumulator);
        }
      }
    }
    if (this.disabled) {
      this.mesh.position.copy(this.disabled.position);
      this.mesh.quaternion.copy(this.disabled.orientation);
    }
    this.wreck?.pose(this.mesh);
    for (const [name, piece] of this.separated) piece.pose(this.sections.parts.get(name)!);
  }

  dispose() {
    this.skin.visible = true;
    this.sections.dispose();
    this.separated.clear();
  }
}
