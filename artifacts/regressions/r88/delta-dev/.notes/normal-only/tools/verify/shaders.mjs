// Run with npm run verify:shaders. Requires glslangValidator on PATH.
// Three expands its own includes, lighting loops and GLSL ES preamble into
// a source sink. The offline compiler then compiles and links each pair.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as T from "three";
import { WebGLProgram } from "three/src/renderers/webgl/WebGLProgram.js";
import { finishAircraft, finishDamage } from "../../src/viewer/finish.ts";
import { CloudRenderer } from "../../src/viewer/clouds.ts";
import { DamageTrail } from "../../src/viewer/damage-trail.ts";
import { Exhaust } from "../../src/viewer/exhaust.ts";
import { skyMaterial } from "../../src/viewer/sky.ts";
import { landscape } from "../../src/viewer/landscape.ts";
import { runwayMaps } from "../../src/viewer/runway-paint.ts";
import { fieldLights } from "../../src/viewer/field-lights.ts";

const compiler = process.env.GLSLANG_VALIDATOR ?? "glslangValidator";
const folder = mkdtempSync(join(tmpdir(), "dogfight-glsl-"));
const vert = join(folder, "flight.vert");
const frag = join(folder, "flight.frag");
const sources = {
  VERTEX_SHADER: vert,
  FRAGMENT_SHADER: frag,
  createProgram: () => ({}),
  createShader: path => path,
  shaderSource(path, source) {
    // glslang reserves "average" for a built-in. Three uses that identifier
    // for a private vec3 helper. Alpha-rename the helper in compiler input.
    writeFileSync(path, source.replace(/\baverage\s*\(/g, "threeAverage("));
  },
  compileShader() {},
  attachShader() {},
  linkProgram() {},
};
const renderer = { getContext: () => sources, extensions: { has: () => true } };

function check(name, material, options = {}) {
  const shader = material.isShaderMaterial ? material : T.ShaderLib.standard;
  const parameters = {
    precision: "highp",
    vertexShader: shader.vertexShader,
    fragmentShader: shader.fragmentShader,
    glslVersion: shader.glslVersion,
    shaderName: "Aircraft",
    shaderType: material.type,
    uniforms: {},
    outputColorSpace: T.LinearSRGBColorSpace,
    toneMapping: T.NoToneMapping,
    logarithmicDepthBuffer: true,
    numDirLights: 1, numHemiLights: 1, numSpotLights: 0, numSpotLightMaps: 0,
    numRectAreaLights: 0, numPointLights: 0, numDirLightShadows: 0,
    numSpotLightShadowsWithMaps: 0, numSpotLightShadows: 0, numPointLightShadows: 0,
    numClippingPlanes: 0, numClipIntersection: 0,
    defines: material.defines ?? {},
    vertexColors: material.vertexColors,
    ...options,
  };
  material.onBeforeCompile(parameters, renderer);
  new WebGLProgram(renderer, name, parameters, {});
  try {
    execFileSync(compiler, ["-l", vert, frag], { encoding: "utf8", stdio: "pipe" });
    console.log("Linked  " + name);
  } catch (error) {
    console.error(name, error.stdout);
    throw error;
  }
}

try {
  const clouds = new CloudRenderer(renderer);
  const paint = runwayMaps();
  const ground = landscape(clouds.weather, paint);
  const maps = {
    map: true, mapUv: "uv", normalMap: true, normalMapTangentSpace: true,
    normalMapUv: "uv", roughnessMap: true, roughnessMapUv: "uv",
  };
  for (const name of ["Airframe paint", "Canopy", "Nozzle titanium", "Burnished grooves", "Canopy seal"]) {
    const material = new T.MeshStandardMaterial({name});
    finishAircraft(material, clouds, ground.shadow);
    check(name, material, { ...maps, vertexColors:true, vertexAlphas:true });
    if (name === "Airframe paint") check(name + " panel", material, maps);
    const copy = material.clone();
    copy.vertexColors = true;
    finishDamage(material, copy, new T.Vector4(0,0,0,.8));
    check(name + " damaged", copy, maps);
  }
  check("Torn edges", new T.MeshStandardMaterial({vertexColors:true}), { doubleSided:true });
  check("Exhaust", new Exhaust(.6, clouds.noise, 0).material);
  check("Aircraft trail", new DamageTrail(clouds.noise).material);
  check("Airfield", ground.terrain);
  check("Runway lights", fieldLights().material);
  check("Ground", landscape(clouds.weather).terrain);
  check("Sea", ground.water);
  check("Sky", skyMaterial());
  check("Clouds", clouds.material);
  check("Landscape enlargement", clouds.enlarge);
  check("Runway enlargement", new CloudRenderer(renderer, paint).enlarge);
  check("Cloud composite", clouds.composite, {toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace});
} finally {
  rmSync(folder, {recursive:true, force:true});
}
