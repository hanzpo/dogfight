import { Box3, Mesh, Object3D, Quaternion, Vector3 } from "three";
import { airDensity, GRAVITY_MPS2 } from "../sim/atmosphere";
import { terrainHeight } from "../sim/terrain";

export type Floor = (x: number, z: number) => number;

interface Surface {
  vertices: Float32Array;
  offset: Vector3;
  lowest: number;
}

// A presentation-only rigid body. The last authoritative pose and rates
// are copied. Neither fragments nor the wreck write to the match.
export class Debris {
  readonly position: Vector3;
  readonly rotation: Quaternion;
  readonly velocity: Vector3;
  readonly spin: Vector3;
  private readonly surfaces: Surface[] = [];
  private readonly radius: number;
  private readonly inertia: number;
  private readonly crossSection: Vector3;
  private readonly contacts = Array.from({length:7},() => new Vector3());
  private readonly delta = new Quaternion();
  private readonly local = new Vector3();
  private quietTime = 0;
  private resting = false;
  impactSpeed = 0;
  impacted = false;

  constructor(
    origin: Object3D, surfaces: Object3D[], velocity: Vector3, spin: Vector3,
    readonly mass: number, private readonly floor: Floor = terrainHeight,
    private readonly centre = new Vector3(),
  ) {
    this.rotation = origin.quaternion.clone();
    const offset = centre.clone().applyQuaternion(this.rotation);
    this.position = origin.position.clone().add(offset);
    this.velocity = velocity.clone().add(spin.clone().cross(offset));
    this.spin = spin.clone();

    const bounds = new Box3();
    for (const section of surfaces) {
      const offset = origin === section ? new Vector3() : section.position.clone().sub(centre);
      for (const mesh of section.children) {
        if (!(mesh instanceof Mesh) || !mesh.visible) continue;
        // Freeze hinged surfaces at the separation angle for contact and
        // inertia. The other batches already use section coordinates.
        const geometry = mesh.matrixAutoUpdate ? mesh.geometry : mesh.geometry.clone().applyMatrix4(mesh.matrix);
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox.clone().translate(offset));
        // Fracture batches are unindexed, tightly packed XYZ. Reuse the
        // actual visible skin, including the now exposed torn edges.
        this.surfaces.push({vertices:geometry.getAttribute("position").array,offset,lowest:0});
      }
    }
    const size = bounds.getSize(new Vector3());
    this.radius = Math.hypot(...(["x","y","z"] as const).map(axis =>
      Math.max(Math.abs(bounds.min[axis]), Math.abs(bounds.max[axis]))));
    this.inertia = mass * Math.max(.05,size.lengthSq()/12);
    this.crossSection = new Vector3(size.y*size.z, size.x*size.z, size.x*size.y).multiplyScalar(.46);
  }

  pose(object: Object3D) {
    object.position.copy(this.centre).applyQuaternion(this.rotation).negate().add(this.position);
    object.quaternion.copy(this.rotation);
  }

  // A separation impulse acts at a shared world point. The other body
  // takes the opposite impulse there, conserving both momenta.
  impulseAt(impulse: Vector3, point: Vector3) {
    this.velocity.addScaledVector(impulse,1/this.mass);
    this.spin.addScaledVector(point.clone().sub(this.position).cross(impulse),1/this.inertia);
    this.resting = false;
    this.quietTime = 0;
  }

  // Rigid contact impulse at an offset. Use scalar rotational inertia for
  // detached pieces. Tangential friction cannot reverse the contact slip.
  private resist(arm: Vector3, direction: Vector3, limit: number, restitution = 0) {
    const torque = arm.clone().cross(direction);
    const speed = this.velocity.dot(direction) + this.spin.dot(torque);
    const inverseMass = 1/this.mass + torque.lengthSq()/this.inertia;
    const impulse = Math.max(0,Math.min(limit,-(1+restitution)*speed/inverseMass));
    this.velocity.addScaledVector(direction,impulse/this.mass);
    this.spin.addScaledVector(torque,impulse/this.inertia);
    return impulse;
  }

  // Minimum distance to a plane is attained at a triangle vertex. Only
  // scan the buffers close to the ground, once per pose, with no copies.
  private support(up: Vector3) {
    let min = Infinity;
    for (const surface of this.surfaces) {
      const {vertices:v,offset} = surface;
      let low = Infinity, index = 0;
      for (let i=0; i<v.length; i+=3) {
        const d = v[i]!*up.x + v[i+1]!*up.y + v[i+2]!*up.z;
        if (d < low) {
          low = d;
          index = i;
        }
      }
      surface.lowest = low + offset.dot(up);
      if (surface.lowest < min) {
        min = surface.lowest;
        this.contacts[0]!.fromArray(v,index).add(offset);
      }
    }
    return min;
  }

  // Keep the deepest contact and the extrema of its supporting face.
  // This bounds solver cost even for a broad, flat piece with many vertices.
  private contactPatch(up: Vector3, limit: number) {
    const points = this.contacts;
    for (let i=1; i<points.length; ++i) points[i]!.copy(points[0]!);
    for (const {vertices:v,offset,lowest} of this.surfaces) {
      if (lowest > limit) continue;
      const local = limit-offset.dot(up);
      for (let i=0; i<v.length; i+=3) {
        if (v[i]!*up.x + v[i+1]!*up.y + v[i+2]!*up.z > local) continue;
        const x = v[i]!+offset.x, y = v[i+1]!+offset.y, z = v[i+2]!+offset.z;
        if (x < points[1]!.x) points[1]!.set(x,y,z);
        if (x > points[2]!.x) points[2]!.set(x,y,z);
        if (y < points[3]!.y) points[3]!.set(x,y,z);
        if (y > points[4]!.y) points[4]!.set(x,y,z);
        if (z < points[5]!.z) points[5]!.set(x,y,z);
        if (z > points[6]!.z) points[6]!.set(x,y,z);
      }
    }
    let count = 0;
    for (const p of points) {
      let duplicate = false;
      for (let j=0; j<count; ++j) if (p.distanceToSquared(points[j]!) < 1e-6) duplicate = true;
      if (!duplicate) points[count++]!.copy(p);
    }
    for (let i=0; i<count; ++i) points[i]!.applyQuaternion(this.rotation);
    return count;
  }

  step(dt: number) {
    if (this.resting) return;
    this.velocity.y -= GRAVITY_MPS2 * dt;
    const speed = this.velocity.length();
    const local = this.local.copy(this.velocity).applyQuaternion(this.delta.copy(this.rotation).invert());
    local.set(Math.abs(local.x),Math.abs(local.y),Math.abs(local.z));
    // Dotting projected areas with unnormalised velocity gives area * speed.
    const drag = .5 * airDensity(this.position.y) * local.dot(this.crossSection) / this.mass;
    this.velocity.divideScalar(1 + drag*dt);
    this.position.addScaledVector(this.velocity,dt);
    const rate = this.spin.length();
    if (rate > 1e-9) {
      this.delta.setFromAxisAngle(this.local.copy(this.spin).divideScalar(rate),rate*dt);
      this.rotation.premultiply(this.delta).normalize();
      this.spin.multiplyScalar(Math.exp(-dt*(.06 + .18*drag)));
    }

    const ground = this.floor(this.position.x,this.position.z);
    if (this.position.y > ground + this.radius) return;
    const normal = floorNormal(this.floor,this.position);
    const up = this.local.copy(normal).applyQuaternion(this.delta.copy(this.rotation).invert());
    const support = this.support(up);
    const separation = (this.position.y-ground)*normal.y + support;
    if (separation > 0) {
      if (separation > .006) this.quietTime = 0;
      return;
    }
    if (!this.impacted) this.impactSpeed = collisionSpeed(this.velocity,normal);
    this.impacted = true;
    this.position.addScaledVector(normal,-separation);

    // Resolve all points on the resting face together. A single deepest
    // point alternates across a flat contact and rocks indefinitely.
    const count = this.contactPatch(up,support+.006);
    for (let pass=0; pass<4; pass++) {
      for (let i=0; i<count; i++) {
        const arm = this.contacts[i]!;
        const reaction = this.resist(arm,normal,Infinity,pass === 0 && speed > 3 ? .09 : 0);
        if (!reaction) continue;
        const slide = this.spin.clone().cross(arm).add(this.velocity).projectOnPlane(normal);
        if (slide.lengthSq() > 1e-10) this.resist(arm,slide.normalize().negate(),.65*reaction);
      }
    }
    // Crushing and sliding dissipate energy in addition to contact friction.
    this.velocity.multiplyScalar(Math.exp(-dt*(ground <= 0 ? 5 : .9)));
    this.spin.multiplyScalar(Math.exp(-dt*3.8));
    const twiceSpecificEnergy = this.velocity.lengthSq() + this.spin.lengthSq()*this.inertia/this.mass;
    this.quietTime = twiceSpecificEnergy < .04 ? this.quietTime + dt : 0;
    if (this.quietTime >= .45) {
      this.resting = true;
      this.spin.setScalar(0);
      this.velocity.setScalar(0);
    }
  }
}

export function floorNormal(floor: Floor, {x,z}: Vector3) {
  const dx = (floor(x+1,z)-floor(x-1,z))*.5;
  const dz = (floor(x,z+1)-floor(x,z-1))*.5;
  return new Vector3(-dx,1,-dz).normalize();
}

// In the cosmetic wreck model a glancing slide transfers less energy to
// the structure than the same speed straight into the surface.
export function collisionSpeed(velocity: Vector3, normal: Vector3) {
  const closing = Math.max(0,-velocity.dot(normal));
  const tangentialSq = Math.max(0,velocity.lengthSq() - velocity.dot(normal)**2);
  return Math.sqrt(closing**2 + .23*tangentialSq);
}
