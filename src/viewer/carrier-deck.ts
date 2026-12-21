import * as T from "three";
import { DECK_BOUNDS, DECK_OUTLINE } from "../sim/carrier-layout";
import type { Deflector } from "./carrier-deflector";
import { KIND } from "./wgsl/index";
import { SUN_DIRECTION } from "./weather";

/** Same non-convex boundary as the wheel solver. Looking down from +Y,
 * the painted plan has port on the left and the bow at the top. */
export function deckGeometry() {
  const positions:number[] = [], uv:number[] = [];
  const {port,starboard,bow,stern} = DECK_BOUNDS;
  const ring = DECK_OUTLINE.map(([x,z]) => {
    positions.push(x,0,z);
    uv.push((port-x)/(port-starboard),(z-stern)/(bow-stern));
    return new T.Vector2(x,z);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(T.ShapeUtils.triangulateShape(ring,[]).flat().reverse());
  geometry.computeVertexNormals();
  return geometry;
}

/** The flight deck. The engine's shadows fall on it, and the open
 * jet blast deflector shades the channel behind it. */
export class DeckShade {
  private readonly light = new T.Vector3();
  private readonly panel = new T.Vector4(0,0,0,0);
  private readonly values = new Float32Array(4);

  update(inverse:T.Quaternion, shield?:Deflector) {
    this.light.copy(SUN_DIRECTION).applyQuaternion(inverse);
    if (shield?.visible) {
      const angle = shield.plate.rotation.x;
      const drop = 4*Math.sin(angle)/this.light.y;
      this.panel.set(shield.position.x,shield.position.z,
        -this.light.x*drop,-4*Math.cos(angle)-this.light.z*drop);
    } else this.panel.set(0,0,0,0);
  }

  surface() {
    const deck = new T.MeshStandardMaterial({color:0x545657,roughness:.84,metalness:.075});
    const {panel,values} = this;
    deck.userData["rho"] = {
      kind:KIND.deck,
      get values() {
        values.set([panel.x,panel.y,panel.z,panel.w]);
        return values;
      },
    };
    return new T.Mesh(deckGeometry(),deck);
  }
}
