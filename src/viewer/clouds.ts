import * as THREE from "three";
import { airLight } from "./sky";
import { BASE } from "../sim/airfield";
import { markingCoordinates, markingCoverage, type RunwayMaps } from "./runway-paint";
import { SIDE, SUN_DIRECTION, WIND, weatherLayers, weatherTexture } from "./weather";

// The sky, terrain and water can share a lower-resolution first pass.
export const SCENERY = 1;

const SIZE = 48;
let noiseVolume: Uint8Array<ArrayBuffer> | undefined;

/** A repeating 3D density field, stored once and shared by every camera. */
function cloudNoise(): Uint8Array<ArrayBuffer> {
  if (noiseVolume) return noiseVolume;
  const data = new Uint8Array(SIZE ** 3);

  for (const frequency of [4, 8, 16, 24]) {
    const lattice = new Float32Array(frequency ** 3);
    for (let index = 0; index < lattice.length; index++) {
      let hash = Math.imul(index + 97 * frequency, 0x9e3779b1);
      hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
      lattice[index] = ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
    }

    const axis = Array.from({ length: SIZE }, (_, index) => {
      const position = (index / SIZE) * frequency;
      const low = Math.floor(position);
      const fraction = position - low;
      return { low, high: (low + 1) % frequency, weight: fraction ** 2 * (3 - 2 * fraction) };
    });
    const sample = (x: number, y: number, z: number) => lattice[x + frequency * (y + frequency * z)]!;
    const weight = 255 * (frequency === 24 ? 0.07 : 2 / frequency);
    for (let z = 0; z < SIZE; z++) {
      const az = axis[z]!;
      for (let y = 0; y < SIZE; y++) {
        const ay = axis[y]!;
        for (let x = 0; x < SIZE; x++) {
          const ax = axis[x]!;
          const row = (slice: number, column: number) =>
            THREE.MathUtils.lerp(sample(ax.low, column, slice), sample(ax.high, column, slice), ax.weight);
          const near = THREE.MathUtils.lerp(row(az.low, ay.low), row(az.low, ay.high), ay.weight);
          const far = THREE.MathUtils.lerp(row(az.high, ay.low), row(az.high, ay.high), ay.weight);
          data[x + SIZE * (y + SIZE * z)]! += Math.round(THREE.MathUtils.lerp(near, far, az.weight) * weight);
        }
      }
    }
  }

  noiseVolume = data;
  return data;
}

export { SUN_DIRECTION };

/** Ray-march weather between the eye and the closest opaque surface. */
export class CloudRenderer {
  private readonly size = new THREE.Vector2();
  private readonly screen = new THREE.Scene();
  private readonly screenCamera = new THREE.Camera();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly material: THREE.ShaderMaterial;
  private readonly mist = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly landscape: THREE.WebGLRenderTarget;
  private readonly enlarge: THREE.ShaderMaterial;
  private readonly composite: THREE.ShaderMaterial;
  private readonly triangle: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly windOffset = new THREE.Vector2();
  readonly weather = weatherTexture();
  readonly noise = new THREE.Data3DTexture(cloudNoise(), SIZE, SIZE, SIZE);
  // A step through the volume is often longer than the billows it crosses.
  // Reading unfiltered detail there makes cloud edges crawl as the eye moves.
  private readonly billows = new THREE.Data3DTexture(cloudNoise(), SIZE, SIZE, SIZE);

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly paint?: RunwayMaps) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      type: renderer.extensions.has("EXT_color_buffer_float") ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
    this.noise.format = THREE.RedFormat;
    this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter;
    this.noise.wrapS = this.noise.wrapT = this.noise.wrapR = THREE.RepeatWrapping;
    this.noise.needsUpdate = true;
    this.billows.format = THREE.RedFormat;
    this.billows.minFilter = THREE.LinearMipmapLinearFilter;
    this.billows.magFilter = THREE.LinearFilter;
    this.billows.generateMipmaps = true;
    this.billows.wrapS = this.billows.wrapT = this.billows.wrapR = THREE.RepeatWrapping;
    this.billows.needsUpdate = true;
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        sceneDepth: { value: this.target.depthTexture },
        weather: { value: this.weather },
        densityNoise: { value: this.billows },
        inverseProjection: { value: new THREE.Matrix4() },
        cameraWorld: { value: new THREE.Matrix4() },
        farPlane: { value: 1 },
        shellSpacing: { value: .036 },
        windOffset: { value: this.windOffset },
        sunlight: { value: SUN_DIRECTION },
      },
      vertexShader: `
        out vec2 screenUv;
        void main() {
          screenUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position, 1.0);
        }`,
      fragmentShader: `
        precision highp sampler3D;
        in vec2 screenUv;
        out vec4 fragment;
        #define gl_FragColor fragment
        uniform sampler2D sceneDepth;
        uniform sampler3D densityNoise;
        uniform mat4 inverseProjection;
        uniform mat4 cameraWorld;
        uniform float farPlane;
        uniform float shellSpacing;
        uniform vec2 windOffset;
        uniform vec3 sunlight;

        ${weatherLayers}
        ${airLight}

        void marchDeck(vec3 deck, bool upper, vec3 eye, vec3 ray, float limit, inout vec4 clouds) {
          float vertical = abs(ray.y) < .00001 ? (ray.y < 0. ? -.00001 : .00001) : ray.y;
          vec2 crossings = (deck.xy - eye.y) / vertical;
          float start = max(0., min(crossings.x, crossings.y));
          float end = min(limit, max(crossings.x, crossings.y));
          if (end <= start || clouds.a > .99) return;

          // Sample concentric shells so adjacent rays cross a bank at
          // comparable distances, including the clipped steps at each end.
          float scatter = pow(max(dot(ray, sunlight), 0.), 8.);
          vec3 hazeLight = horizonLight(ray, sunlight, thinAir());
          float gain = shellSpacing;
          float radius = 880.;
          float shell = floor(log2(1. + start / radius) / gain);
          float edge = radius * exp2(shell * gain);
          float ratio = exp2(gain);
          // At the finest spacing 160 shells reach the 46 km cutoff.
          for (int i = 0; i < 166; i++) {
            float nearM = max(start, edge - radius);
            if (nearM >= end) break;
            edge *= ratio;
            float farM = min(end, edge - radius);
            float lengthM = farM - nearM;
            float distance = .5 * (nearM + farM);
            vec3 point = eye + ray * distance;
            float level = (point.y - deck.x) / (deck.y - deck.x);
            vec3 moving = vec3(point.xz - windOffset, point.y);
            // Filter cells over the distance travelled in one integration
            // step. Shallow rays can cover kilometres in a single sample.
            float lod = min(2., log2(max(1., lengthM * ${SIDE}. / (1.85 * deck.z))));
            vec2 mass = weatherAt(vec3(moving.xy / deck.z, level), upper, lod);
            if (mass.x < .038) continue;
            // Keep broad billows on the horizon. Drop the smallest wisps
            // when a step is too long to resolve them.
            float detail = 1. - smoothstep(160., 900., lengthM);
            float amount = smoothstep(.12, .85, mass.x);
            if (detail > 0.) {
              float span = log2(lengthM * ${SIZE}.) - 1.3;
              float roll = textureLod(densityNoise, moving / 2370., span - log2(2370.)).r;
              float fold = textureLod(densityNoise, moving / 930., span - log2(930.)).r;
              float wisp = textureLod(densityNoise, moving / 290., span - log2(290.)).r;
              float fine = 1. - smoothstep(60., 260., lengthM);
              float erode = mix(roll, mix(fold, wisp, .37 * fine + .07), .71 * detail);
              float shape = smoothstep(.17, .59, mass.x + (erode - .537) * 3.45);
              amount = mix(amount, shape * smoothstep(.04, .28, mass.x), detail);
            }
            if (amount < .006) continue;
            float light = clamp(mass.y + (mass.x - amount) * .14, 0., 1.);
            vec3 ambient = mix(vec3(.08,.113,.154), vec3(.19,.26,.36), level);
            vec3 direct = vec3(1.32,1.20,1.08) * (.83 + .44 * level + scatter * .70);
            vec3 colour = ambient + light * mix(.15, light, .85) * direct;
            float haze = 1. - exp(-distance * .000029);
            colour = mix(colour, hazeLight, haze);
            float fade = 1. - smoothstep(22000., 46000., distance);
            float alpha = 1. - exp(-amount * lengthM * (upper ? .0031 : .005) * fade);
            clouds += (1. - clouds.a) * alpha * vec4(colour, 1.);
            if (clouds.a > .99) break;
          }
        }

        void main() {
          vec4 view = inverseProjection * vec4(screenUv * 2.0 - 1.0, 0.0, 1.0);
          vec3 viewRay = normalize(view.xyz);
          vec3 ray = mat3(cameraWorld) * viewRay;
          vec3 eye = cameraWorld[3].xyz;
          // The scene uses Three's logarithmic perspective depth.
          float logDepth = texture(sceneDepth, screenUv).r;
          float axialDepth = exp2(logDepth * log2(farPlane + 1.0)) - 1.0;
          float limit = min(axialDepth / -viewRay.z, 46000.0);
          vec4 clouds = vec4(0.0);
          if (ray.y >= 0.0) {
            marchDeck(low, false, eye, ray, limit, clouds);
            marchDeck(high, true, eye, ray, limit, clouds);
          } else {
            marchDeck(high, true, eye, ray, limit, clouds);
            marchDeck(low, false, eye, ray, limit, clouds);
          }
          gl_FragColor = vec4(clouds.rgb * .5, clouds.a);
        }`,
    });
    // The volume is soft. Keep the expensive integration at low resolution,
    // then reject samples across depth edges to keep the aircraft sharp.
    this.composite = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        windOffset: this.material.uniforms["windOffset"]!,
        sceneColour: { value: this.target.texture },
        turbulence: { value: this.noise },
        edgeDepth: { value: 0 },
        sceneDepth: { value: this.target.depthTexture },
        mist: { value: this.mist.texture },
      },
      glslVersion: THREE.GLSL3,
      vertexShader: this.material.vertexShader,
      fragmentShader: `
        in vec2 screenUv;
        out vec4 fragment;
        #define gl_FragColor fragment
        uniform vec2 windOffset;
        uniform sampler2D sceneColour;
        uniform highp sampler3D turbulence;
        uniform sampler2D sceneDepth;
        uniform sampler2D mist;
        uniform float edgeDepth;

        // Compare brightness after compressing specular highlights. Filtering raw
        // HDR values would let one glint illuminate the adjacent dark pixels.
        vec3 compress(vec3 light) {
          vec3 positive = max(light, vec3(0.));
          return positive / (positive + .24);
        }

        float brightness(vec3 colour) {
          return dot(colour, vec3(.25, .65, .10));
        }

        vec3 neighbour(vec2 uv) {
          return compress(textureLod(sceneColour, uv, 0.).rgb);
        }

        vec3 smoothEdge(vec2 uv, vec3 colour) {
          vec2 stepUv = 1. / vec2(textureSize(sceneColour, 0));
          vec3 centre = compress(colour);
          vec3 n = neighbour(uv + vec2(0., stepUv.y));
          vec3 e = neighbour(uv + vec2(stepUv.x, 0.));
          vec3 s = neighbour(uv - vec2(0., stepUv.y));
          vec3 w = neighbour(uv - vec2(stepUv.x, 0.));
          vec4 taps = vec4(brightness(n), brightness(e), brightness(s), brightness(w));
          float mid = brightness(centre);
          float lo = min(mid, min(min(taps.x, taps.z), min(taps.y, taps.w)));
          float hi = max(mid, max(max(taps.x, taps.z), max(taps.y, taps.w)));
          float span = hi - lo;
          float curve = abs(dot(taps, vec4(.25)) - mid);
          if (span < max(.048, hi * .095) || curve < .125 * span) return colour;

          // Clockwise pairs on either side of a pixel. Give diagonal steps extra
          // weight where their corners disagree, keeping straight rules sharp.
          vec4 corners = vec4(brightness(neighbour(uv + stepUv)),
                              brightness(neighbour(uv + stepUv * vec2(1., -1.))),
                              brightness(neighbour(uv - stepUv)),
                              brightness(neighbour(uv + stepUv * vec2(-1., 1.))));
          vec4 edge = smoothstep(.24, .83, abs(taps - mid) / span);
          vec4 corner = abs(corners - mid) / span;
          vec4 turn = .6 * (edge.yzwx + edge.wxyz) + 1.25 * abs(corner - corner.wxyz) + .33 * edge.zwxy;
          vec4 weight = edge * min(turn, 1.);
          float total = dot(weight, vec4(1.));
          if (total < .08) return colour;
          float blend = smoothstep(.048, .17, span) * min(.41, .15 * total) * smoothstep(.125, .485, curve / span);
          vec3 mean = (weight.x * n + weight.y * e + weight.z * s + weight.w * w) / total;
          vec3 result = mix(centre, mean, blend);
          return .24 * result / max(vec3(.0001), 1. - result);
        }

        void main() {
          vec2 dims = vec2(textureSize(mist, 0));
          vec2 sampleUv = screenUv;
          vec4 scene = texture(sceneColour, screenUv);
          if (scene.a < .999) {
            vec2 size = vec2(textureSize(sceneColour, 0));
            // Two cuts through the same moving noise volume as the exhaust.
            vec3 p = vec3(screenUv * size * .019, windOffset.y * .49);
            vec2 wobble = vec2(textureLod(turbulence, p, 0.).r,
                               textureLod(turbulence, p + .37, 0.).r) - .5;
            sampleUv += (1. - scene.a) * wobble * 6.4 / size;
            scene = texture(sceneColour, sampleUv);
          }
          vec2 coord = sampleUv * dims - .5;
          float depth = texture(sceneDepth, sampleUv).r;
          float nearestDepth = depth;
          vec4 clouds = vec4(0.);
          float total = 0.;
          for (int i = 0; i < 4; ++i) {
            vec2 offset = vec2(i % 2, i / 2);
            vec2 uv = (floor(coord) + offset + .5) / dims;
            vec2 blend = 1. - abs(fract(coord) - offset);
            float tap = texture(sceneDepth, uv).r;
            nearestDepth = min(nearestDepth, tap);
            float gap = abs(tap - depth);
            float weight = blend.x * blend.y * (1. - smoothstep(.025, .115, gap));
            clouds += texture(mist, uv) * weight;
            total += weight;
          }
          clouds /= max(.001, total);
          clouds.rgb *= 2.;
          // Reuse the four depths to include both sides of silhouettes.
          // Keep heat haze and dense cloud edges on their own sampling path.
          if (nearestDepth < edgeDepth && clouds.a < .01 && scene.a >= .999) {
            scene.rgb = smoothEdge(sampleUv, scene.rgb);
          }
          gl_FragColor = vec4(clouds.rgb + (1.0 - clouds.a) * scene.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.landscape = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
      type: this.target.texture.type,
    });
    this.enlarge = new THREE.ShaderMaterial({
      depthFunc: THREE.AlwaysDepth,
      defines: paint ? { RUNWAY: 1 } : {},
      uniforms: {
        ...paint,
        inverseProjection: this.material.uniforms["inverseProjection"]!,
        cameraWorld: this.material.uniforms["cameraWorld"]!,
        terrainColour: { value: this.landscape.texture },
        terrainDepth: { value: this.landscape.depthTexture },
      },
      glslVersion: THREE.GLSL3,
      vertexShader: this.material.vertexShader,
      fragmentShader: `
        in vec2 screenUv;
        out vec4 fragment;
        uniform sampler2D terrainColour;
        uniform highp sampler2D terrainDepth;
        #ifdef RUNWAY
          uniform sampler2D markings, designators;
          uniform mat4 inverseProjection, cameraWorld;

          vec3 resolveMarkings(vec4 surface) {
            // The same plane as the simulator's flat airport pad. The
            // terrain pass supplies coverage of the actual visible strip.
            vec3 ray = mat3(cameraWorld) * (inverseProjection * vec4(screenUv * 2. - 1., 1., 1.)).xyz;
            vec3 eye = cameraWorld[3].xyz;
            float t = (eye.y - ${BASE.height}.) / max(-ray.y, .00001);
            vec2 local = eye.xz - vec2(${BASE.x}., ${BASE.z}.) + ray.xz * t;
            ${markingCoordinates}
            if (surface.a >= .999 || ray.y >= 0. || t < 0. || r.x > ${BASE.halfWidth}. || inward < 0.) return surface.rgb;
            ${markingCoverage}
            // The lighting term is a scalar. Approximate the chroma
            // of the off-white pigment minus the neutral tar below it.
            return surface.rgb + paint * (1. - surface.a) * vec3(1., .985, .91);
          }
        #endif

        void main() {
          fragment = texture(terrainColour, screenUv);
          #ifdef RUNWAY
            fragment = vec4(resolveMarkings(fragment), 1.);
          #endif
          gl_FragDepth = texture(terrainDepth, screenUv).r;
        }`,
    });
    this.triangle = new THREE.Mesh(this.geometry, this.material);
    this.triangle.frustumCulled = false;
    this.screen.add(this.triangle);
  }

  // Expand the scenery in linear light. Preserve its logarithmic depth
  // with nearest sampling so the high-resolution objects still intersect
  // the ground. The volume pass sees the completed depth buffer.
  private drawScene(scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number) {
    const r = this.renderer;
    if (width === this.size.x && height === this.size.y) {
      this.landscape.setSize(1, 1);
      r.setRenderTarget(this.target);
      r.render(scene, camera);
      return;
    }

    const layers = camera.layers.mask;
    const clear = r.autoClear;
    try {
      this.landscape.setSize(width, height);
      if (this.paint) this.paint.resolvePaint.value = true;
      camera.layers.set(SCENERY);
      r.setRenderTarget(this.landscape);
      r.render(scene, camera);
      r.setRenderTarget(this.target);
      this.triangle.material = this.enlarge;
      r.render(this.screen, this.screenCamera);
      camera.layers.mask = layers;
      camera.layers.disable(SCENERY);
      r.autoClear = false;
      r.render(scene, camera);
    } finally {
      if (this.paint) this.paint.resolvePaint.value = false;
      camera.layers.mask = layers;
      r.autoClear = clear;
    }
  }

  /**
   * Builds the programs an object will need before it is first drawn. A
   * program built on first use blocks that frame for up to half a second.
   * The scene is drawn into this renderer's target, so build them for it.
   */
  warm(object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene): void {
    const previous = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.target);
    this.renderer.compile(object, camera, scene);
    this.renderer.setRenderTarget(previous);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number, quality: number, scenery?: THREE.Vector2): void {
    this.renderer.getDrawingBufferSize(this.size);
    // The same logarithmic depth as the scene. Restrict edge filtering to
    // the nearest 150 m without allocating another render pass or MSAA buffer.
    this.composite.uniforms["edgeDepth"]!.value = Math.log2(151) / Math.log2(camera.far + 1);
    this.windOffset.set(time * WIND.x, time * WIND.y);
    this.target.setSize(this.size.x, this.size.y);
    const width = scenery?.x ?? this.size.x, height = scenery?.y ?? this.size.y;
    const { inverseProjection, cameraWorld, farPlane } = this.material.uniforms;
    inverseProjection!.value = camera.projectionMatrixInverse;
    cameraWorld!.value = camera.matrixWorld;
    farPlane!.value = camera.far;
    this.drawScene(scene, camera, width, height);

    // Drop volume detail before trading away any more cockpit resolution.
    const detail = THREE.MathUtils.clamp(quality, .5, 1);
    this.material.uniforms["shellSpacing"]!.value = .036 / detail;
    const scale = Math.min(.5, 960 / width, 600 / height) * detail;
    this.mist.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
    this.renderer.setRenderTarget(this.mist);
    this.triangle.material = this.material;
    this.renderer.render(this.screen, this.screenCamera);
    this.renderer.setRenderTarget(null);
    this.triangle.material = this.composite;
    this.renderer.render(this.screen, this.screenCamera);
  }

  dispose(): void {
    this.target.dispose();
    this.landscape.dispose();
    this.enlarge.dispose();
    this.mist.dispose();
    this.composite.dispose();
    this.material.dispose();
    this.geometry.dispose();
    this.noise.dispose();
    this.billows.dispose();
    this.weather.dispose();
  }
}
