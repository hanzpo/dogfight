import * as THREE from "three";
import wasm from "../rho/rho_bg.wasm?url";
import { RhoRenderer } from "../rho/index.js";
import { shading } from "./wgsl/index";

const toFilm = (r: number, g: number, b: number): [number, number, number] => {
  const gain = 1.05 / .6;
  [r, g, b] = [r * gain, g * gain, b * gain];
  const x = .59719 * r + .35458 * g + .04823 * b;
  const y = .076 * r + .90834 * g + .01566 * b;
  const z = .0284 * r + .13383 * g + .83777 * b;
  const fit = (v: number) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081);
  const [a, c, d] = [fit(x), fit(y), fit(z)];
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const encode = (v: number) => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
  return [
    encode(clamp(1.60475 * a - .53108 * c - .07367 * d)),
    encode(clamp(-.10208 * a + 1.10813 * c - .00605 * d)),
    encode(clamp(-.00327 * a - .07276 * c + 1.07602 * d)),
  ];
};

const linear = (hex: number, scale: number) => new THREE.Color(hex).multiplyScalar(scale);

/** The light of the game's hemisphere and ambient lights, as a picture of the sky around. */
function lightPicture(width: number, height: number) {
  const ambient = linear(0xadc6dc, 1);
  const up = linear(0xdfefff, 1.6).add(ambient).multiplyScalar(1 / Math.PI);
  const down = linear(0x6b5a3a, 1.6).add(ambient).multiplyScalar(1 / Math.PI);
  const texels = new Float32Array(width * height * 3);
  for (let j = 0; j < height; j++) {
    const y = Math.sin((.5 - (j + .5) / height) * Math.PI);
    const c = down.clone().lerp(up, THREE.MathUtils.smoothstep(y, -.1, .1));
    for (let i = 0; i < width; i++) texels.set([c.r, c.g, c.b], (j * width + i) * 3);
  }
  return texels;
}

/** The parts of a WebGL renderer that the viewer uses, drawn by rho-engine on WebGPU. */
export class GameRenderer {
  readonly domElement = document.createElement("canvas");
  readonly info = { autoReset: false, render: { calls: 0, triangles: 0 }, programs: [] as unknown[], reset() {} };
  readonly capabilities = { getMaxAnisotropy: () => 8 };
  readonly ready: Promise<RhoRenderer>;
  rho?: RhoRenderer;
  /** Pictures that the ground shading reads, in the order of `LAND_TEXTURES`. */
  landTextures: THREE.Texture[] = [];
  volumes: (THREE.Data3DTexture | undefined)[] = [];
  images: (THREE.DataTexture | undefined)[] = [];
  roads?: Float32Array;
  /** What the shading needs to know of this frame. A ship of zero length means there is no carrier. */
  readonly frame = { wind: new THREE.Vector2(), seconds: 0, ship: new THREE.Vector4(), trail: new THREE.Vector2() };
  private readonly globals = new Float32Array(4 * 5);
  private roadsAt = 0;
  private size: [number, number] = [1, 1];
  private target: unknown = null;
  private volumesSent = false;

  constructor() {
    this.domElement.style.display = "block";
    this.ready = RhoRenderer.open({
      canvas: this.domElement,
      wasm,
      shading,
      maker: () => new Worker(new URL("../rho/maker.js", import.meta.url), { type: "module" }),
      room: {
        vertices: 4e6,
        triangles: 4e6,
        clusters: 1e5,
        meshes: 131072,
        objects: 131072,
        materials: 4096,
        skinned: 1e6,
        seenClusters: 131072,
        seenTriangles: 4e6,
        moving: 8192,
        bones: 1024,
      },
      textures: {
        128: [32, 64],
        256: [32, 64],
        512: [32, 64],
        1024: [16, 48],
        2048: [8, 24],
      },
    }).then((rho) => {
      rho.setFilm(toFilm);
      const light = lightPicture(64, 32);
      rho.engine.sky(64, 32, light, light);
      Object.assign(rho.look, { exposure: 1, ambient: 1, fog: 0, shadowDistance: 1500, contactShade: 0, bloom: 0, sharpen: 0, samples: 1, bend: true });
      rho.setSize(...this.size);
      this.rho = rho;
      return rho;
    });
  }

  setDrawingBufferSize(width: number, height: number, ratio: number) {
    this.domElement.style.width = `${width}px`;
    this.domElement.style.height = `${height}px`;
    this.size = [Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio))];
    this.rho?.setSize(...this.size);
  }

  getRenderTarget() {
    return this.target;
  }

  setRenderTarget(target: unknown) {
    this.target = target;
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const { rho } = this;
    if (this.target !== null || !rho) return;
    if (!this.volumesSent && this.volumes.length) {
      this.volumes.forEach((volume, slot) => volume && rho.setVolume(slot as 0 | 1 | 2 | 3, volume));
      this.images.forEach((image, slot) => image && rho.setImage(slot as 0 | 1, image));
      this.volumesSent = true;
    }
    const { wind, seconds, ship, trail } = this.frame;
    this.globals.set([wind.x, wind.y, seconds, 0, ship.x, ship.y, ship.z, ship.w, trail.x, trail.y], 0);
    this.landTextures.forEach((map, k) => (this.globals[12 + k] = rho.textureNumber(map) ?? 0));
    if (this.roads && !this.roadsAt) this.roadsAt = rho.keepValues(this.roads, this.roads);
    this.globals[18] = this.roadsAt;
    rho.setGlobals(this.globals);
    const [width, height] = this.size;
    rho.look.air = Math.min(.5, 960 / width, 600 / height);
    scene.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) object.castShadow = !object.userData["noShadow"];
    });
    rho.render(scene, camera as THREE.PerspectiveCamera);
  }

  dispose() {
    for (const worker of this.rho?.workers ?? []) worker.terminate();
  }
}
