import * as T from "three";
import { groundAt } from "../sim/airfield";
import { SUN_DIRECTION } from "./clouds";

// A point anywhere along the same sun ray must hit the same texel. Shear
// the airframe onto a horizontal plane through its centre, then apply the
// very same projection to each ground fragment, including on sloped terrain.
export const SHADOW_SPAN = 36;
const SIZE = 512;
const REACH = 160;

export function sunProjection() {
  const {x,y,z} = SUN_DIRECTION;
  const scale = 2 / SHADOW_SPAN;
  return new T.Matrix4().set(
    scale, -scale*x/y, 0, 0,
    0, -scale*z/y, scale, 0,
    0, -scale, 0, 0,
    0, 0, 0, 1,
  );
}

export const shadowLight = `
  uniform vec4 caster;
  uniform sampler2D silhouette;

  float sunlightAt(vec3 point) {
    if (caster.w <= 0.) return 1.;
    vec3 d = point - caster.xyz;
    vec2 uv = (d.xz - d.y * (sun.xz / sun.y)) / ${SHADOW_SPAN}. + .5;
    if (any(greaterThan(abs(uv - .5), vec2(.499)))) return 1.;

    // The angular width of the sun softens the outline with altitude.
    // Use the mip chain to keep the footprint bounded even far from land.
    float radius = max(.058, -d.y * .006);
    float level = log2(radius * ${SIZE}. / ${SHADOW_SPAN}.);
    vec2 offset = vec2(.62, .32) * radius / ${SHADOW_SPAN}.;
    float cover = textureLod(silhouette, uv, level).r * .4;
    cover += textureLod(silhouette, uv + offset, level).r * .15;
    cover += textureLod(silhouette, uv - offset, level).r * .15;
    cover += textureLod(silhouette, uv + vec2(-offset.y, offset.x), level).r * .15;
    cover += textureLod(silhouette, uv - vec2(-offset.y, offset.x), level).r * .15;
    return 1. - .91 * caster.w * cover;
  }
`;

// The first surface seen from the sun, in the same local projection
// as the runway silhouette. Pair adjacent filter weights so the GPU's
// linear depth comparisons evaluate a 5x5 kernel in nine reads.
export const selfLight = `
  uniform highp sampler2DShadow airDepth;
  uniform vec4 nearJet;
  varying vec3 sunCoords;
  vec3 filterWeights(float t) {
    return vec3(3.-2.*t,4.,1.+2.*t);
  }
  vec3 tapPosition(float t, vec3 weight) {
    return vec3(-2.+(2.-t)/weight.x,.5,2.+t/weight.z) - t;
  }
  float localLight() {
    vec3 slope = cross(dFdx(sunCoords),dFdy(sunCoords));
    // A back-facing receiver gets no direct illumination. Fade the
    // comparison at grazing incidence to protect smooth bevel normals.
    if (nearJet.w <= .0 || slope.z >= 0. || any(greaterThan(abs(sunCoords - .5), vec3(.493)))) return 1.;
    float fade = smoothstep(.01,.15,-slope.z / max(1.e-12,length(slope)));
    vec2 gradient = slope.xy / (max(1.e-12, -slope.z) * ${SIZE}.);
    float bias = abs(gradient.x) + abs(gradient.y);
    vec2 f = fract(sunCoords.xy * ${SIZE}. - .5);
    vec3 u = filterWeights(f.x), v = filterWeights(f.y);
    vec3 x = tapPosition(f.x,u), y = tapPosition(f.y,v);
    float light = 0.;
    for (int j=0; j<3; j++) {
      for (int i=0; i<3; i++) {
        vec2 tap = vec2(x[i],y[j]);
        float dz = dot(gradient,tap) - bias;
        light += u[i]*v[j] * texture(airDepth,sunCoords + vec3(tap / ${SIZE}., dz));
      }
    }
    return mix(1., light / 64., fade * nearJet.w);
  }
`;

// Only copy a pose when a change could move a vertex by a fraction of a
// texel. Straight taxi motion moves the receiver coordinates, not the mask.
function poseChanged(a: T.Matrix4, b: T.Matrix4, tyre: boolean) {
  for (let i=0; i<15; i++) {
    // A rotating tyre keeps its outline. Its local X axis tracks steering
    // and tilt independently of the wheel's spin in the YZ plane.
    if (tyre && i >= 4 && i < 12) continue;
    if (Math.abs(a.elements[i]! - b.elements[i]!) > (i < 12 ? .0007 : .008)) return true;
  }
  return false;
}

/** One local projection for near surface shading and the ground silhouette.
 * The proxies borrow geometry. The aircraft keeps its own parent, material
 * and visibility even in cockpit view. */
export class AircraftShadow {
  readonly nearJet = new T.Vector4(0,0,0,0);
  readonly depth = new T.DepthTexture(SIZE, SIZE, T.UnsignedIntType);
  private readonly target = new T.WebGLRenderTarget(SIZE, SIZE, {
    format:T.RedFormat, depthTexture:this.depth, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter,
  });
  private readonly solid = new T.MeshBasicMaterial({
    color:0xffffff, side:T.DoubleSide, toneMapped:false,
  });
  // Let light through the glazing. Keep the canopy in the runway outline.
  private readonly glass = new T.MeshBasicMaterial({
    color:0xffffff, side:T.DoubleSide, depthWrite:false, depthTest:false, toneMapped:false,
  });
  private readonly scene = new T.Scene();
  private readonly camera = new T.OrthographicCamera();
  private readonly parts: T.Mesh[] = [];
  private readonly relative = new T.Matrix4();
  private readonly origin = new T.Vector4(0,0,0,0);
  private dirty = true;

  constructor(private readonly ground?: T.ShaderMaterial) {
    this.depth.compareFunction = T.LessEqualCompare;
    // WebGL validates sampler2DShadow even when no receiver is in range.
    // The first material can be drawn before this target is rendered.
    this.depth.needsUpdate = true;
    this.depth.minFilter = this.depth.magFilter = T.LinearFilter;
    this.camera.projectionMatrix.copy(sunProjection());
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.scene.background = new T.Color(0);
    this.scene.matrixWorldAutoUpdate = false;
    if (!ground) {
      this.target.texture.generateMipmaps = false;
      this.target.texture.minFilter = T.LinearFilter;
      return;
    }
    ground.uniforms["caster"] = {value:this.origin};
    ground.uniforms["silhouette"] = {value:this.target.texture};
  }

  invalidate() { this.dirty = true; }

  update(renderer: T.WebGLRenderer, jet?: T.Object3D, eye?: T.Vector3) {
    this.origin.w = this.nearJet.w = 0;
    if (!jet) return;
    const {x,y,z} = jet.position;
    if (eye && jet.visible) {
      const range = eye.distanceTo(jet.position);
      this.nearJet.set(x,y,z,1 - T.MathUtils.smoothstep(range,66,125));
    }
    if (this.ground) {
      const height = y - groundAt(x,z);
      this.origin.set(x,y,z,1 - T.MathUtils.smoothstep(height,60,REACH));
    }
    if (!this.origin.w && !this.nearJet.w) return;

    let count = 0;
    jet.updateWorldMatrix(true,true);
    // A cockpit camera hides the root mesh from the viewer. It can still
    // cast a ground shadow, with the same gear and damage state.
    const include = (node: T.Object3D) => {
      if (!(node instanceof T.Mesh)) return;
      const surface = node.material.transparent ? this.glass : this.solid;
      let proxy = this.parts[count++];
      if (!proxy) {
        proxy = new T.Mesh(node.geometry,this.solid);
        this.parts.push(proxy);
        this.scene.add(proxy);
        this.dirty = true;
      }
      proxy.morphTargetInfluences = node.morphTargetInfluences;
      const m = this.relative.copy(node.matrixWorld).elements;
      m[12] -= x;
      m[13] -= y;
      m[14] -= z;
      if (!proxy.visible || proxy.material !== surface || proxy.geometry !== node.geometry || poseChanged(proxy.matrixWorld,this.relative,node.name === "tyre")) {
        this.dirty = true;
        proxy.material = surface;
        proxy.geometry = node.geometry;
        proxy.visible = true;
        proxy.matrixWorld.copy(this.relative);
      }
    };
    include(jet);
    for (const child of jet.children) child.traverseVisible(include);
    for (let i=count; i<this.parts.length && this.parts[i]!.visible; i++) {
      this.parts[i]!.visible = false;
      this.dirty = true;
    }
    if (!this.dirty) return;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene,this.camera);
      this.dirty = false;
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  dispose() {
    this.scene.clear();
    this.parts.length = 0;
    this.solid.dispose();
    this.glass.dispose();
    this.depth.dispose();
    this.target.dispose();
  }
}
