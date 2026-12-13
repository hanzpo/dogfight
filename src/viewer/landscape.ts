import * as THREE from "three";
import { BEACH_OVERLAP_M } from "./terrain-geometry";
import { pavement, type RunwayMaps } from "./runway-paint";
import { SEA_LEVEL_M, TERRAIN_CHUNKS, TERRAIN_CHUNK_SEGMENTS, TERRAIN_EXTENT_M } from "../sim/terrain";
import { groundLight, SUN_DIRECTION, WIND, weatherLayers } from "./weather";
import { airLight } from "./sky";
import { apronLight } from "./apron-shadow";
import { roadMaterial, roadTexture } from "./road-paint";
import { taxiwayMarkings } from "./taxiway";
import { airstripMaterial } from "./base-paint";
import { carrierTrail, carrierWash } from "./carrier-wake";
import { AircraftShadow, shadowLight } from "./aircraft-shadow";

// A small, repeatable noise tile. Mipmaps filter out subpixel relief at altitude.
function grain(): THREE.DataTexture {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 0x729aae3;
  for (let i = 0; i < pixels.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    pixels[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 world;
  varying vec3 slope;
  void main() {
    world = (modelMatrix * vec4(position, 1.0)).xyz;
    slope = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

// Reconstruct the world ray at unit camera depth. The offset terms are
// needed by the cropped hangar camera. A 520 km plane made the interpolated
// logarithmic depth drift by metres on some WebGL implementations.
const oceanVertex = `
  varying vec3 ray;
  void main() {
    vec2 eye = (position.xy + projectionMatrix[2].xy)
             / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    ray = transpose(mat3(viewMatrix)) * vec3(eye, -1.);
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const common = `
  #ifdef OCEAN
    uniform float logDepthBufFC;
    varying vec3 ray;
    vec3 world;
  #else
    #include <logdepthbuf_pars_fragment>
    varying vec3 world;
    varying vec3 slope;
  #endif
  uniform vec3 sun;
  uniform sampler2D grain;
  uniform float seconds;
  ${weatherLayers}
  ${airLight}
  const float seaLevel = ${SEA_LEVEL_M.toFixed(1)};

  // World coordinates keep colour, shading and detail continuous across chunks.
  vec3 field(vec2 p, float metres) {
    return texture2D(grain, p / (256.0 * metres)).rgb - 0.5;
  }
  // Carry the same wet sand and broken surf across the waterline on both meshes.
  vec3 shoreline(vec2 p, float depth, vec3 base) {
    float swell = field(p, 91.).x * 3. + field(p + seconds * .6, 14.).y * 1.6;
    float wave = depth + swell;
    vec3 wet = vec3(.255, .204, .125);
    vec3 wash = mix(wet, vec3(.066, .225, .218), smoothstep(-2., 3., wave));
    float foam = 1. - smoothstep(.1, 2.1, abs(wave - 1.45));
    wash += vec3(.42, .47, .45) * foam * (.65 + field(p + seconds * .5, 3.).b);
    return mix(wash, base, smoothstep(1.5, 8., abs(depth)));
  }
  vec3 atmosphere(vec3 lit) {
    vec3 delta = world - cameraPosition;
    float d = length(delta);
    vec3 ray = delta / max(.01, d);
    float high = thinAir();
    float thickness = d * (.000011 - .000004 * high) + d*d * .00000000037;
    float visibility = exp(-thickness);
    return mix(airTint(ray, sun, high, visibility), lit, visibility);
  }
  uniform sampler2D groundLight;
  float daylight() {
    vec2 xz = world.xz - seconds * vec2(${WIND.x}., ${WIND.y}.);
    vec2 sunSlope = sun.xz / sun.y;
    vec2 atLow = xz + sunSlope * (low.x - world.y);
    vec2 atHigh = xz + sunSlope * (high.x - world.y);
    float a = texture2D(groundLight, atLow / low.z).r;
    float b = texture2D(groundLight, atHigh / high.z).g;
    #ifndef OCEAN
      if (world.y > low.x) {
        float height = (world.y - low.x) / (low.y - low.x);
        a = weatherAt(vec3(xz / low.z, height), false, 0.).y;
      }
      if (world.y > high.x) {
        float height = (world.y - high.x) / (high.y - high.x);
        b = weatherAt(vec3(xz / high.z, height), true, 0.).y;
      }
    #endif
    return .55 + .45 * a * b;
  }
`;

const land = (pavement: string) => `
  ${pavement ? "uniform sampler2D markings, designators; uniform bool resolvePaint;" + shadowLight + taxiwayMarkings + roadMaterial + airstripMaterial + apronLight : ""}
  void main() {
    #include <logdepthbuf_fragment>
    // Do not let quantised depth make the submerged beach peek through.
    if (world.y < seaLevel - ${BEACH_OVERLAP_M}) discard;
    vec2 p = world.xz;
    vec3 broad = field(p, 1750.0);
    vec2 warped = p + broad.xy * 470.0 + field(p, 265.0).yz * 110.0;
    vec3 basin = field(warped, 410.0);
    vec3 scrub = field(warped, 104.0);
    vec3 outcrop = field(warped, 32.0);
    vec2 canopy = p + field(p, 8.).xy * 4.;
    vec3 trees = field(canopy, 5.0);
    vec3 grit = field(p, 1.2);
    vec3 detail = field(p, .25);
    vec3 variation = .52 * basin + .28 * scrub + .15 * outcrop + .08 * trees;
    vec3 n = normalize(slope);
    float grade = 1.0 - n.y;
    float altitude = world.y + variation.r * 390.0 + broad.y * 160.0;
    float moisture = broad.b + variation.y + .22 * trees.x - .00018 * altitude - n.x * .25;
    float forest = smoothstep(-.07, .17, moisture) * (1.0 - smoothstep(1040., 1550., altitude));
    vec3 earth = mix(vec3(.175,.132,.078), vec3(.36,.266,.144), .5 + variation.b);
    vec3 grass = mix(vec3(.092,.111,.048), vec3(.215,.202,.083), .54 + variation.x);
    vec3 colour = mix(earth, grass, smoothstep(-.33, -.03, moisture));
    colour = mix(colour, vec3(.031,.053,.029) * (1.0 + trees.b * .9 + grit.y * .54), forest);
    float rock = smoothstep(.037,.19, grade + .12 * variation.x + .045 * outcrop.z);
    float strata = field(vec2(dot(p, vec2(.8, .6)), world.y * 4.0) + scrub.xy * 18., 37.).y;
    colour = mix(colour, vec3(.22,.188,.155) * (1.0 + .47 * strata + variation.z), rock);
    float snow = smoothstep(1420., 1660., altitude - grade * 820.0 + 135.0 * outcrop.y);
    colour = mix(colour, vec3(.74,.81,.86), snow);
    colour = mix(vec3(.49,.39,.235), colour, smoothstep(2., 15., world.y + scrub.r * 16. + basin.x * 9.));
    colour *= 1.0 + .37 * variation.y + .26 * outcrop.r + .24 * trees.g + .36 * grit.b + .37 * detail.y;
    n.xz += (.20 + .45 * rock) * (scrub.yz + .7 * outcrop.xy + .6 * trees.xy + .35 * grit.xy);
    ${pavement}
    float direct = max(dot(normalize(n), sun), 0.0);
    ${pavement ? `
      direct *= sunlightAt(world);
      if (local.x > 142. && local.x < 286. && local.y > -684. && local.y < 460.) {
        vec2 yard = buildingLight(local, pixelX, pixelY);
        colour *= yard.x;
        direct *= yard.y;
      }` : ""}
    float ridge = clamp(.5 + .45 * (variation.x + outcrop.g + grit.b), 0., 1.);
    float shade = mix(.88, 1.09, ridge);
    colour *= shade;
    float exposure = daylight();
    vec3 light = vec3(.28,.34,.43) + exposure * direct * vec3(1.21,1.12,.98);
    vec3 lit = colour * light;
    if (world.y < seaLevel + 8.) lit = shoreline(p, seaLevel - world.y, lit / exposure) * exposure;
    float alpha = 1.;
    ${pavement ? "alpha -= paintDelta * shade * light.g;" : ""}
    gl_FragColor = vec4(atmosphere(lit), alpha);
  }
`;

const sea = (ship:boolean) => `
  ${ship ? carrierWash : ""}
  uniform highp sampler2D seabed;
  uniform float extent;

  // Use the same anti-diagonal and barycentric weights as sampledElevation.
  // Hardware bilinear filtering moves the shoreline in non-planar cells.
  float depthAt(vec2 uv) {
    ivec2 n = textureSize(seabed, 0) - 1;
    vec2 grid = clamp(uv, 0., 1.) * vec2(n);
    ivec2 cell = min(ivec2(grid), n - 1);
    vec2 f = grid - vec2(cell);
    bool nearCorner = f.x + f.y <= 1.;
    float a = texelFetch(seabed, nearCorner ? cell : cell + 1, 0).r;
    float b = texelFetch(seabed, cell + ivec2(1, 0), 0).r;
    float c = texelFetch(seabed, cell + ivec2(0, 1), 0).r;
    return a + dot(vec2(b,c) - a, nearCorner ? f : 1. - f.yx);
  }
  void main() {
    if (cameraPosition.y <= seaLevel || ray.y >= 0.) discard;
    float axial = (seaLevel - cameraPosition.y) / ray.y;
    world = cameraPosition + ray * axial;
    if (max(abs(world.x), abs(world.z)) > 260000.) discard;
    gl_FragDepth = log2(1. + axial) * logDepthBufFC * .5;
    vec2 p = world.xz;
    vec2 worldUv = p / extent + .5;
    float edge = max(abs(worldUv.x - .5), abs(worldUv.y - .5));
    float depth = depthAt(worldUv);
    if (edge < .47 && depth < -${BEACH_OVERLAP_M}) discard;
    vec2 ripples = field(p + seconds * vec2(3., 1.), 19.).xy
                 + field(p * vec2(.75, 1.7) - seconds * .7, 5.).yz
                 + field(p + seconds * .45, .86).xz;
    vec3 n = normalize(vec3(.082 * ripples.x, 1., .082 * ripples.y));
    vec3 eye = normalize(cameraPosition - world);
    float fresnel = pow(1. - clamp(dot(n, eye), 0., 1.), 4.);
    float glint = pow(max(dot(reflect(-sun, n), eye), 0.), 210.);
    vec3 water = mix(vec3(.005,.032,.075), vec3(.22,.42,.67), fresnel);
    float shoal = 1. - smoothstep(0., 55., depth);
    shoal *= 1. - smoothstep(.47, .50, edge);
    water = mix(water, vec3(.014,.20,.228), shoal * .72);
    water += vec3(1.,.91,.74) * glint * 3.2;
    if (depth < 8. && shoal > 0.) water = mix(water, shoreline(p, depth, water), shoal);
    ${ship ? "water = wash(p, water);" : ""}
    gl_FragColor = vec4(atmosphere(water * daylight()), 1.);
  }
`;

export function landscape(weather: THREE.Data3DTexture, paint?: RunwayMaps) {
  const tile = grain();
  const light = groundLight(weather);
  const seconds = { value: 0 };
  // Signed, unrounded vertex heights. Point reads work on WebGL2 without
  // requiring the floating-point texture filtering extension.
  const side = TERRAIN_CHUNKS * TERRAIN_CHUNK_SEGMENTS + 1;
  const depths = new Float32Array(side * side);
  const seabed = new THREE.DataTexture(depths, side, side, THREE.RedFormat, THREE.FloatType);
  seabed.needsUpdate = true;
  const material = (fragment: string) => new THREE.ShaderMaterial({
    uniforms: {
      grain: { value: tile }, sun: { value: SUN_DIRECTION }, seconds,
      weather: { value: weather }, groundLight: { value: light },
    },
    vertexShader,
    fragmentShader: common + fragment,
  });
  const terrain = material(land(paint ? pavement : ""));
  const shadow = new AircraftShadow(paint ? terrain : undefined);
  const structures = { value:null as THREE.Texture | null };
  const network = paint ? roadTexture() : undefined;
  if (paint) Object.assign(terrain.uniforms, paint, { structures, network: { value:network } });
  const wake = paint ? carrierTrail() : undefined;
  const water = material(sea(!!wake));
  if (wake) Object.assign(water.uniforms, wake.uniforms);
  water.vertexShader = oceanVertex;
  water.defines = { OCEAN: 1 };
  water.uniforms["seabed"] = { value: seabed };
  water.uniforms["extent"] = { value: TERRAIN_EXTENT_M };
  return {
    terrain, water, seconds, shadow, structures, wake,
    recordDepth(x: number, z: number, elevation: number) {
      const column = Math.round((x / TERRAIN_EXTENT_M + .5) * (side - 1));
      const row = Math.round((z / TERRAIN_EXTENT_M + .5) * (side - 1));
      depths[column + row * side] = SEA_LEVEL_M - elevation;
    },
    dispose() {
      terrain.dispose();
      paint?.markings.value.dispose();
      paint?.designators.value.dispose();
      paint?.holdLetters.value.dispose();
      paint?.digits.value.dispose();
      network?.dispose();
      structures.value?.dispose();
      shadow.dispose();
      water.dispose();
      tile.dispose();
      light.dispose();
      seabed.dispose();
    },
  };
}
