import * as T from "three";
import { DECK_BOUNDS, DECK_OUTLINE } from "../sim/carrier-layout";
import { shadowLight } from "./aircraft-shadow";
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

/** Shear the actual superstructure along the sun onto the deck. Clip off
 * the hull below it. One local mask follows the ship without re-rendering
 * when the position changes, including during a paused camera orbit. */
export class DeckShade {
  private readonly mask = new T.WebGLRenderTarget(512,512,{
    format:T.RedFormat,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
  });
  private readonly scene = new T.Scene();
  private readonly camera = new T.OrthographicCamera();
  private readonly silhouette = new T.MeshBasicMaterial({color:0xffffff,toneMapped:false,side:T.DoubleSide});
  private readonly last = new T.Vector3();
  private readonly light = new T.Vector3();
  private ready = {value:false};

  constructor() {
    this.scene.overrideMaterial = this.silhouette;
    this.scene.background = new T.Color(0);
  }

  occluder(ship:T.Object3D) {
    this.scene.add(ship.clone());
    this.ready.value = false;
  }

  update(renderer:T.WebGLRenderer, inverse:T.Quaternion) {
    if (!this.scene.children.length) return;
    this.light.copy(SUN_DIRECTION).applyQuaternion(inverse);
    if (this.ready.value && this.last.distanceToSquared(this.light) < 2e-5) return;
    this.last.copy(this.light);
    const {x,y,z} = this.light;
    const s = 1/59;
    this.camera.projectionMatrix.set(
      s,-s*x/y,0,27*s,
      0,-s*z/y,s,56*s,
      0,-.04,0,1.006,
      0,0,0,1,
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.mask);
      renderer.render(this.scene,this.camera);
      this.ready.value = true;
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  surface(terrain:T.ShaderMaterial) {
    const deck = new T.MeshStandardMaterial({color:0x545657,roughness:.84,metalness:.075});
    deck.onBeforeCompile = shader => {
      const {caster,silhouette,sun,grain} = terrain.uniforms;
      Object.assign(shader.uniforms,{caster,silhouette,sun,grain,deckMask:{value:this.mask.texture},hasMask:this.ready});
      const coords = "varying vec3 deckPoint; varying vec3 landPoint;\n";
      shader.vertexShader = coords + shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        deckPoint = position;
        landPoint = (modelMatrix * vec4(position,1.)).xyz;
      `);
      shader.fragmentShader = coords + `
        uniform vec3 sun;
        uniform sampler2D grain;
        uniform sampler2D deckMask;
        uniform bool hasMask;
        ${shadowLight}
      ` + shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        vec2 grit = texture2D(grain, deckPoint.xz / vec2(11.2,18.)).xy - .5;
        diffuseColor.rgb *= 1. + .19*grit.x;
        roughnessFactor = clamp(roughnessFactor + .24*grit.y, .4, 1.);
      `).replace("#include <opaque_fragment>",`
        vec2 st = (deckPoint.xz+vec2(27.,56.))/118. + .5;
        float cover = 0.;
        if (hasMask && all(lessThan(abs(st-.5),vec2(.5)))) cover = texture2D(deckMask,st).r;
        float light = min(1.-.9*cover, sunlightAt(landPoint));
        outgoingLight -= (1.-light)*(reflectedLight.directDiffuse+reflectedLight.directSpecular);
        outgoingLight *= .73+.27*light;
        #include <opaque_fragment>
      `);
    };
    deck.customProgramCacheKey = () => "kestrel-deck";
    return new T.Mesh(deckGeometry(),deck);
  }

  dispose() {
    this.scene.clear();
    this.silhouette.dispose();
    this.mask.dispose();
  }
}
