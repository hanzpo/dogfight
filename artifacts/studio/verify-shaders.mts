import * as T from "three";
import { WebGLProgram } from "three/src/renderers/webgl/WebGLProgram.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { finishAircraft, finishDamage } from "../../src/viewer/finish";
import { DamageTrail } from "../../src/viewer/damage-trail";
import { CloudRenderer } from "../../src/viewer/clouds";
import { Exhaust } from "../../src/viewer/exhaust";
import { landscape } from "../../src/viewer/landscape";
import { pavement } from "../../src/viewer/airfield";

// Collect Three's expanded GLES sources. No DOM, frame loop, or GPU context.
const folder=mkdtempSync(join(tmpdir(),"flight-glsl-"));
const compiler=process.env.GLSLANG_VALIDATOR ?? "glslangValidator";
const gl={
  VERTEX_SHADER:"vert",FRAGMENT_SHADER:"frag",
  createProgram:()=>({}),createShader:(type:string)=>type,
  shaderSource(type:string,source:string){writeFileSync(join(folder,"flight."+type),source.replace(/\baverage\s*\(/g,"threeAverage("))},
  compileShader(){},attachShader(){},linkProgram(){},
};
const renderer={getContext:()=>gl,extensions:{has:()=>true}};
function check(name:string,mat:T.Material,opts={}){
 const shader=mat instanceof T.ShaderMaterial?mat:T.ShaderLib.standard;
 const p={
  precision:"highp", vertexShader:shader.vertexShader,fragmentShader:shader.fragmentShader,
  glslVersion:shader.glslVersion,shaderName:"Aircraft",shaderType:"Standard",uniforms:{},
  outputColorSpace:T.LinearSRGBColorSpace,toneMapping:T.NoToneMapping,logarithmicDepthBuffer:true,
  numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,
  numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,
  numClippingPlanes:0,numClipIntersection:0,defines:mat.defines??{},vertexColors:mat.vertexColors,
  ...opts
 };
 mat.onBeforeCompile(p,renderer);
 new WebGLProgram(renderer,name,p,{});
 try {
   execFileSync(compiler,["-l",join(folder,"flight.vert"),join(folder,"flight.frag")],{encoding:"utf8",env:{...process.env,DYLD_LIBRARY_PATH:process.env.GLSLANG_LIBS}});
   console.log("Linked",name)
 }catch(err){console.log(name,err.stdout);throw err}
}
try{
 const clouds=new CloudRenderer(renderer);
 for(const name of ["Airframe paint","Canopy","Nozzle titanium","Burnished grooves"]){
  const mat=new T.MeshStandardMaterial();
  mat.name=name;
  finishAircraft(mat,clouds.noise);
  const maps={map:true,mapUv:"uv",normalMap:true,normalMapTangentSpace:true,normalMapUv:"uv",roughnessMap:true,roughnessMapUv:"uv"};
  check(name,mat,maps);
  const copy=mat.clone();
  copy.vertexColors=true;
  if(name==="Airframe paint")finishDamage(mat,copy,new T.Vector4(0,0,0,.8))
  else {copy.onBeforeCompile=mat.onBeforeCompile; copy.customProgramCacheKey=mat.customProgramCacheKey}
  check(name+" damaged",copy,maps);
 }
 check("lining",new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}),{doubleSided:true});
 check("exhaust",new Exhaust(.6,clouds.noise,0).material);
 const ground=landscape(clouds.noise,pavement);
 check("airfield",ground.terrain);
 check("ground",landscape(clouds.noise).terrain);
 check("sea",ground.water);
 check("airframe trail",new DamageTrail(clouds.noise).material);
 check("clouds",clouds.material);
 check("composite",clouds.composite);
}finally{rmSync(folder,{recursive:true,force:true})}
