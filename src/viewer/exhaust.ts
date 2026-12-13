import * as THREE from "three";
import type { AirframeId } from "../sim/airframes";

// Daylight colour grades, in linear light before the camera's tone curve.
// The two colours are independent so a hot liner can have a faint trail.
// Depth moves the light behind the rim in units of the opening radius.
type Glow = {
  liner: THREE.Vector3Tuple;
  cells: THREE.Vector3Tuple;
  depth: number;
  streaks: number;
};
const glow: Record<AirframeId, Glow> = {
  j10a:   { liner: [1.44, .267, .061], cells: [.104, .031, .043], depth: 1.29, streaks: .43 },
  f16c:   { liner: [3.4, .824, .024], cells: [.14, .064, .047], depth: 1.56, streaks: .25 },
  f15c:   { liner: [1.66, .36, .025], cells: [.097, .027, .033], depth: 1.58, streaks: .34 },
  fa18c:  { liner: [1.06, .235, .075], cells: [.079, .032, .026], depth: 1.32, streaks: .16 },
  mig29a: { liner: [1.56, .318, .064], cells: [.16, .032, .021], depth: 1.06, streaks: .81 },
  su27s:  { liner: [1.23, .223, .056], cells: [.123, .028, .026], depth: 1.31, streaks: .51 },
  m2000c: { liner: [1.39, .284, .056], cells: [.056, .014, .028], depth: 1.55, streaks: .125 },
  f5e:    { liner: [.83, .186, .041], cells: [.052, .019, .018], depth: 1.33, streaks: .21 },
  jas39c: { liner: [2.24, .65, .182], cells: [.11, .043, .04], depth: 1.07, streaks: .22 },
};

// Integrate only inside a small box behind each engine. Local units are nozzle radii.
const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 entry;
  varying vec3 eye;
  void main() {
    entry = position;
    eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 entry;
  varying vec3 eye;
  uniform highp sampler3D turbulence;
  uniform float seconds;
  uniform float power;

  uniform vec3 liner, cells;
  uniform float depth, streaks;

  // A view into the lit liner through the opening at local z = 0.
  // As the camera moves sideways the bright area slips behind the lip.
  vec3 throat(vec3 ray) {
    if (ray.z <= .12) return vec3(0.);
    vec2 slope = ray.xy / ray.z;
    vec2 mouth = entry.xy - entry.z * slope;
    float aperture = 1. - smoothstep(.95, 1., length(mouth));
    if (aperture == 0.) return vec3(0.);

    vec2 back = mouth + slope * depth;
    float n = textureLod(turbulence, vec3(back * .41, seconds * 1.25), 0.).r - .48;
    float radius = length(back);
    // Sample along the radius so the light breaks into irregular streaks.
    vec2 uv = back / max(.21, radius) * .92 + n * .26;
    float streak = textureLod(turbulence, vec3(uv, seconds * .43 + .14 * radius), 0.).r - .49;
    float radial = smoothstep(.10, .28, radius);
    radius += n * .37;
    float glow = 1. - smoothstep(.53, 1.16, radius);
    float ring = 1. - smoothstep(0., .29, abs(radius - .48));
    float reflection = .035 * (1. - smoothstep(.82, 3.6, radius));
    float light = .73 + .27 * ring + 1.96 * n;
    light += streaks * mix(-.68, streak * 3.9, radial);
    return liner * mix(reflection, max(.16, light), glow) * aperture;
  }

  float haze(vec3 p) {
    return (1. - smoothstep(.32, 1.52, length(p.xy))) * (1. - smoothstep(2., 15., -p.z));
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 ray = normalize(entry - eye);
    vec3 side = step(vec3(0.), ray);
    vec3 farCorner = mix(vec3(-1.65, -1.65, -15.), vec3(1.65, 1.65, 0.), side);
    vec3 distances = abs(farCorner - entry) / max(abs(ray), vec3(.00001));
    float path = min(distances.x, min(distances.y, distances.z));
    float heat = 0.;
    // Use the same heat mask through ignition and shutdown. The existing
    // composite refracts the scene with it, with no extra render pass.
    for (int i = 0; i < 4; ++i) heat += haze(entry + (float(i) + .5) * .25 * path * ray);
    heat = min(.68 + .25 * power, heat * .25 * path * (.105 + .19 * power));
    if (power < .001) {
      gl_FragColor = vec4(0., 0., 0., heat);
      return;
    }

    float stride = path / 16.;
    vec3 p = entry + .5 * stride * ray;
    vec3 colour = vec3(0.);
    for (int i = 0; i < 16; ++i, p += stride * ray) {
      float z = -p.z;
      float n = textureLod(turbulence, p * vec3(.22, .22, .086) + vec3(0., 0., seconds * 1.7), 0.).r - .48;
      float t = z / 12.;
      float r = length(p.xy) + n * (.11 + .58 * t);
      float fade = 1. - smoothstep(.08, 1.14, t);
      float wave = abs(fract(.35 * z + .13 + n * .073) * 2. - 1.);
      float edge = .73 + .17 * wave - .11 * t;
      float plume = 1. - smoothstep(edge - .23 - t * .27, edge + .16, r);
      float cell = 1. - smoothstep(.02, .34 + .33 * t, abs(r - wave * .69));
      float veil = 1. - smoothstep(.02, .26 + .35 * t, abs(r - edge));
      colour += fade * (cells * plume * cell +
        vec3(.033, .032, .055) * veil + cells * .17 * plume) * (1. + n * .74);
    }
    // Limit light from overlapping cells when looking down the flow.
    float spread = 1. - .92 * smoothstep(.697, 1., abs(ray.z));
    vec3 light = throat(ray) + colour * (stride * spread);
    gl_FragColor = vec4(power * light, heat);
  }
`;

export class Exhaust extends THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial> {
  private lastTime?: number;
  private readonly power = { value: 0 };
  private readonly seconds = { value: 0 };

  constructor(radius: number, noise: THREE.Data3DTexture, private readonly phase: number, id: AirframeId = "f16c") {
    super(
      new THREE.BoxGeometry(3.3, 3.3, 15).translate(0, 0, -7.5),
      new THREE.ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    const { liner, cells, depth, streaks } = glow[id];
    this.material.uniforms = {
      power: this.power, seconds: this.seconds, turbulence: { value: noise },
      liner: { value: liner }, cells: { value: cells }, depth: { value: depth }, streaks: { value: streaks },
    };
    this.scale.setScalar(radius);
  }

  update(time: number, lit: boolean, running = true): void {
    this.visible = running;
    if (!running) {
      this.power.value = 0;
      this.lastTime = undefined;
      return;
    }
    const dt = this.lastTime === undefined ? Infinity : time - this.lastTime;
    this.lastTime = time;
    this.seconds.value = time + this.phase;
    const target = lit ? 1 : 0;
    const mix = dt < 0 || dt > .5 ? 1 : 1 - Math.exp(-dt * (lit ? 9 : 6));
    this.power.value += (target - this.power.value) * mix;
  }

  dispose(): void {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
