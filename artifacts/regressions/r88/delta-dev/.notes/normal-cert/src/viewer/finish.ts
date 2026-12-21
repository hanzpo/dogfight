import * as THREE from "three";
import type { CloudRenderer } from "./clouds";
import { type AircraftShadow, SHADOW_SPAN, selfLight } from "./aircraft-shadow";
import { airLight } from "./sky";
import { SUN_DIRECTION, weatherLayers } from "./weather";

const weather = `
  uniform vec3 lightDir;
  uniform vec2 windOffset;
  varying float sunlight;
  ${weatherLayers}
`;

// The volume already stores transmittance along the sun ray. Below a
// layer, intersect its base exactly as for the landscape's shadow map.
const directLight = `
  ${weather}
  uniform vec4 nearJet;
  varying vec3 sunCoords;
  float sunAt(vec3 p, vec3 layer, bool upper) {
    if (p.y >= layer.y) return 1.;
    vec2 crossing = p.xz - windOffset + (lightDir.xz / lightDir.y) * max(0., layer.x - p.y);
    float level = (p.y - layer.x) / (layer.y - layer.x);
    return weatherAt(vec3(crossing / layer.z, level), upper, 0.).y;
  }
`;

// A polished canopy resolves broad cloud banks. Two filtered samples
// along the reflected ray in each deck keep this independent of a second
// scene render. The painted surfaces have much wider, diffuse highlights.
const canopyLight = `
  vec3 reflectDeck(vec3 colour, vec3 ray, vec3 deck, bool upper) {
    float vertical = abs(ray.y) < .0001 ? .0001 : ray.y;
    vec2 hits = (deck.xy - cameraPosition.y) / vertical;
    float nearM = max(0., min(hits.x,hits.y));
    float farM = min(26000., max(hits.x,hits.y));
    if (farM <= nearM) return colour;
    for (int i=0; i<2; i++) {
      float distanceM = mix(farM,nearM,.3 + float(i)*.4);
      vec3 p = cameraPosition + ray * distanceM;
      float level = (p.y - deck.x) / (deck.y - deck.x);
      float lod = clamp(distanceM * .00022, .2, 2.);
      vec2 mass = weatherAt(vec3((p.xz - windOffset) / deck.z,level), upper,lod);
      vec3 tint = vec3(.13,.18,.25) + vec3(1.04,.98,.93) * mass.y * mass.y;
      float opacity = smoothstep(.035,.44,mass.x) * (1. - smoothstep(9000.,26000.,distanceM));
      colour = mix(colour,tint,opacity * min(1., (farM-nearM) * .002));
    }
    return colour;
  }
`;

export function finishAircraft(
  material: THREE.MeshStandardMaterial,
  sky: Pick<CloudRenderer,"weather"|"noise"|"windOffset">,
  shadow: AircraftShadow,
) {
  const glass = /^canopy/i.test(material.name) && !/seal/i.test(material.name);
  const paint = /airframe paint/i.test(material.name);
  const metal = /titanium|steel|nozzle|^exhaust/i.test(material.name);
  const liner = /recess|interior|burnished|ceramic/i.test(material.name);
  if (glass) {
    // Composite clouds against the glass surface, even where the sky is visible through it.
    material.depthWrite = true;
    material.side = THREE.FrontSide;
  }
  const kind = glass ? "GLASS" : paint ? "PAINT" : liner ? "LINER" : metal ? "METAL" : "PLAIN";
  material.customProgramCacheKey = () => "finish-" + kind;
  material.onBeforeCompile = (shader) => {
    shader.uniforms["skyNoise"] = { value: sky.noise };
    shader.uniforms["weather"] = { value: sky.weather };
    shader.uniforms["windOffset"] = { value: sky.windOffset };
    shader.uniforms["airDepth"] = { value: shadow.depth };
    shader.uniforms["nearJet"] = { value: shadow.nearJet };
    shader.uniforms["lightDir"] = { value: SUN_DIRECTION };
    shader.vertexShader = `
      ${directLight}
      ${liner ? "varying float wall;" : ""}
      varying vec3 surfacePoint;
      #ifdef FINISH_SPLIT
        attribute vec3 skinPoint;
      #endif
      #ifdef FINISH_DAMAGE
        varying vec3 sectionPoint;
      #endif
    ` + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vec3 point = (modelMatrix * vec4(transformed,1.)).xyz;
      vec3 delta = point - nearJet.xyz;
      sunCoords = vec3(delta.xz - delta.y * lightDir.xz / lightDir.y, -delta.y - .012) / ${SHADOW_SPAN}. + .5;
      sunlight = sunAt(point, low, false) * sunAt(point, high, true);
      ${liner ? "wall = 1. - abs(normal.z);" : ""}
      #ifdef FINISH_SPLIT
        surfacePoint = skinPoint;
      #else
        surfacePoint = position;
      #endif
      #ifdef FINISH_DAMAGE
        sectionPoint = position;
      #endif
    `);
    shader.fragmentShader = `
      #define FINISH_${kind}
      uniform highp sampler3D skyNoise;
      ${weather}
      ${airLight}
      ${selfLight}
      ${glass ? canopyLight : ""}
      ${liner ? "varying float wall;" : ""}
      varying vec3 surfacePoint;
    ` + shader.fragmentShader.replace("#include <roughnessmap_fragment>", `
      #include <roughnessmap_fragment>
      #ifdef FINISH_GLASS
        diffuseColor.rgb *= vec3(.43,.51,.59);
      #elif defined(FINISH_LINER)
        roughnessFactor = .81;
      #elif defined(FINISH_PAINT) || defined(FINISH_METAL)
        float grain = texture(skyNoise, surfacePoint * vec3(.84, 1.6, .105)).r - .48;
        roughnessFactor = clamp(roughnessFactor + grain * .31, .25, .72);
        #ifdef FINISH_METAL
          float bands = surfacePoint.z * 64.;
          float width = fwidth(bands);
          float brushing = sin(bands) * .045 * (1. - smoothstep(1.,3.1,width))
                         + sin(bands * 3.7) * .023 * (1. - smoothstep(.27,.84,width));
          float stain = smoothstep(-.34,.21, grain + sin(bands * .25) * .2 * (1. - smoothstep(4.,12.,width)));
          diffuseColor.rgb *= mix(vec3(.67,.79,.97),vec3(1.05,.91,.77),stain) + brushing;
          roughnessFactor += .13 * stain;
        #else
          diffuseColor.rgb *= 1. + grain * .095;
        #endif
      #endif
    `).replace("#include <metalnessmap_fragment>", `
      #include <metalnessmap_fragment>
      #ifdef FINISH_DAMAGE
        // A scar sits on the skin in section space. The rim exposes metal,
        // with soot spreading back from the opening along the airflow.
        vec3 cut = sectionPoint - damageSite.xyz;
        float damage = damageSite.w;
        float scale = .16 + .71 * sqrt(damage);
        float charred = 0.;
        if (damage > .0 && dot(cut,cut) < 12. * scale * scale) {
          float noiseA = texture(skyNoise, cut * .72).r - .5;
          float noiseB = texture(skyNoise, cut * 1.83).r - .5;
          vec3 d = cut / scale;
          float ragged = length(d) + .32 * noiseA + .16 * noiseB;
          float back = max(0., -d.z);
          d.xy += vec2(noiseA,noiseB) * back * .28;
          d.z += back * .72;
          float trail = length(d) + .4 * noiseA + .14 * noiseB;
          float coverage = smoothstep(0., .14, damage);
          charred = coverage * (1. - smoothstep(.13, .93, trail));
          float metal = coverage * (1. - smoothstep(.18, .24, ragged));
          float hole = coverage * (1. - smoothstep(.11, .165, ragged));
          diffuseColor.rgb *= mix(vec3(1.), vec3(.068,.047,.031),charred);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27,.235,.20),metal);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004,.003,.002),hole);
          roughnessFactor = mix(roughnessFactor,.92,charred);
          roughnessFactor = mix(roughnessFactor,.38,metal - hole);
          metalnessFactor = mix(metalnessFactor,.71,metal - hole);
        }
      #endif
    `).replace("#include <aomap_fragment>", `
      #include <aomap_fragment>
      #ifdef FINISH_LINER
        reflectedLight.indirectDiffuse *= .32;
      #endif
      float beam = sunlight * localLight();
      reflectedLight.directDiffuse *= .1 + .9 * beam;
      reflectedLight.directSpecular *= beam;
    `).replace("#include <opaque_fragment>", `
      #ifdef FINISH_LINER
        // Local normals keep the recess shaded as the camera circles.
        float phase = surfacePoint.z * 83.;
        float rib = smoothstep(.46,.93,sin(phase)) * (1. - smoothstep(1.,3.1,fwidth(phase)));
        outgoingLight += vec3(.011,.008,.006) * (.16 + rib) * wall;
      #elif !defined(FINISH_PLAIN)
        vec3 viewRay = normalize(vViewPosition);
        vec3 worldRay = inverseTransformDirection(reflect(-viewRay, normal), viewMatrix);
        float grazing = pow(1. - clamp(dot(normal, viewRay),0.,1.), 4.);
        float altitude = thinAir();
        vec3 sky = skyRadiance(worldRay, lightDir, altitude);
        vec3 ground = mix(vec3(.062,.077,.065),vec3(.105,.16,.208),altitude);
        vec3 env = mix(ground, sky, smoothstep(-.34,.03,worldRay.y));
        #ifdef FINISH_GLASS
          bool upwards = worldRay.y > 0.;
          env = reflectDeck(env,worldRay,upwards ? high : low,upwards);
          env = reflectDeck(env,worldRay,upwards ? low : high,!upwards);
          float coat = sqrt(grazing);
          float gleam = beam * pow(max(0., dot(worldRay,lightDir)),55.);
          outgoingLight += vec3(.27,.239,.19) * gleam + env * (.23 + coat * .65);
          diffuseColor.a = mix(.58, .98, coat);
        #else
          #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
            env *= vColor.r;
          #endif
          #ifdef FINISH_METAL
            outgoingLight += env * (.16 + .46*grazing) * (1.08 - .37 * stain);
          #else
            outgoingLight += env * (.056 + .30*grazing) * (1.16 - roughnessFactor);
          #endif
        #endif
      #endif
      #ifdef FINISH_DAMAGE
        outgoingLight *= 1. - .64 * charred;
      #endif
      #include <opaque_fragment>
    `);
  };
}

// Each painted section has one uniform. All damaged paint shares a
// shader program and the aircraft's existing texture maps.
export function finishDamage(source: THREE.Material, copy: THREE.Material, site: THREE.Vector4) {
  copy.customProgramCacheKey = () => source.customProgramCacheKey() + "-damaged";
  copy.onBeforeCompile = (shader,renderer) => {
    source.onBeforeCompile(shader,renderer);
    if (!shader.uniforms["skyNoise"]) return;
    shader.vertexShader = "#define FINISH_SPLIT\n" + shader.vertexShader;
    if (!/airframe paint/i.test(source.name)) return;
    shader.vertexShader = "#define FINISH_DAMAGE\n" + shader.vertexShader;
    shader.uniforms["damageSite"] = {value:site};
    shader.fragmentShader = `
      #define FINISH_DAMAGE
      varying vec3 sectionPoint;
      uniform vec4 damageSite;
    ` + shader.fragmentShader;
  };
}
