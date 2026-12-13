import * as T from "three";
import { radians, smooth } from "../math";
import type { CarrierState } from "../sim/carrier-gear";
import { DECK_BOUNDS, LAUNCH_TRACKS } from "../sim/carrier-layout";

// Six two-metre castings share a hinge along the forward edge of
// the 12 × 4 m shield painted in the deck atlas.
const HINGE_Z = 31.5;
const FOOT = {aft:3.45, height:-.1};
const ARM = 1.62;
const RAM = 1.33;

/** Intersect the two fixed-length links in the plate's side elevation.
 * The knee folds into the recess on the lower branch of the solution. */
function linkage(travel:number) {
  const angle = radians(52)*smooth(travel);
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const aft = 2.04*ca+.265*sa, height = 2.04*sa-.265*ca;
  const dy = height-FOOT.height, dz = aft-FOOT.aft;
  const distance = Math.hypot(dy,dz);
  const along = (ARM*ARM-RAM*RAM+distance*distance)/(2*distance);
  const across = Math.sqrt(ARM*ARM-along*along);
  const knee = {
    aft:FOOT.aft+(along*dz-across*dy)/distance,
    height:FOOT.height+(along*dy+across*dz)/distance,
  };
  return {
    angle, knee, armAngle:Math.atan2(knee.height-FOOT.height,knee.aft-FOOT.aft),
    ramAngle:Math.atan2(height-knee.height,aft-knee.aft),
  };
}

function sections(scene:T.Object3D, name:string) {
  const part = scene.getObjectByName(name);
  if (!(part instanceof T.Mesh)) throw new Error("Missing Kestrel part " + name);
  part.removeFromParent();
  const instances = new T.InstancedMesh(part.geometry,part.material,6);
  instances.name = name;
  for (let i=0;i<6;++i) instances.setMatrixAt(i,new T.Matrix4().makeTranslation(2*i-5,0,0));
  return instances;
}

export class Deflector extends T.Group {
  readonly plate:T.InstancedMesh;
  private readonly lower:T.InstancedMesh;
  private readonly upper:T.InstancedMesh;

  constructor(scene:T.Object3D, paint:T.Texture) {
    super();
    this.plate = sections(scene,"Deflector");
    // Sample the same strip of deck paint in the closed pose. A raised
    // panel then carries its scorch marks with it. Keep the ribbed back,
    // pin bosses and hazard stripes in their vertex-painted enamel.
    const pivot = this.position;
    const {port,starboard,stern,bow} = DECK_BOUNDS;
    const material = (this.plate.material as T.MeshStandardMaterial).clone();
    this.plate.material = material;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms,{pivot:{value:pivot},paint:{value:paint}});
      const coords = "varying vec3 panelUV;\n";
      shader.vertexShader = coords + "uniform vec3 pivot;\n" + shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec3 flatPoint = pivot + (instanceMatrix*vec4(position,1.)).xyz;
        panelUV = vec3((${port}. - flatPoint.x)/${port-starboard}.,(flatPoint.z + ${-stern}.)/${bow-stern}.,
          position.y > -.001 && normal.y > .99 ? 1. : 0.);
      `);
      shader.fragmentShader = coords + "uniform sampler2D paint;\n" + shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        if (panelUV.z>.5) diffuseColor.rgb = texture2D(paint,panelUV.xy).rgb;
      `);
    };
    material.customProgramCacheKey = () => "kestrel-panel";
    this.lower = sections(scene,"DeflectorArm");
    this.upper = sections(scene,"DeflectorRam");
    this.lower.position.set(0,FOOT.height,-FOOT.aft);
    this.add(this.plate,this.lower,this.upper);
    this.visible = false;
  }

  update(ops:CarrierState) {
    const track = ops.shuttle?.track ?? ops.barTrack;
    this.visible = track !== undefined && ops.bar > .01;
    if (track === undefined || !this.visible) return;
    this.position.set(LAUNCH_TRACKS[track]!,0,HINGE_Z);
    const {angle,knee,armAngle,ramAngle} = linkage(ops.bar);
    this.plate.rotation.x = angle;
    this.lower.rotation.x = armAngle;
    this.upper.position.set(0,knee.height,-knee.aft);
    this.upper.rotation.x = ramAngle;
  }
}
