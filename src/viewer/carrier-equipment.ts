import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, smooth } from "../math";
import { CABLE_HEIGHT, REWIND_TIME, SHUTTLE_RETURN, launchToe, type CarrierState } from "../sim/carrier-gear";
import {
  BAR, DECK_OUTLINE, LANDING_ANGLE, LAUNCH_TRACKS, SHUTTLE_END, SHUTTLE_START, WIRE_Z,
  hookTip, landingX, wireEnds,
} from "../sim/carrier-layout";
import { deckApproach } from "../sim/carrier-start";
import type { CarrierDeck } from "../sim/carrier-motion";

const vertical = new T.Vector3(0,1,0);
const lensX = 40.3, lensZ = -92, lensY = 1.5;

// Combine the hardware by moving part. The rail centre and grab of the
// shoe are 3D, the surrounding flush panels and drains live on the map.
function block(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,angle=0) {
  const b = new T.BoxGeometry(w,h,d).rotateY(angle).translate(x,y,z);
  const rgb = new T.Color(colour);
  const attr = new T.BufferAttribute(new Float32Array(b.getAttribute("position").count*3),3);
  for (let i=0;i<attr.count;++i) attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
  return b.setAttribute("color",attr);
}

function hardware() {
  const metal = new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.56});
  const fixtures = [
    block(lensX,lensY,lensZ,4.6,.54,.22,0x30363b,LANDING_ANGLE),
    block(lensX,lensY,lensZ,.47,2.9,.28,0x20292e,LANDING_ANGLE),
    block(39.55,-.16,lensZ,2,.32,1.4,0x576371),
  ];
  const span = SHUTTLE_END-SHUTTLE_START;
  for (const x of LAUNCH_TRACKS) {
    const mid = SHUTTLE_START + span/2;
    fixtures.push(block(x,-.018,mid,.21,.06,span,0x191e23));
    for (const side of [-1,1]) fixtures.push(block(x+side*.15,.003,mid,.09,.024,span,0x939191));
  }
  for (const z of WIRE_Z) for (const p of wireEnds(z)) {
    fixtures.push(block(p.x,.037,p.z,.76,.085,.34,0x434549,LANDING_ANGLE));
    fixtures.push(block(p.x,.083,p.z,.32,.092,.19,0x7a7872,LANDING_ANGLE));
  }
  const shuttle = mergeGeometries([
    block(0,BAR.bed-.035,0,.22,.07,1.12,0x606569),
    block(0,.066,-.12,.33,.09,.12,0x464c4c),
    block(0,.061,.16,.34,.1,.19,0x898b87),
    block(0,.117,.19,.32,.026,.15,0xd09b44),
    block(0,.109,-.17,.33,.035,.15,0xabab9f),
  ]);
  const shuttles = LAUNCH_TRACKS.map((x,i) => {
    const mesh = new T.Mesh(shuttle,metal);
    mesh.name = "Shuttle"+(i+1);
    mesh.position.set(x,0,SHUTTLE_START);
    return mesh;
  });
  return {staticParts:new T.Mesh(mergeGeometries(fixtures),metal),shuttles};
}

function deckLights() {
  const points:number[] = [], colours:number[] = [];
  const lamp = (x:number,y:number,z:number,colour:number) => {
    points.push(x,y,z);
    colours.push(...new T.Color(colour).toArray());
  };
  let [x0,z0] = DECK_OUTLINE[DECK_OUTLINE.length-1]!;
  for (const [x,z] of DECK_OUTLINE) {
    const count = Math.max(1,Math.round(Math.hypot(x-x0,z-z0)/16));
    for (let i=0;i<count;i++) lamp(x0+(x-x0)*i/count,.09,z0+(z-z0)*i/count,0x53bffc);
    x0=x; z0=z;
  }
  for (let x=-18; x<9; x+=3) lamp(x,.115,-160.75,0x31f79b);
  for (let z=-154;z<=45;z+=12) {
    for (const side of [-1,1]) lamp(landingX(z)+13*side,.07,z,0xffebbb);
  }
  const guide = points.length/3;
  for (const offset of [-2,-1.25,-.6,.6,1.25,2]) {
    lamp(lensX+offset*Math.cos(LANDING_ANGLE),lensY,lensZ-.22-offset*Math.sin(LANDING_ANGLE),0x3bff9d);
  }
  const ball = points.length/3;
  lamp(lensX,lensY,lensZ-.22,0xffb222);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colours,3));
  const material = new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    uniforms:{offset:{value:0}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec4 light;
      uniform float offset;
      void main() {
        vec3 p = position;
        bool aid = gl_VertexID >= ${guide};
        bool ball = gl_VertexID == ${ball};
        if (ball) p.y += offset;
        vec4 view = modelViewMatrix*vec4(p,1.);
        float r = length(view.xyz);
        vec3 rgb = ball && offset < -1. ? vec3(1.,.022,.003) : color;
        float power = aid ? 4. : .98;
        float fade = aid ? 1. - smoothstep(1400.,2900.,r) : 1.-smoothstep(420.,1900.,r);
        light = vec4(rgb*power,fade);
        gl_PointSize = clamp((aid ? 5. : 2.4)+projectionMatrix[1][1]*84./max(1.,r),1.,16.);
        gl_Position = projectionMatrix*view;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec4 light;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 v=gl_PointCoord*2.-1.;
        float rr=dot(v,v);
        float lens=.85*(1.-smoothstep(.02,.23,rr))+.15*exp(-3.*rr);
        if (rr>1. || light.a<.01) discard;
        gl_FragColor=vec4(light.rgb,light.a*lens);
      }
    `,
  });
  return new T.Points(geometry,material);
}

/** Keep the round close-up silhouette. In the distance the wire can be
 * narrower than one sample, so rasterise a wider support and integrate
 * the actual cable width across the pixel. No extra render pass. */
function wires() {
  const radius = .035;
  const height = {value:1};
  const viewport = new T.Vector4();
  const material = new T.MeshStandardMaterial({
    color:0x222425,roughness:.53,metalness:.28,transparent:true,depthWrite:false,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms["screenHeight"] = height;
    const varying = "varying vec2 wireWidth;\n";
    shader.vertexShader = varying + "uniform float screenHeight;\n" + shader.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      mat4 segment = modelViewMatrix * instanceMatrix;
      vec3 centre = (segment * vec4(0.,position.y,0.,1.)).xyz;
      vec3 edge = cross(segment[1].xyz,centre);
      edge *= inversesqrt(max(1.e-9,dot(edge,edge)));
      float px = projectionMatrix[1][1]*.5*screenHeight;
      float pad = .78*max(0.,-centre.z)/px;
      float side = dot(mvPosition.xyz-centre,edge)/${radius};
      gl_Position += projectionMatrix*vec4(edge*side*pad,0.);
      wireWidth = vec2(side*(${radius}+pad),${radius})*px;
    `);
    shader.fragmentShader = varying + shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec2 limits = abs(wireWidth)*gl_FragCoord.w;
      float d = limits.x, r = limits.y;
      diffuseColor.a *= clamp(.5+r-d,0.,1.) - clamp(.5-r-d,0.,1.);
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => "kestrel-wire";
  const lines = new T.InstancedMesh(new T.CylinderGeometry(radius,radius,1,8),material,2*WIRE_Z.length);
  lines.onBeforeRender = renderer => {height.value = renderer.getCurrentViewport(viewport).w;};
  lines.boundingSphere = new T.Sphere(new T.Vector3(0,0,-58),155);
  return lines;
}

export class DeckEquipment extends T.Group {
  private readonly frame = hardware();
  private atRest = false;
  private readonly lights = deckLights();
  private readonly lines = wires();
  private readonly pin = new T.Object3D();
  private readonly delta = new T.Vector3();

  constructor() {
    super();
    this.add(this.frame.staticParts,...this.frame.shuttles,this.lines,this.lights);
  }

  update(ops:CarrierState, deck:CarrierDeck, jet?:T.Object3D) {
    const local = jet && deck.local(jet.position);
    if (local) {
      const {remaining,high} = deckApproach(local);
      this.lights.material.uniforms["offset"]!.value = clamp(high*115/Math.max(100,remaining),-1.23,1.23);
    }
    const span = SHUTTLE_END-SHUTTLE_START;
    this.frame.shuttles.forEach((mesh,i) => {
      let stroke = 0;
      if (ops.shuttle?.track === i) {
        stroke = ops.shuttle.travel;
        if (jet && ops.shuttle.release !== undefined) {
          stroke = clamp(launchToe(deck,jet.position,jet.quaternion).z-SHUTTLE_START,0,span);
        }
      } else if (ops.reset?.track === i) {
        stroke = span*(1-smooth((ops.time-ops.reset.time-.7)/(SHUTTLE_RETURN-.7)));
      }
      mesh.position.z = SHUTTLE_START+stroke;
    });

    // Sample the presented pose, including interpolation between simulation
    // steps. Both cable legs meet the very same shoe seen on the aircraft.
    let held:T.Vector3 | undefined;
    if (ops.cable && jet) {
      const tip = hookTip(ops.hookAngle);
      held = deck.local(new T.Vector3(0,tip.y,tip.z).applyQuaternion(jet.quaternion).add(jet.position));
    }
    // At rest the lines are fixed in deck coordinates. Rebuild once
    // more after a rewind, or after seeking into a different flight.
    if (!ops.cable && !ops.rewind && this.atRest) return;
    this.atRest = !ops.cable && !ops.rewind;
    WIRE_Z.forEach((z,i) => {
      const turn = new T.Vector3(landingX(z),CABLE_HEIGHT,z);
      if (ops.cable?.wire === i && held) turn.copy(held);
      else if (ops.rewind?.wire === i) turn.lerp(ops.rewind.tip,1-smooth((ops.time-ops.rewind.time)/REWIND_TIME));
      wireEnds(z).forEach((anchor,j) => {
        const {pin,delta} = this;
        pin.position.set(anchor.x,CABLE_HEIGHT,anchor.z);
        delta.subVectors(turn,pin.position);
        pin.position.addScaledVector(delta,.5);
        pin.scale.y = delta.length();
        pin.quaternion.setFromUnitVectors(vertical,delta.normalize());
        pin.updateMatrix();
        this.lines.setMatrixAt(2*i+j,pin.matrix);
      });
    });
    this.lines.instanceMatrix.needsUpdate = true;
  }
}
